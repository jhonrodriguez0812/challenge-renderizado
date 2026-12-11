# Informe comparativo de técnicas de renderizado (Fase 1)

> Objetivo: entender CSR, SSR y pre-render (SSG/ISR), medir su impacto real en
> carga inicial e interactividad, y decidir cuál conviene a cada tipo de página
> de una aplicación financiera.

## 1. Qué es cada técnica

La pregunta que separa a las técnicas es una sola: **¿dónde y cuándo se
convierten los datos en HTML?**

| Técnica | ¿Dónde se genera el HTML con datos? | ¿Cuándo? | En Next.js (Pages Router) |
|---|---|---|---|
| **CSR** (Client-Side Rendering) | En el navegador | Después de descargar y ejecutar el JS y de llamar a la API | Sin `getServerSideProps`/`getStaticProps`; datos con `useEffect` + `fetch` |
| **SSR** (Server-Side Rendering) | En el servidor | En **cada** request | `getServerSideProps` |
| **SSG** (pre-render en build) | En el servidor de build | **Una vez**, en `next build` | `getStaticProps` |
| **ISR** (pre-render incremental) | En el servidor | En el build y luego en segundo plano cada *N* s | `getStaticProps` + `revalidate` |

En todas las técnicas que usan servidor, el navegador recibe HTML y después
**hidrata**: React vuelve a ejecutar los componentes en el cliente para conectar
eventos. Por eso los datos viajan dos veces, como HTML y como JSON dentro de
`<script id="__NEXT_DATA__">`.

```
CSR  navegador: GET html (vacío) -> GET js -> hidrata -> GET /api/rates -> pinta datos
SSR  servidor:  espera API -> render HTML  | navegador: pinta datos -> GET js -> hidrata
SSG  build:     espera API -> render HTML  | request: sirve archivo -> pinta -> hidrata
ISR  igual que SSG + cada N s: sirve el viejo y regenera en segundo plano (stale-while-revalidate)
```

## 2. Laboratorio

Para comparar en igualdad de condiciones se implementaron **los mismos datos**
(tasas de cambio) y **el mismo componente** (`RatesTable`) con las 4 técnicas.
Lo único que cambia entre variantes es dónde y cuándo se obtienen los datos.

| Ruta | Técnica | Archivo |
|---|---|---|
| `/lab/csr` | CSR | `src/pages/lab/csr.js` |
| `/lab/ssr` | SSR | `src/pages/lab/ssr.js` |
| `/lab/ssg` | SSG | `src/pages/lab/ssg.js` |
| `/lab/isr` | ISR (`revalidate: 10`) | `src/pages/lab/isr.js` |

- **Fuente de datos:** `src/lib/market-data.js`, con una latencia simulada de
  **800 ms** (`LAB_LATENCY_MS`) que representa un backend financiero real.
- **Entorno:** `next build && next start` (modo producción), en local, sin CDN,
  con Node 20.11.1 y Next 13.5.11.
- **Reproducir:** `./scripts/measure-ttfb.sh` y
  `THROTTLING=devtools ./scripts/lighthouse.sh`.

## 3. Resultados

### 3.1 Lo que entrega el servidor (`curl`, mediana de 7 requests, sin throttling)

| Ruta | TTFB mediana (ms) | HTML (KB) | Filas con datos en el HTML | Cache-Control |
|---|---|---|---|---|
| `/lab/csr` | 2 | 2.1 | 0 | `n/a` |
| `/lab/ssr` | 810 | 2.9 | 5 | `private, no-cache, no-store, max-age=0, must-revalidate` |
| `/lab/ssg` | 1 | 3.0 | 5 | `s-maxage=31536000, stale-while-revalidate` |
| `/lab/isr` | 1 | 2.9 | 5 | `s-maxage=10, stale-while-revalidate` |

### 3.2 Lo que vive el usuario (Lighthouse 12.8.2, mobile, throttling real `devtools`)

| Ruta | Perf. | TTFB (ms) | FCP (ms) | LCP (ms) | TBT (ms) | CLS | Datos visibles (ms) |
|---|---|---|---|---|---|---|---|
| `/lab/csr` | 100 | 563 | 1202 | 1202 | 0 | 0.000 | **≈ 2605** (fin de `/api/rates`) |
| `/lab/ssr` | 100 | 803 | 1426 | 1426 | 0 | 0.000 | **≈ 1426** (vienen en el HTML) |
| `/lab/ssg` | 100 | 563 | 1203 | 1203 | 0 | 0.000 | **≈ 1203** |
| `/lab/isr` | 100 | 563 | 1203 | 1203 | 0 | 0.000 | **≈ 1203** |

> El TTFB de 563 ms en SSG, ISR y CSR es la latencia de red móvil que simula
> DevTools, no tiempo de servidor. En SSR esa latencia se solapa con los 800 ms
> que tarda la API.

### 3.3 Observación de frescura (badge "datos obtenidos a las…")

| Técnica | ¿Cuándo cambia la hora al recargar? |
|---|---|
| CSR | En cada recarga, después de ver "Cargando tasas…" |
| SSR | En cada recarga, sin estado de carga |
| SSG | Nunca: muestra la hora del build |
| ISR | Como máximo cada 10 s. La primera request después de vencer el plazo **todavía recibe el dato viejo** y dispara la regeneración |

## 4. Análisis

1. **SSR no elimina la espera, la mueve.** SSR tiene el peor TTFB (803–810 ms,
   casi exactamente la latencia de la API). Aun así, los datos se ven unos
   **1,2 s antes que en CSR** (1426 vs 2605 ms), porque CSR encadena tres viajes:
   HTML, luego JS y luego API.
