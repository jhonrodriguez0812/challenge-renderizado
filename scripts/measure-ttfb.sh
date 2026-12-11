#!/usr/bin/env bash
# Mide, para cada ruta, desde el punto de vista del servidor:
#   - TTFB (mediana de N requests): cuánto espera el usuario el primer byte.
#   - Tamaño del HTML.
#   - Si el HTML ya trae los datos (filas de la tabla) → SEO / LCP sin JS.
#   - Cabecera Cache-Control que envía Next.
#
# Uso: pnpm build && pnpm start   (en otra terminal)
#      ./scripts/measure-ttfb.sh [base_url] [runs] [ruta...]
set -euo pipefail

BASE_URL="${1:-http://localhost:3000}"
RUNS="${2:-7}"
if [ "$#" -gt 2 ]; then
  ROUTES=("${@:3}")
else
  ROUTES=(/lab/csr /lab/ssr /lab/ssg /lab/isr)
fi

median() { sort -n | awk '{a[NR]=$1} END {print a[int((NR+1)/2)]}'; }

printf '| Ruta | TTFB mediana (ms) | HTML (KB) | Filas con datos en el HTML | Cache-Control |\n'
printf '|---|---|---|---|---|\n'

for route in "${ROUTES[@]}"; do
  url="${BASE_URL}${route}"
  curl -s -o /dev/null "$url" # calentamiento (primera compilación/caché en frío)

  ttfb=$(for _ in $(seq "$RUNS"); do
    curl -s -o /dev/null -w '%{time_starttransfer}\n' "$url"
  done | awk '{printf "%d\n", $1 * 1000}' | median)

  body=$(curl -s "$url")
  size=$(printf '%s' "$body" | wc -c | awk '{printf "%.1f", $1 / 1024}')
  # `|| true`: en CSR no hay filas, grep devuelve 1 y con pipefail abortaría el script.
  rows=$( (printf '%s' "$body" | grep -o 'data-testid="rate-row"' || true) | wc -l | tr -d ' ')
  cache=$(curl -s -o /dev/null -D - "$url" | awk -F': ' 'tolower($1)=="cache-control"{print $2}' | tr -d '\r')

  printf '| `%s` | %s | %s | %s | `%s` |\n' "$route" "$ttfb" "$size" "$rows" "${cache:-n/a}"
done
