#!/usr/bin/env bash
# Prueba de carga: simula muchos usuarios a la vez y resume throughput y latencia.
# Lighthouse mide UNA visita; esto mide cómo se comporta el servidor con tráfico.
#
# Uso: pnpm build && pnpm start   (en otra terminal)
#      ./scripts/load-test.sh [base_url] [conexiones] [segundos] [ruta...]
set -euo pipefail

AUTOCANNON_VERSION="8.0.0"
BASE_URL="${1:-http://localhost:3000}"
CONNECTIONS="${2:-20}"
DURATION="${3:-15}"
if [ "$#" -gt 3 ]; then
  ROUTES=("${@:4}")
else
  ROUTES=(/critical)
fi

printf '| Ruta | Req/s (prom.) | Latencia p50 (ms) | Latencia p99 (ms) | Respuestas no-2xx |\n'
printf '|---|---|---|---|---|\n'

for route in "${ROUTES[@]}"; do
  pnpm dlx "autocannon@${AUTOCANNON_VERSION}" --json \
    -c "$CONNECTIONS" -d "$DURATION" "${BASE_URL}${route}" 2>/dev/null |
    node -e '
      let raw = "";
      process.stdin.on("data", (c) => (raw += c)).on("end", () => {
        const r = JSON.parse(raw);
        const row = [
          "`" + process.argv[1] + "`",
          Math.round(r.requests.average),
          r.latency.p50,
          r.latency.p99,
          r.non2xx,
        ];
        console.log("| " + row.join(" | ") + " |");
      });
    ' "$route"
done
