#!/usr/bin/env bash
# Verifica el rate-limit publico en POST /api/public/pairs.
#
# Truco para no quemar plata: enviamos un body que falla la validacion de
# Pydantic ANTES de llegar a la logica de generacion (LLM cost = 0). Por
# ejemplo `{"pair_type":"INVALID"}` rebota como 400 (no esta en el Literal
# permitido) sin tocar OpenAI/Gemini. El rate-limit corre antes que la
# validacion (es middleware), asi que cuenta igual.
#
# Espera:
#   - Primeros 5 requests: status != 429 (200/400/422 segun corresponda).
#   - 6to en adelante: 429 con header Retry-After.
#
# Uso: bash scripts/test-hardening/07-rate-limit.sh
set -euo pipefail

BASE_URL="${BASE_URL:-http://localhost:8000}"
N="${N:-10}"
FP="${FP:-test-fp-$(date +%s)}"

red()   { printf "\033[31m%s\033[0m\n" "$*"; }
green() { printf "\033[32m%s\033[0m\n" "$*"; }
info()  { printf "\033[36m[+] %s\033[0m\n" "$*"; }

info "Disparando ${N} POST /api/public/pairs con fingerprint=${FP}"

count_429=0
count_other=0
seen_retry_after=""
for i in $(seq 1 "${N}"); do
  # Capturamos status + headers en archivos separados.
  curl -sS -D /tmp/rl_headers.txt -o /tmp/rl_body.json \
    -w "%{http_code}" \
    -X POST "${BASE_URL}/api/public/pairs" \
    -H "content-type: application/json" \
    -H "x-client-fingerprint: ${FP}" \
    -d '{"pair_type":"FORZADO_PARA_FALLAR_VALIDACION"}' > /tmp/rl_status.txt
  status=$(cat /tmp/rl_status.txt)
  if [[ "${status}" == "429" ]]; then
    count_429=$((count_429 + 1))
    if [[ -z "${seen_retry_after}" ]]; then
      seen_retry_after=$(grep -i '^retry-after:' /tmp/rl_headers.txt | head -1 || true)
    fi
  else
    count_other=$((count_other + 1))
  fi
  printf "  req %2d -> %s\n" "${i}" "${status}"
done

info "Resumen: non-429=${count_other}, 429=${count_429}"

if (( count_429 < 1 )); then
  red "FAIL: ninguna respuesta 429; el rate-limit no se activo."
  exit 1
fi
if (( count_other < 1 )); then
  red "FAIL: ninguna respuesta non-429; algo bloquea todo (ej. middleware mal montado)."
  exit 1
fi
if [[ -z "${seen_retry_after}" ]]; then
  red "FAIL: las respuestas 429 no incluyen header Retry-After."
  exit 1
fi

green "OK: rate-limit funciona. ${count_other} pasaron, ${count_429} fueron 429."
green "    ${seen_retry_after}"
