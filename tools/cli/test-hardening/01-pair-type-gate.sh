#!/usr/bin/env bash
# Verifica el gate server-side de `pair_type` en POST /api/public/pairs.
#
# Caso 1: EVALUATOR_DEV_MODE apagado -> request con pair_type debe ser 400.
# Caso 2: EVALUATOR_DEV_MODE prendido -> request con pair_type debe ser 200
#         y el body de respuesta debe contener "debug".
#
# El servicio web lee env vars desde `.env` (env_file de docker-compose.yml),
# asi que para alternar entre los dos casos editamos `.env` temporalmente y
# reiniciamos el container. Al finalizar restauramos el `.env` original.
#
# Uso: bash scripts/test-hardening/01-pair-type-gate.sh
set -euo pipefail

BASE_URL="${BASE_URL:-http://localhost:8000}"
SERVICE="${SERVICE:-web}"
ENV_FILE="${ENV_FILE:-.env}"
KEY="EVALUATOR_DEV_MODE"

red()   { printf "\033[31m%s\033[0m\n" "$*"; }
green() { printf "\033[32m%s\033[0m\n" "$*"; }
info()  { printf "\033[36m[+] %s\033[0m\n" "$*"; }

backup_env() {
  cp "${ENV_FILE}" "${ENV_FILE}.bak.$$"
}
restore_env() {
  if [[ -f "${ENV_FILE}.bak.$$" ]]; then
    mv "${ENV_FILE}.bak.$$" "${ENV_FILE}"
    info "Restaurado ${ENV_FILE} original; reiniciando ${SERVICE}"
    docker compose up -d "${SERVICE}" >/dev/null
  fi
}
trap restore_env EXIT

set_env_value() {
  local value="$1"
  if grep -qE "^${KEY}=" "${ENV_FILE}"; then
    # macOS sed y gnu sed difieren; usamos un tmp file portable
    awk -v k="${KEY}" -v v="${value}" 'BEGIN{FS=OFS="="} $1==k{$2=v} {print}' "${ENV_FILE}" > "${ENV_FILE}.tmp"
    mv "${ENV_FILE}.tmp" "${ENV_FILE}"
  else
    printf "\n%s=%s\n" "${KEY}" "${value}" >> "${ENV_FILE}"
  fi
}

restart_with_dev_mode() {
  local value="$1"
  info "Reiniciando ${SERVICE} con ${KEY}=${value}"
  set_env_value "${value}"
  docker compose up -d "${SERVICE}" >/dev/null
  for _ in $(seq 1 30); do
    if curl -fsS "${BASE_URL}/api/public/health" >/dev/null 2>&1; then
      return 0
    fi
    sleep 1
  done
  red "Timeout esperando a ${SERVICE}"; exit 1
}

post_pair_with_type() {
  curl -sS -o /tmp/pair_resp.json -w "%{http_code}" \
    -X POST "${BASE_URL}/api/public/pairs" \
    -H 'content-type: application/json' \
    -d '{"pair_type":"0v3"}'
}

backup_env

# --- Caso 1: gate cerrado ---
restart_with_dev_mode "false"
status=$(post_pair_with_type || true)
if [[ "${status}" == "400" ]]; then
  green "Caso 1 OK: pair_type sin dev mode -> 400"
else
  red "Caso 1 FAIL: esperaba 400, recibido ${status}"
  cat /tmp/pair_resp.json; echo
  exit 1
fi

# --- Caso 2: gate abierto ---
# Nota: este caso genera un par real (2 LLMs + 2 LaaJ). Puede tardar 30-90s.
restart_with_dev_mode "true"
info "Generando par real (puede tardar 30-90s)..."
status=$(post_pair_with_type || true)
if [[ "${status}" == "200" ]] && grep -q '"debug"' /tmp/pair_resp.json; then
  green "Caso 2 OK: pair_type con dev mode -> 200 y body trae debug"
else
  red "Caso 2 FAIL: status=${status}, body:"
  cat /tmp/pair_resp.json; echo
  exit 1
fi

green "OK: gate de pair_type funciona en ambos casos."
