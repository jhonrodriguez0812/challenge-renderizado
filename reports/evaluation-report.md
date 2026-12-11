# Informe de evaluación y ajustes (Fase 3)

> Punto de partida: `/critical` con SSR funcionando (Fase 2). La página
> entregaba el contenido correcto, pero cada visita esperaba los ~800 ms de la
> fuente de datos.

## 1. Evaluación del estado inicial

| Aspecto | Hallazgo | Evidencia |
|---|---|---|
| Latencia por visita | Cada request espera a la API: TTFB ≈ latencia del backend | TTFB mediana 809 ms |
| Capacidad bajo carga | El servidor queda limitado por la API, no por su CPU | 20 conexiones × 15 s → **24 req/s**, p50 809 ms, p99 983 ms |
| Carga sobre el backend | **1 llamada a la API por visita**, aunque el dato es el mismo para todos | ~360–380 llamadas en 15 s |
| Caché HTTP | Next envía `private, no-cache, no-store` en páginas SSR | Ningún CDN/proxy puede reutilizar la respuesta |
| Resiliencia | Si la API cae, todos los usuarios ven el mensaje de "no disponible" (503) aunque hace segundos había datos válidos | Comportamiento de la Fase 2 |

**Diagnóstico:** las tasas son **iguales para todos los usuarios** y cambian
cada varios segundos. Calcularlas por request desperdicia tiempo del usuario y
capacidad del backend.

## 2. Ajustes realizados

### Ajuste 1: caché en memoria con *stale-while-revalidate* (`src/utils/ssr.js`)

| Edad del dato en caché | Comportamiento |
|---|---|
| < 10 s (`FRESH_FOR_MS`) | Se responde con el dato guardado. **No se llama a la API** |
| 10 s – 5 min (`MAX_STALE_MS`) | Se responde con el dato guardado **al instante** y se refresca en segundo plano para la siguiente visita |
| > 5 min o sin dato | Se espera a la API (con el timeout de 1500 ms de la Fase 2) |
| API caída, dato < 5 min | **Se sigue mostrando el último dato bueno** en vez del 503 |

Además, si llegan muchas visitas con la caché vencida, todas comparten **una
sola** petición a la API (protección contra *cache stampede*).

### Ajuste 2: cabecera `Cache-Control` para CDN (`src/pages/critical.js`)

```
Éxito:  Cache-Control: public, s-maxage=10, stale-while-revalidate=290
Error:  Cache-Control: no-store   (503 + Retry-After: 60)
```

- Es la misma política del ajuste 1, expresada para un CDN o proxy, de modo que
  un CDN delante pueda responder sin llegar al servidor.
- Los errores **nunca** se cachean; si se cachearan, el CDN repetiría el 503
  aunque la API ya se hubiera recuperado.
- En local, sin CDN, esta cabecera no acelera nada por sí sola. La mejora medida
  viene del ajuste 1.

### Ajuste de soporte: instrumentación

- `LAB_LOG_CALLS=1` registra cada llamada a la fuente, para contar las llamadas
  al backend durante la prueba de carga.
- `scripts/load-test.sh` (autocannon 8.0.0) permite reproducir la prueba de carga.

## 3. Resultados

Entorno: `next build && next start`, local, Next 13.5.11, Node 20.11.1, fuente
con 800 ms de latencia.

### 3.1 Una visita

| Métrica | Antes (Fase 2) | Después (Fase 3) |
|---|---|---|
| TTFB mediana (7 req., `curl`) | 809 ms | **2 ms** (caché caliente) |
| Primera visita tras arrancar el servidor | 809 ms | 871 ms (caché vacía, mismo costo que antes) |
| Lighthouse mobile (`devtools`): LCP | 1431 ms | **1202 ms** (−16 %) |
| Lighthouse: TTFB | 805 ms | 563 ms (solo la latencia de red simulada) |
| `Cache-Control` | `private, no-cache, no-store` | `public, s-maxage=10, stale-while-revalidate=290` |

### 3.2 Bajo carga (autocannon, 20 conexiones, 15 s)

| Página | Req/s | Latencia p50 | Latencia p99 | No-2xx | Llamadas a la API |
|---|---|---|---|---|---|
| `/critical` antes (SSR sin caché) | 24 | 809 ms | 983 ms | 0 | ~360 |
| `/lab/ssr` (SSR sin caché, referencia) | 24 | 816 ms | 846 ms | 0 | 380 |
| **`/critical` después (SSR + caché)** | **2926** | **6 ms** | **13 ms** | 0 | **1** |

