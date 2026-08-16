#!/usr/bin/env bash
# Verifica el sistema de roles admin/super-admin + audit.
#
# Casos:
#   1. Super-admin protected: PATCH revoke al email en SUPER_ADMIN_EMAILS -> 403.
#   2. Promote a un user vivo no-admin -> 200 + fila ADMIN_ROLE_GRANTED en audit.
#   3. Promote idempotente (mismo target ya-admin) -> 200 sin nueva fila de audit.
#   4. Revoke al user de prueba -> 200 + fila ADMIN_ROLE_REVOKED.
#   5. Invariante "último admin vivo": revoke al último admin no-super -> 400.
#      Para llegar a ese estado, el script toggleea temporalmente el flag
#      is_admin del super-admin y lo restaura en el cleanup (trap EXIT).
#      El cleanup también corre si el script falla.
#
# Uso: bash scripts/test-admin-roles/01-roles.sh
# Vars opcionales: BASE_URL, SUPER_EMAIL, POSTGRES_USER, POSTGRES_DB.

set -euo pipefail

BASE_URL="${BASE_URL:-http://localhost:8000}"
SUPER_EMAIL="${SUPER_EMAIL:-lucho.capretti@gmail.com}"
DB_USER="${POSTGRES_USER:-tesis}"
DB_NAME="${POSTGRES_DB:-tesis}"
PSQL=(docker compose exec -T db psql -U "${DB_USER}" -d "${DB_NAME}" -t -A)

red()   { printf "\033[31m%s\033[0m\n" "$*"; }
green() { printf "\033[32m%s\033[0m\n" "$*"; }
info()  { printf "\033[36m[+] %s\033[0m\n" "$*"; }

psql_one() {
  "${PSQL[@]}" -c "$1" | tr -d '[:space:]'
}

TS=$(date +%s)
ADMIN_EMAIL="admintest-${TS}@example.com"
TARGET_EMAIL="target-${TS}@example.com"
PASS='AdminTestPass123!'
COOKIE_JAR=$(mktemp)
# Flag para saber si tuvimos que toggle-ar el super-admin. Si quedó en
# 0 (false), restaurarlo a true SIEMPRE en el cleanup. Idempotente: si
# ya está en true el UPDATE es no-op.
SUPER_TOGGLED=0

cleanup() {
  # 1. Restaurar el flag is_admin del super-admin pase lo que pase.
  if [[ "${SUPER_TOGGLED}" == "1" ]]; then
    "${PSQL[@]}" -c "UPDATE users SET is_admin=true
      WHERE lower(email)=lower('${SUPER_EMAIL}')
      AND deleted_at IS NULL;" >/dev/null 2>&1 || \
      red "WARN: no pude restaurar is_admin=true en ${SUPER_EMAIL}. Revisar DB."
  fi
  # 2. Soft-delete los users de prueba (no destructivo).
  "${PSQL[@]}" -c "UPDATE users SET deleted_at=now()
    WHERE lower(email) IN (lower('${ADMIN_EMAIL}'), lower('${TARGET_EMAIL}'))
    AND deleted_at IS NULL;" >/dev/null 2>&1 || true
  rm -f "${COOKIE_JAR}"
}
trap cleanup EXIT

