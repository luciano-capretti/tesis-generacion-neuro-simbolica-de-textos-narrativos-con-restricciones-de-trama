#!/usr/bin/env bash
# Verifica que _load_presets() es thread-safe.
#
# Dispara N requests concurrentes a /api/public/presets mientras tocamos el
# JSON (cambia mtime y dispara reload del cache). Si hay race condition, los
# logs del web container muestran Traceback (KeyError, AttributeError,
# TypeError porque _PRESETS_CACHE quedo en estado inconsistente).
#
# Uso: bash scripts/test-hardening/04a-cache-concurrency.sh
set -euo pipefail

BASE_URL="${BASE_URL:-http://localhost:8000}"
SERVICE="${SERVICE:-web}"
PRESETS_FILE="${PRESETS_FILE:-evaluation/interleaving_experiments.json}"
N_REQUESTS="${N_REQUESTS:-40}"
N_PARALLEL="${N_PARALLEL:-8}"

red()   { printf "\033[31m%s\033[0m\n" "$*"; }
green() { printf "\033[32m%s\033[0m\n" "$*"; }
info()  { printf "\033[36m[+] %s\033[0m\n" "$*"; }

info "Marca de tiempo para filtrar logs:"
START_TS="$(date +%s)"

info "Disparando ${N_REQUESTS} requests con concurrencia ${N_PARALLEL}..."

# Lanzar requests en paralelo y, en simultaneo, tocar el JSON 5 veces
# espaciado para forzar invalidaciones de cache durante la corrida.
(
  for _ in $(seq 1 5); do
    sleep 0.4
    touch "${PRESETS_FILE}"
  done
) &
TOUCH_PID=$!

failed=0
for _ in $(seq 1 "${N_REQUESTS}"); do
  (
    code=$(curl -sS -o /dev/null -w "%{http_code}" "${BASE_URL}/api/public/presets")
    if [[ "${code}" != "200" ]]; then
      echo "FAIL http=${code}"
    fi
  ) &
  if (( $(jobs -r | wc -l) >= N_PARALLEL )); then
    wait -n
  fi
done
wait
wait "${TOUCH_PID}" 2>/dev/null || true

info "Revisando logs de ${SERVICE} en busca de Traceback..."
if docker compose logs --since "$((START_TS - 1))s" "${SERVICE}" 2>&1 \
     | grep -E "Traceback|KeyError|AttributeError|TypeError" | head -5; then
  red "Hay Tracebacks en logs (posible race condition)."
  exit 1
fi

green "OK: ${N_REQUESTS} requests concurrentes con tocar el JSON, sin Tracebacks."
