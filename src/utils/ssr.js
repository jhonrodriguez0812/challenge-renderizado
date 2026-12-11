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

/**
 * Obtiene las tasas con tiempo máximo. Lanza un error si la fuente falla o
 * tarda demasiado; quien la llama (getServerSideProps) decide qué mostrar.
 */
export const fetchExchangeRates = () => withTimeout(getExchangeRates(), DATA_TIMEOUT_MS);
