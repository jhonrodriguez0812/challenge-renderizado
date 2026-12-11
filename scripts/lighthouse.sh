#!/usr/bin/env bash
# Corre Lighthouse (mobile, throttling simulado por defecto) sobre cada ruta y
# resume las métricas clave en una tabla Markdown.
#
# Uso: pnpm build && pnpm start   (en otra terminal)
#      THROTTLING=devtools ./scripts/lighthouse.sh [base_url] [ruta...]
#
# THROTTLING=simulate (default de Lighthouse) ESTIMA los tiempos con un modelo;
# THROTTLING=devtools aplica la red/CPU lenta de verdad y MIDE (más fiel para
# comparar técnicas de renderizado, pero con más varianza entre corridas).
# Los JSON completos quedan en reports/lighthouse/ (ignorados por git).
set -euo pipefail

# 12.x: compatible con Node >=18.16 (la 13.x exige Node >=22.19).
LIGHTHOUSE_VERSION="12.8.2"
# Perfil de Chrome desechable: evita choques con tu Chrome abierto.
CHROME_PROFILE="$(mktemp -d)"
THROTTLING="${THROTTLING:-simulate}"
trap 'rm -rf "$CHROME_PROFILE"' EXIT
BASE_URL="${1:-http://localhost:3000}"
if [ "$#" -gt 1 ]; then
  ROUTES=("${@:2}")
else
  ROUTES=(/lab/csr /lab/ssr /lab/ssg /lab/isr)
fi

OUT_DIR="reports/lighthouse"
mkdir -p "$OUT_DIR"

printf '| Ruta | Performance | TTFB (ms) | FCP (ms) | LCP (ms) | TBT (ms) | CLS | Fin de /api/rates (ms) |\n'
printf '|---|---|---|---|---|---|---|---|\n'

for route in "${ROUTES[@]}"; do
  name=$(printf '%s' "$route" | tr '/' '_' | sed 's/^_//')
  report="$OUT_DIR/${name}.json"

  pnpm dlx "lighthouse@${LIGHTHOUSE_VERSION}" "${BASE_URL}${route}" \
    --quiet --only-categories=performance --throttling-method="$THROTTLING" \
    --chrome-flags="--headless=new --no-first-run --user-data-dir=${CHROME_PROFILE}" \
    --output=json --output-path="$report" > /dev/null

  node -e '
    const r = require(process.argv[1]);
    const n = (id) => Math.round(r.audits[id].numericValue);
    const row = [
      "`" + process.argv[2] + "`",
      Math.round(r.categories.performance.score * 100),
      n("server-response-time"),
      n("first-contentful-paint"),
      n("largest-contentful-paint"),
      n("total-blocking-time"),
      r.audits["cumulative-layout-shift"].numericValue.toFixed(3),
      // Solo CSR llama a la API desde el navegador: marca cuándo llegan los datos.
      (() => {
        const req = r.audits["network-requests"].details.items.find((i) => i.url.includes("/api/rates"));
        return req ? Math.round(req.networkEndTime) : "—";
      })(),
    ];
    console.log("| " + row.join(" | ") + " |");
  ' "$PWD/$report" "$route"
done