info "Verificando que el super-admin existe y es admin"
super_id=$(psql_one "SELECT id FROM users
  WHERE lower(email)=lower('${SUPER_EMAIL}')
  AND deleted_at IS NULL AND is_admin = true;")
if [[ -z "${super_id}" ]]; then
  red "Super-admin ${SUPER_EMAIL} no existe / no es admin en DB. Verificá .env y bootstrap."
  exit 1
fi
green "Super-admin OK: ${super_id}"

info "Registrando admin de test: ${ADMIN_EMAIL}"
curl -fsS -X POST "${BASE_URL}/api/auth/register" \
  -H 'content-type: application/json' \
  -d "{\"email\":\"${ADMIN_EMAIL}\",\"password\":\"${PASS}\",\"display_name\":\"admin test\"}" >/dev/null

info "Promoviendo admin de test via SQL"
"${PSQL[@]}" -c "UPDATE users SET is_admin=true
  WHERE lower(email)=lower('${ADMIN_EMAIL}');" >/dev/null

info "Login del admin de test"
curl -fsS -c "${COOKIE_JAR}" -X POST "${BASE_URL}/api/auth/login" \
  -H 'content-type: application/json' \
  -d "{\"email\":\"${ADMIN_EMAIL}\",\"password\":\"${PASS}\"}" >/dev/null

# ─── Caso 1: super-admin protection ──────────────────────────────────
info "Caso 1: PATCH revoke al super-admin"
status=$(curl -sS -o /dev/null -w "%{http_code}" -b "${COOKIE_JAR}" \
  -X PATCH "${BASE_URL}/api/admin/users/${super_id}" \
  -H 'content-type: application/json' \
  -d '{"is_admin":false}')
if [[ "${status}" != "403" ]]; then
  red "Caso 1 FAIL: esperaba 403, recibido ${status}"
  exit 1
fi
green "Caso 1 OK: super-admin revoke -> 403"

# ─── Caso 2: promote + audit ─────────────────────────────────────────
info "Registrando target: ${TARGET_EMAIL}"
curl -fsS -X POST "${BASE_URL}/api/auth/register" \
  -H 'content-type: application/json' \
  -d "{\"email\":\"${TARGET_EMAIL}\",\"password\":\"${PASS}\",\"display_name\":\"target\"}" >/dev/null
target_id=$(psql_one "SELECT id FROM users WHERE lower(email)=lower('${TARGET_EMAIL}');")

count_g_before=$(psql_one "SELECT count(*) FROM user_activity_events
  WHERE event_type='ADMIN_ROLE_GRANTED' AND metadata_json->>'target_user_id'='${target_id}';")

info "Caso 2: PATCH promote target"
status=$(curl -sS -o /dev/null -w "%{http_code}" -b "${COOKIE_JAR}" \
  -X PATCH "${BASE_URL}/api/admin/users/${target_id}" \
  -H 'content-type: application/json' \
  -d '{"is_admin":true}')
if [[ "${status}" != "200" ]]; then
  red "Caso 2 FAIL: esperaba 200, recibido ${status}"
  exit 1
fi
count_g_after=$(psql_one "SELECT count(*) FROM user_activity_events
  WHERE event_type='ADMIN_ROLE_GRANTED' AND metadata_json->>'target_user_id'='${target_id}';")
if [[ "$((count_g_after - count_g_before))" != "1" ]]; then
  red "Caso 2 FAIL: audit GRANTED no insertada (before=${count_g_before} after=${count_g_after})"
  exit 1
fi
green "Caso 2 OK: promote -> 200 + audit GRANTED"

# ─── Caso 3: noop (re-promote) ───────────────────────────────────────
info "Caso 3: PATCH promote target (noop, ya es admin)"
status=$(curl -sS -o /dev/null -w "%{http_code}" -b "${COOKIE_JAR}" \
  -X PATCH "${BASE_URL}/api/admin/users/${target_id}" \
  -H 'content-type: application/json' \
  -d '{"is_admin":true}')
count_g_noop=$(psql_one "SELECT count(*) FROM user_activity_events
  WHERE event_type='ADMIN_ROLE_GRANTED' AND metadata_json->>'target_user_id'='${target_id}';")
if [[ "${status}" != "200" ]]; then
  red "Caso 3 FAIL: noop -> ${status}"
  exit 1
fi
if [[ "${count_g_noop}" != "${count_g_after}" ]]; then
  red "Caso 3 FAIL: noop generó audit (after=${count_g_after} noop=${count_g_noop})"
  exit 1
fi
green "Caso 3 OK: noop -> 200 sin audit nuevo"

# ─── Caso 4: revoke + audit ──────────────────────────────────────────
count_r_before=$(psql_one "SELECT count(*) FROM user_activity_events
  WHERE event_type='ADMIN_ROLE_REVOKED' AND metadata_json->>'target_user_id'='${target_id}';")
info "Caso 4: PATCH revoke target"
status=$(curl -sS -o /dev/null -w "%{http_code}" -b "${COOKIE_JAR}" \
  -X PATCH "${BASE_URL}/api/admin/users/${target_id}" \
  -H 'content-type: application/json' \
  -d '{"is_admin":false}')
if [[ "${status}" != "200" ]]; then
  red "Caso 4 FAIL: revoke -> ${status}"
  exit 1
fi
count_r_after=$(psql_one "SELECT count(*) FROM user_activity_events
  WHERE event_type='ADMIN_ROLE_REVOKED' AND metadata_json->>'target_user_id'='${target_id}';")
if [[ "$((count_r_after - count_r_before))" != "1" ]]; then
  red "Caso 4 FAIL: audit REVOKED no insertada (before=${count_r_before} after=${count_r_after})"
  exit 1
fi
green "Caso 4 OK: revoke -> 200 + audit REVOKED"

# ─── Caso 5: invariante "último admin vivo" ──────────────────────────
# Para llegar a un estado donde el admin de test sea el único admin no-super,
# tenemos que des-admin-ar temporalmente al super-admin. El trap EXIT lo
# restaura SIEMPRE. La operación es un toggle de flag (no destruye datos).
info "Caso 5: preparando estado (toggle temporal del super-admin)"
"${PSQL[@]}" -c "UPDATE users SET is_admin=false
  WHERE lower(email)=lower('${SUPER_EMAIL}')
  AND deleted_at IS NULL;" >/dev/null
SUPER_TOGGLED=1

# Sanity: el admin de test debe ser el ÚNICO admin vivo ahora.
admin_count=$(psql_one "SELECT count(*) FROM users
  WHERE is_admin=true AND deleted_at IS NULL;")
if [[ "${admin_count}" != "1" ]]; then
  red "Caso 5 setup FAIL: esperaba 1 admin vivo, hay ${admin_count}. Abortando."
  exit 1
fi

admin_test_id=$(psql_one "SELECT id FROM users WHERE lower(email)=lower('${ADMIN_EMAIL}');")
info "Caso 5: PATCH revoke al último admin (${ADMIN_EMAIL})"
http_response=$(curl -sS -o /tmp/last_admin_resp.$$ -w "%{http_code}" -b "${COOKIE_JAR}" \
  -X PATCH "${BASE_URL}/api/admin/users/${admin_test_id}" \
  -H 'content-type: application/json' \
  -d '{"is_admin":false}')
body=$(cat /tmp/last_admin_resp.$$ 2>/dev/null || echo '')
rm -f /tmp/last_admin_resp.$$

if [[ "${http_response}" != "400" ]]; then
  red "Caso 5 FAIL: esperaba 400, recibido ${http_response}. Body: ${body}"
  exit 1
fi
if [[ "${body}" != *"último administrador"* ]]; then
  red "Caso 5 FAIL: detail no contiene 'último administrador'. Body: ${body}"
  exit 1
fi
green "Caso 5 OK: último admin revoke -> 400 con detail correcto"

green "OK: 5/5 casos pasan (super-admin, promote, noop, revoke, último admin)."
