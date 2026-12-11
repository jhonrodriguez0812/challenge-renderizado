import { getExchangeRates } from '../lib/market-data';

/**
 * Tiempo máximo que el servidor espera los datos antes de rendirse.
 *
 * En SSR el usuario ve pantalla en blanco mientras getServerSideProps espera,
 * así que este número ES el peor TTFB posible de la página.
 * 1500 ms ≈ 2× la latencia normal de la fuente (800 ms): tolera picos
 * moderados sin dejar al usuario esperando indefinidamente.
 */
export const DATA_TIMEOUT_MS = 1500;

/** Durante este tiempo el dato en caché se considera fresco: no se consulta la fuente. */
export const FRESH_FOR_MS = 10 * 1000;

/**
 * Edad máxima aceptable de un dato en caché. Entre FRESH_FOR_MS y este valor
 * se sirve el dato guardado y se refresca en segundo plano; si la fuente está
 * caída, se sigue mostrando el último dato bueno en vez de un error.
 */
export const MAX_STALE_MS = 5 * 60 * 1000;

export class DataTimeoutError extends Error {
  constructor(ms) {
    super(`La fuente de datos no respondió en ${ms} ms`);
    this.name = 'DataTimeoutError';
  }
}

/**
 * Compite la promesa original contra un temporizador: gana la que termine
 * primero. Si gana el temporizador, se rechaza con DataTimeoutError.
 * `finally` limpia el temporizador para no dejar timers vivos en el servidor.
 */
const withTimeout = (promise, ms) => {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new DataTimeoutError(ms)), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
};

/*
 * Caché en memoria del proceso de Node. Vive mientras viva el servidor.
 * Limitación: con varias instancias (o serverless) cada una tiene su propia
 * caché; para compartirla se usaría Redis o la caché de un CDN.
 */
let cached = null; // { value, storedAt }
let inFlight = null; // petición en curso compartida

/**
 * Pide datos nuevos a la fuente. Si ya hay una petición en curso, todos los
 * que lleguen se cuelgan de la misma promesa: 50 visitas simultáneas con la
 * caché vencida generan 1 llamada a la API, no 50 ("cache stampede").
 */
const refresh = () => {
  if (!inFlight) {
    inFlight = withTimeout(getExchangeRates(), DATA_TIMEOUT_MS)
      .then((value) => {
        cached = { value, storedAt: Date.now() };
        return value;
      })
      .finally(() => {
        inFlight = null;
      });
  }
  return inFlight;
};

const refreshInBackground = () => {
  refresh().catch((error) => {
    console.error(`[ssr] Refresco en segundo plano falló: ${error.message}`);
  });
};

/**
 * Obtiene las tasas aplicando stale-while-revalidate:
 *  - dato fresco (< FRESH_FOR_MS): se devuelve al instante.
 *  - dato viejo pero aceptable (< MAX_STALE_MS): se devuelve al instante y se
 *    refresca en segundo plano para la siguiente visita.
 *  - sin dato aceptable: se espera a la fuente (con timeout). Si falla, lanza.
 */
export const fetchExchangeRates = async () => {
  const age = cached ? Date.now() - cached.storedAt : Infinity;

  if (age < FRESH_FOR_MS) return cached.value;

  if (age < MAX_STALE_MS) {
    refreshInBackground();
    return cached.value;
  }

  return refresh();
};
