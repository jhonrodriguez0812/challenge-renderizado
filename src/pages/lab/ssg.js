import React from 'react';
import LabLayout from '../../components/LabLayout';
import RatesTable from '../../components/RatesTable';
import RenderBadge from '../../components/RenderBadge';
import { getExchangeRates } from '../../lib/market-data';

/**
 * SSG — Static Site Generation (pre-render en build)
 *
 * Flujo:
 *  1. Durante `pnpm build`, Next ejecuta getStaticProps UNA vez.
 *  2. Guarda el HTML resultante en .next/server/pages/lab/ssg.html.
 *  3. Cada request recibe ese archivo tal cual (cacheable en CDN).
 *
 * Qué observar:
 *  - El build tarda la latencia de la API (mira el log del build).
 *  - TTFB mínimo y HTML completo → el mejor LCP posible.
 *  - La hora del badge es la del BUILD y nunca cambia: para tasas de cambio
 *    esto es un problema de negocio (dato viejo), no de rendimiento.
 *    Ideal para contenido que cambia poco: términos, FAQ, landing de productos.
 */
export const getStaticProps = async () => {
  const data = await getExchangeRates();
  return { props: { data } };
};

const SsgPage = ({ data }) => (
  <LabLayout
    title="SSG · Pre-render en build"
    description="El HTML se generó una sola vez, al compilar el proyecto."
  >
    <RenderBadge technique="SSG" where="el build" generatedAt={data.generatedAt} />
    <RatesTable rates={data.rates} />
  </LabLayout>
);

export default SsgPage;
