# Informe de rendimiento: SSR en la página crítica (Fase 2)

## 1. Página seleccionada y por qué SSR

**Página:** `/critical`, convertida en **"Tasas de cambio de hoy"**.

| Necesidad de la página | Por qué SSR la cubre |
|---|---|
| Es pública y debe aparecer en buscadores y en previews de enlaces | El HTML llega con las tasas; no depende de que el crawler ejecute JS |
| El dato debe estar fresco (tasas del momento) | Se consulta en cada request; SSG mostraría la tasa del día del build |
| Carga inicial rápida del contenido útil | En la Fase 1, SSR mostró los datos ~1,2 s antes que CSR |

Se descartó **SSG** porque el dato quedaría congelado en el momento del build.
**ISR** es una alternativa válida y se evalúa en la Fase 3.

## 2. Problemas encontrados en el código base

| # | Problema | Efecto | Corrección |
|---|---|---|---|
| 1 | `fetch('https://api.example.com/data')`: dominio inexistente | `TypeError: fetch failed — getaddrinfo ENOTFOUND` → **HTTP 500** en cada visita | Fuente de datos real (`getExchangeRates`, simulada con 800 ms de latencia) |
| 2 | Sin `try/catch` en `getServerSideProps` | Cualquier falla de la API tumba la página completa | `try/catch` con degradación controlada |
| 3 | Sin tiempo máximo de espera | Si la API se cuelga, el usuario ve pantalla en blanco indefinidamente | Timeout de 1500 ms con `Promise.race` |
| 4 | El componente leía `router.query.data` (la URL) en vez de la prop `data` | **El SSR no servía de nada**: el servidor traía los datos y el componente los ignoraba | El componente recibe `({ data })` como prop |
| 5 | `<title>` y `description` genéricos ("Página con SSR implementado") | SEO nulo aunque el HTML se renderice en servidor | Título y descripción con el contenido real |

## 3. Implementación

**`src/utils/ssr.js`**: `fetchExchangeRates()` envuelve la fuente de datos con un
timeout:

```js
const withTimeout = (promise, ms) => {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new DataTimeoutError(ms)), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
};
```

**`src/pages/critical.js`**:

```js
export const getServerSideProps = async ({ res }) => {
  try {
    const { generatedAt, rates } = await fetchExchangeRates();
    return { props: { data: { generatedAt, rates } } };
  } catch (error) {
    console.error(`[critical] Tasas no disponibles: ${error.message}`);
    res.statusCode = 503;
    res.setHeader('Retry-After', '60');
    return { props: { data: null } };
  }
};

const CriticalPage = ({ data }) => ( /* tabla si hay datos, mensaje si no */ );
```

### Decisiones

| Decisión | Alternativas consideradas | Razón |
|---|---|---|
| Timeout de **1500 ms** | Sin timeout / 3000 ms / 500 ms | En SSR el timeout es el **peor TTFB posible**. 1,5 s ≈ 2× la latencia normal (800 ms): tolera picos sin dejar al usuario esperando indefinidamente |
| Si falla: página con mensaje y **HTTP 503 + `Retry-After`** | 500 genérico / 200 con mensaje / `notFound` (404) | El usuario ve un mensaje claro en vez de un error. 503 le indica a los buscadores que es temporal, así que no indexan el mensaje de error (con 200 sí lo harían) y no borran la página (con 404 sí lo harían) |
| Props mínimas: solo `generatedAt` y `rates` | Pasar la respuesta completa de la API | Las props viajan **dos veces** (en el HTML y en `__NEXT_DATA__`). Payload actual: 416 bytes |
| `data: null` en caso de error | `undefined` / pasar el `Error` | Las props deben ser JSON serializable; `undefined` y `Error` rompen `getServerSideProps` |
| Fecha formateada con zona horaria fija (`America/Bogota`) | `toLocaleString()` sin opciones | Evita *hydration mismatch* entre el servidor (UTC) y el navegador |

## 4. Resultados

Entorno: `next build && next start` (producción), local, Next 13.5.11, Node 20.11.1.

### 4.1 Antes vs. después (servidor, `curl`)

| Métrica | Antes | Después |
|---|---|---|
| Código HTTP | **500** | **200** |
| Contenido | "500: Internal Server Error" | 5 tasas en el HTML |
| `<title>` | `500: Internal Server Error` | `Tasas de cambio de hoy en Colombia \| Dólar, Euro y más` |
| `meta description` | Ausente | Presente y descriptiva |
| TTFB mediana (7 req.) | ~4 ms (falla al instante) | **809 ms** (≈ latencia de la API) |
| HTML | 2,2 KB (página de error) | 2,6 KB |
| Payload de hidratación (`__NEXT_DATA__`) | n/a | 416 bytes |

> El TTFB de "antes" parece mejor, pero es engañoso: era rápido porque fallaba
> rápido. Un TTFB nunca se debe reportar sin el código HTTP que lo acompaña.

### 4.2 Experiencia de usuario (Lighthouse 12.8.2, mobile, throttling `devtools`)

| Página | Perf. | TTFB (ms) | FCP (ms) | LCP (ms) | TBT (ms) | CLS | Datos visibles (ms) |
|---|---|---|---|---|---|---|---|
| `/critical` (SSR, después) | 100 | 805 | 1431 | 1431 | 0 | 0.000 | **≈ 1431** |
| `/lab/csr` (referencia CSR, Fase 1) | 100 | 563 | 1202 | 1202 | 0 | 0.000 | ≈ 2605 |

- Con SSR, los datos son visibles **~1,2 s antes (≈ 45 % menos)** que el
  equivalente en CSR.
- El elemento LCP ahora es contenido con datos (el badge de actualización que
  acompaña a la tabla), no un texto estático.
- CLS = 0: la tabla llega en el HTML, no hay saltos de layout al cargar datos.

### 4.3 Resiliencia: API lenta (5000 ms, `LAB_LATENCY_MS=5000`)

| Página | HTTP | TTFB | Qué ve el usuario |
|---|---|---|---|
| `/critical` (con timeout) | **503** + `Retry-After: 60` | **1,57 s** | Mensaje: "En este momento no podemos mostrar las tasas…" |
| `/lab/ssr` (sin timeout, referencia) | 200 | **5,02 s** | Pantalla en blanco 5 s y luego los datos |

Log del servidor: `[critical] Tasas no disponibles: La fuente de datos no respondió en 1500 ms`.

## 5. Conclusión

La página crítica pasó de **no funcionar (500)** a entregar el contenido
completo en el HTML, con SEO correcto y los datos visibles ~45 % antes que con
CSR. El timeout acota el peor caso a ~1,5 s en vez de depender de la API.

**Pendiente para la Fase 3:** la respuesta se envía con
`Cache-Control: private, no-cache, no-store`, así que **cada visita paga los
800 ms de la API** aunque las tasas sean las mismas para todos los usuarios.
Hay que evaluar caché HTTP (`s-maxage` + `stale-while-revalidate`) e ISR.