2. **SSG/ISR ganan en todo lo medible**: TTFB de ~1 ms, datos en el HTML y una
   respuesta cacheable en CDN. Su costo no es de rendimiento, es de
   **frescura**: el dato puede estar desactualizado.
3. **CSR luce bien en Lighthouse y es el peor para el usuario.** Su LCP (1202 ms)
   es el mismo de SSG porque el LCP lo marca el párrafo de descripción, no la
   tabla. Los datos llegan a los ~2,6 s.
4. **Con este tamaño de página la interactividad es igual en las 4 (TBT = 0).**
   La hidratación cuesta lo mismo porque el JS es idéntico (≈ 83 KB first load).
   Con páginas más pesadas, SSR/SSG agregan costo de hidratación y aparece el
   "uncanny valley": el usuario ve la página pero aún no puede interactuar.
5. **SEO:** solo SSR, SSG e ISR entregan las tasas en el HTML. Un crawler que no
   ejecuta JS, o un preview de enlace en WhatsApp o Slack, ve CSR vacío.

## 5. Ventajas y desventajas

| | CSR | SSR | SSG | ISR |
|---|---|---|---|---|
| **TTFB** | Muy bajo | Alto (= latencia del backend) | Mínimo | Mínimo |
| **Datos visibles** | Tarde (HTML → JS → API) | Medio | Inmediato | Inmediato |
| **SEO / previews** | Malo | Bueno | Excelente | Excelente |
| **Frescura del dato** | Tiempo real | Tiempo real | La del build | Hasta *N* s de retraso |
| **Costo de servidor** | Bajo (solo API) | Alto (render por request) | Casi nulo | Bajo |
| **Escala ante picos** | Buena | Limitada por servidor y backend | Excelente (CDN) | Excelente (CDN) |
| **Datos personalizados / privados** | Sí | Sí | No | No |
| **Si la API falla** | Error parcial en la UI | **La página entera falla (500)** | Falla el build | Se sigue sirviendo la última versión buena |
| **Complejidad** | Baja | Media (servidor Node, errores, timeouts) | Baja | Media (invalidación) |

## 6. Recomendación por tipo de página (contexto financiero)

| Página | Técnica recomendada | Razón |
|---|---|---|
| Landing pública, términos, FAQ | **SSG** | Contenido estable, SEO crítico, tráfico alto |
| Catálogo y detalle de productos (CDT, créditos) | **ISR** (minutos u horas) | SEO y velocidad; las tasas de producto cambian poco |
| Tasas o cotizaciones públicas | **ISR** (segundos) o **SSR + caché corta** | SEO y frescura; depende de cuánto retraso tolere el negocio y regulación |
| Resumen de cuenta / dashboard del cliente | **SSR** (o CSR) | Dato personal y siempre fresco; no se puede cachear en CDN; no requiere SEO |
| Flujo transaccional (transferencias, pagos) | **CSR** dentro de una página ya cargada | Muy interactivo, detrás de login, sin SEO |

> No hay una técnica "mejor". Se decide por página, según tres ejes: **¿necesita
> SEO? ¿qué tan fresco debe ser el dato? ¿es personal o público?**

## 7. Errores comunes encontrados durante el laboratorio

| Error | Síntoma | Cómo se evitó |
|---|---|---|
| Llamar a `/api/...` propio desde `getServerSideProps` | Un salto HTTP extra y falla en `next build` (no hay servidor) | Importar la función de datos directamente (`getExchangeRates`) |
| Formatear fechas sin zona horaria fija | *Hydration mismatch*: el servidor (UTC) y el navegador (Bogotá) generan HTML distinto | `Intl.DateTimeFormat` con `timeZone: 'America/Bogota'` |
| Pasar `Date`, `undefined` o funciones en props | Error de serialización en `getServerSideProps` | Solo valores JSON (`generatedAt` como ISO string) |
| `fetch` en `useEffect` sin cancelar | `setState` sobre componente desmontado / condiciones de carrera | `AbortController` en el cleanup |
| Confiar ciegamente en el LCP | CSR obtiene el mismo LCP que SSG aunque sus datos llegan 1,4 s después | Medir también cuándo llegan los datos (`/api/rates`) |
| Confiar en throttling simulado | Lighthouse *simulate* dio FCP < TTFB en SSR (imposible) y métricas casi idénticas | Usar `--throttling-method=devtools` para comparar técnicas |
| Asumir que SSR es "más rápido" | TTFB de SSR = latencia del backend | Medir TTFB; considerar caché o ISR |

## 8. Limitaciones de la medición

- Se midió en local, sin CDN ni latencia de red real entre servidor y backend.
- La latencia de la API es fija (800 ms). En producción varía, y en SSR el p95
  del backend se convierte directamente en el p95 del TTFB.
- Una sola corrida de Lighthouse por variante con throttling `devtools`. Para
  conclusiones finas conviene repetir 3–5 veces y tomar la mediana.

## 9. Conclusión

Para la página crítica de la Fase 2, una página pública que necesita **SEO y
datos frescos**, SSR es una opción válida: entrega los datos ~1,2 s antes que
CSR y es indexable. El laboratorio también deja claros sus riesgos: **TTFB atado
a la latencia del backend** y **la página completa cae si la API falla**. Esos
dos puntos son los que hay que resolver en la implementación (Fase 2) y en los
ajustes (Fase 3): timeouts, manejo de errores, caché y evaluar ISR.
