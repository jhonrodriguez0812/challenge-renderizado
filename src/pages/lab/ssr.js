import React from 'react';
import LabLayout from '../../components/LabLayout';
import RatesTable from '../../components/RatesTable';
import RenderBadge from '../../components/RenderBadge';
import { getExchangeRates } from '../../lib/market-data';

/**
 * SSR — Server-Side Rendering
 *
 * Flujo (en CADA request):
 *  1. Next ejecuta getServerSideProps en el servidor → espera la latencia.
 *  2. Renderiza el componente a HTML con los datos ya incluidos.
 *  3. Envía HTML completo + JS + los props serializados en __NEXT_DATA__.
 *  4. El navegador muestra el HTML de inmediato y luego HIDRATA (conecta eventos).
 *
 * Qué observar:
 *  - "Ver código fuente": las tasas SÍ están en el HTML → bueno para SEO y LCP.
 *  - El TTFB incluye la latencia del backend: si la API tarda 800 ms, el
 *    usuario ve pantalla en blanco ~800 ms. SSR traslada la espera, no la elimina.
 *  - Busca <script id="__NEXT_DATA__">: los mismos datos viajan DOS veces
 *    (en el HTML y en JSON para hidratar). Props grandes = página pesada.
 */
export const getServerSideProps = async () => {
  const data = await getExchangeRates();
  return { props: { data } };
};

const SsrPage = ({ data }) => (
  <LabLayout
    title="SSR · Server-Side Rendering"
    description="El servidor obtiene los datos y genera el HTML en cada petición."
  >
    <RenderBadge technique="SSR" where="el servidor (por request)" generatedAt={data.generatedAt} />
    <RatesTable rates={data.rates} />
  </LabLayout>
);

export default SsrPage;
