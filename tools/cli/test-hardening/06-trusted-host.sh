#!/usr/bin/env bash
# Verifica TrustedHostMiddleware.
#
# Caso 1: ALLOWED_HOSTS=localhost -> Host: evil.com debe responder 400.
# Caso 2: ALLOWED_HOSTS=*         -> Host: evil.com debe responder 200.
#
# Restaura el .env original al salir.
#
# Uso: bash scripts/test-hardening/06-trusted-host.sh
set -euo pipefail

BASE_URL="${BASE_URL:-http://localhost:8000}"
SERVICE="${SERVICE:-web}"
ENV_FILE="${ENV_FILE:-.env}"
KEY="ALLOWED_HOSTS"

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
    awk -v k="${KEY}" -v v="${value}" 'BEGIN{FS=OFS="="} $1==k{$2=v} {print}' "${ENV_FILE}" > "${ENV_FILE}.tmp"
    mv "${ENV_FILE}.tmp" "${ENV_FILE}"
  else
    printf "\n%s=%s\n" "${KEY}" "${value}" >> "${ENV_FILE}"
  fi
}

restart_with_hosts() {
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

curl_with_host() {
  curl -sS -o /dev/null -w "%{http_code}" \
    -H "Host: evil.com" \
    "${BASE_URL}/api/public/health"
}

backup_env

# --- Caso 1: gate cerrado a 'localhost' ---
restart_with_hosts "localhost"
status=$(curl_with_host || true)
if [[ "${status}" == "400" ]]; then
  green "Caso 1 OK: Host evil con allowed=localhost -> 400"
else
  red "Caso 1 FAIL: esperaba 400, recibido ${status}"
  exit 1
fi

# --- Caso 2: gate abierto a '*' ---
restart_with_hosts "*"
status=$(curl_with_host || true)
if [[ "${status}" == "200" ]]; then
  green "Caso 2 OK: Host evil con allowed=* -> 200"
else
  red "Caso 2 FAIL: esperaba 200, recibido ${status}"
  exit 1
fi

green "OK: TrustedHostMiddleware funciona en ambos casos."