**≈ 120× más throughput, latencia p50 ≈ 135× menor y 99,7 % menos llamadas al
backend.**

### 3.3 Verificación del comportamiento de la caché

Se ejecutó el código real de `src/utils/ssr.js` contra una fuente simulada y un
reloj controlado, para validar escenarios que en el servidor exigirían esperar
minutos:

| Escenario | Resultado |
|---|---|
| Caché vacía → espera a la fuente | ✓ |
| Dato fresco → no llama a la fuente | ✓ |
| Dato viejo → responde al instante y refresca en segundo plano | ✓ |
| API caída con dato < 5 min → muestra el último dato bueno | ✓ |
| API caída y dato > 5 min → error (la página responde 503) | ✓ |
| 50 visitas simultáneas sin caché → 1 sola llamada | ✓ |
| API lenta sin caché → timeout a los 1500 ms | ✓ |

## 4. Alternativa evaluada: ISR

| | SSR + caché (elegido) | ISR (`revalidate: 10`) |
|---|---|---|
| LCP (Lighthouse, mobile) | 1202 ms | 1190 ms |
| TTFB con caché caliente | ~2 ms | ~1 ms |
| Frescura | Hasta 10 s (5 min si la API cae) | Hasta 10 s |
| API caída | Muestra el dato hasta 5 min y luego **503 explícito** | Sigue sirviendo la última versión **indefinidamente**, sin forma de avisar |
| Primera visita tras desplegar | Paga la latencia (caché vacía) | Ya está generada en el build |
| Personalización futura por request (cabeceras, A/B, región) | Posible | No |
| Costo de cómputo | Render de React por request (barato con datos en caché) | Casi nulo |

**Decisión: mantener SSR con caché.** En rendimiento quedaron prácticamente
iguales, pero SSR conserva el control sobre **qué tan viejo puede ser el dato**:
en una aplicación financiera, mostrar una tasa de hace horas sin avisar es peor
que mostrar un aviso de "no disponible". **ISR sería la elección** si el negocio
acepta datos sin un límite de antigüedad y se quiere minimizar el costo de
servidor.

## 5. Evaluación de experiencia de usuario

No hubo usuarios reales en este reto, así que la evaluación es **heurística**,
basada en las métricas y en recorrer la página:

| Criterio | Estado |
|---|---|
| El contenido útil (tasas) aparece rápido | ✓ LCP 1,2 s en móvil con throttling |
| Sin saltos de layout | ✓ CLS = 0: la tabla llega en el HTML |
| Interactiva de inmediato | ✓ TBT = 0, ~80 KB de JS |
| El usuario sabe qué tan reciente es el dato | ✓ El badge muestra la hora de obtención (hora Colombia) |
| Si algo falla, el mensaje es claro y no técnico | ✓ "En este momento no podemos mostrar las tasas…" |
| Mobile | ✓ Tabla con scroll horizontal, tipografía fluida, targets ≥ 44 px |

**Para obtener feedback real en producción:** medir Web Vitals de usuarios
reales (RUM) con `reportWebVitals` de Next.js enviado a analítica, y monitorear
el p95 de TTFB y la tasa de respuestas 503.

## 6. Trade-offs y limitaciones aceptadas

- **Frescura:** un usuario puede ver una tasa de hasta 10 s de antigüedad (hasta
  5 min si la API está caída). Hay que validarlo con negocio y cumplimiento. Los
  valores son constantes fáciles de ajustar.
- **Caché por instancia:** vive en la memoria del proceso. Con varias instancias
  o en serverless, cada una tiene la suya; para compartirla se usaría Redis o el
  CDN (para eso está la cabecera del ajuste 2).
- **Arranque en frío:** la primera visita tras reiniciar paga la latencia
  completa, y si la API está caída en ese momento responde 503.
- **Nunca para datos personales:** `public` + caché compartida solo es válido
  porque las tasas son iguales para todos. En una página de saldo sería una fuga
  de información.

## 7. Próximos pasos

1. Poner un CDN delante para aprovechar `s-maxage` y servir desde el borde.
2. RUM con `reportWebVitals` y alertas sobre el p95 de TTFB y la tasa de 503.
3. Precalentar la caché al arrancar el servidor para eliminar el arranque en frío.
4. Llevar la verificación de la sección 3.3 a una suite de pruebas automatizada
   (Vitest) dentro del pipeline de CI.
5. Migrar de Next 13 (fuera de soporte, con CVEs conocidos) a una versión con
   soporte vigente.
