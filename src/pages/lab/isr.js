import React from 'react';
import LabLayout from '../../components/LabLayout';
import RatesTable from '../../components/RatesTable';
import RenderBadge from '../../components/RenderBadge';
import { getExchangeRates } from '../../lib/market-data';

const REVALIDATE_SECONDS = 10;

/**
 * ISR — Incremental Static Regeneration (pre-render + regeneración)
 *
 * Flujo (patrón stale-while-revalidate):
 *  1. En el build se genera el HTML igual que en SSG.
 *  2. Durante REVALIDATE_SECONDS todas las requests reciben ese HTML (rápido).
 *  3. La primera request DESPUÉS de ese tiempo también recibe el HTML viejo
 *     (sigue siendo rápida), pero dispara la regeneración en segundo plano.
 *  4. Las siguientes requests reciben el HTML nuevo.
 *
 * Qué observar:
 *  - Recarga varias veces: la hora no cambia; espera >10 s, recarga dos veces
 *    y verás que la PRIMERA recarga aún muestra el dato viejo.
 *  - Ningún usuario paga la latencia de la API en su TTFB.
 *  - Trade-off: aceptas datos hasta N segundos desactualizados.
 *  - Mira la cabecera: Cache-Control: s-maxage=10, stale-while-revalidate
 */
export const getStaticProps = async () => {
  const data = await getExchangeRates();
  return { props: { data }, revalidate: REVALIDATE_SECONDS };
};

const IsrPage = ({ data }) => (
  <LabLayout
    title="ISR · Regeneración incremental"
    description={`HTML estático que se regenera como máximo cada ${REVALIDATE_SECONDS} segundos.`}
  >
    <RenderBadge technique="ISR" where="el servidor (regeneración en segundo plano)" generatedAt={data.generatedAt} />
    <RatesTable rates={data.rates} />
  </LabLayout>
);

export default IsrPage;
