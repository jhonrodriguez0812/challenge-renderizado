import React from 'react';
import Head from 'next/head';
import RatesTable from '../components/RatesTable';
import RenderBadge from '../components/RenderBadge';
import { FRESH_FOR_MS, MAX_STALE_MS, fetchExchangeRates } from '../utils/ssr';

const RETRY_AFTER_SECONDS = 60;

/*
 * Misma política que la caché en memoria, expresada para un CDN/proxy:
 *  - s-maxage: el CDN sirve su copia sin preguntar durante 10 s.
 *  - stale-while-revalidate: después puede servir la copia vieja (hasta 5 min)
 *    mientras pide una nueva al servidor en segundo plano.
 * `public` porque las tasas son iguales para todos (nunca en datos personales).
 * Sin CDN delante (como en local) esta cabecera no acelera nada por sí sola.
 */
const SUCCESS_CACHE_CONTROL = [
  'public',
  `s-maxage=${FRESH_FOR_MS / 1000}`,
  `stale-while-revalidate=${(MAX_STALE_MS - FRESH_FOR_MS) / 1000}`,
].join(', ');

/**
 * Se ejecuta en el SERVIDOR en cada request, antes de generar el HTML.
 * Lo que devuelve en `props` llega al componente como argumento.
 */
export const getServerSideProps = async ({ res }) => {
  try {
    const { generatedAt, rates } = await fetchExchangeRates();
    res.setHeader('Cache-Control', SUCCESS_CACHE_CONTROL);
    // Solo lo que la página muestra: las props viajan dos veces
    // (en el HTML y en __NEXT_DATA__ para la hidratación).
    return { props: { data: { generatedAt, rates } } };
  } catch (error) {
    // Degradación controlada: en vez de un 500 genérico, la página se
    // renderiza con un mensaje. 503 + Retry-After le dice a los buscadores
    // "falla temporal, vuelve luego" para que no indexen el mensaje de error.
    console.error(`[critical] Tasas no disponibles: ${error.message}`);
    res.statusCode = 503;
    res.setHeader('Retry-After', String(RETRY_AFTER_SECONDS));
    // Nunca cachear un error: el CDN repetiría el 503 aunque la API ya se recuperó.
    res.setHeader('Cache-Control', 'no-store');
    // `null` (no `undefined` ni el objeto Error): las props deben ser JSON.
    return { props: { data: null } };
  }
};

const RatesUnavailable = () => (
  <p role="alert" data-testid="rates-unavailable">
    En este momento no podemos mostrar las tasas de cambio. Intenta de nuevo en unos minutos.
  </p>
);

const CriticalPage = ({ data }) => (
  <>
    <Head>
      <title>Tasas de cambio de hoy en Colombia | Dólar, Euro y más</title>
      <meta
        name="description"
        content="Consulta las tasas de cambio de referencia del día frente al peso colombiano: USD, EUR, GBP, MXN y BRL."
      />
    </Head>
    <main className="container">
      <h1>Tasas de cambio de hoy</h1>
      {data ? (
        <>
          <RenderBadge technique="SSR" where="el servidor (por request)" generatedAt={data.generatedAt} />
          <RatesTable rates={data.rates} />
        </>
      ) : (
        <RatesUnavailable />
      )}
    </main>
  </>
);

export default CriticalPage;
