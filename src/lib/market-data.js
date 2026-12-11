/**
 * Fuente de datos simulada para el laboratorio de renderizado.
 *
 * Simula un backend financiero (tasas de cambio) con una LATENCIA configurable.
 * La latencia es la variable clave del laboratorio: en SSR se suma al TTFB,
 * en CSR se suma después de que el JS carga, y en SSG/ISR se paga en el build
 * (o en segundo plano), nunca en la request del usuario.
 *
 * Configura la latencia con la variable de entorno LAB_LATENCY_MS (default 800).
 */

const DEFAULT_LATENCY_MS = 800;

const BASE_RATES = [
  { pair: 'USD/COP', base: 4012.35 },
  { pair: 'EUR/COP', base: 4378.9 },
  { pair: 'GBP/COP', base: 5104.12 },
  { pair: 'MXN/COP', base: 218.44 },
  { pair: 'BRL/COP', base: 736.08 },
];

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const resolveLatency = () => {
  const parsed = Number(process.env.LAB_LATENCY_MS);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : DEFAULT_LATENCY_MS;
};

// Variación aleatoria de ±0,5 % para que se note cuándo los datos son "frescos".
const withVariation = (value) => {
  const factor = 1 + (Math.random() - 0.5) / 100;
  return Math.round(value * factor * 100) / 100;
};

/**
 * Devuelve un objeto 100 % serializable a JSON (requisito de las props de
 * getServerSideProps/getStaticProps: nada de Date, undefined ni funciones).
 */
export const getExchangeRates = async () => {
  // LAB_LOG_CALLS=1 registra cada llamada: sirve para contar cuántas veces
  // se consulta el backend durante una prueba de carga.
  if (process.env.LAB_LOG_CALLS === '1') console.info('[market-data] llamada a la fuente');
  await wait(resolveLatency());

  return {
    generatedAt: new Date().toISOString(),
    rates: BASE_RATES.map(({ pair, base }) => ({
      pair,
      value: withVariation(base),
    })),
  };
};
