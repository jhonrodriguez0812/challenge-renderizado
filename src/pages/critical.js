import React from 'react';
import Head from 'next/head';
import RatesTable from '../components/RatesTable';
import RenderBadge from '../components/RenderBadge';
import { fetchExchangeRates } from '../utils/ssr';

const RETRY_AFTER_SECONDS = 60;

/**
 * Se ejecuta en el SERVIDOR en cada request, antes de generar el HTML.
 * Lo que devuelve en `props` llega al componente como argumento.
 */
export const getServerSideProps = async ({ res }) => {
  try {
    const { generatedAt, rates } = await fetchExchangeRates();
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
