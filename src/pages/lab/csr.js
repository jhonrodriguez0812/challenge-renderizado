import React, { useEffect, useState } from 'react';
import LabLayout from '../../components/LabLayout';
import RatesTable from '../../components/RatesTable';
import RenderBadge from '../../components/RenderBadge';

/**
 * CSR — Client-Side Rendering
 *
 * Flujo:
 *  1. El servidor envía un HTML "cascarón" (sin tasas) + el JS.
 *  2. El navegador descarga y ejecuta el JS (hidratación).
 *  3. useEffect dispara fetch('/api/rates') → espera la latencia del backend.
 *  4. Recién ahí se pintan los datos.
 *
 * Qué observar:
 *  - "Ver código fuente" (Cmd+Opt+U): el HTML NO contiene las tasas → un bot
 *    de SEO o un usuario con JS lento ve "Cargando…".
 *  - El TTFB es muy bajo (el servidor no espera nada), pero el contenido útil
 *    (LCP) llega tarde: TTFB + JS + latencia de la API.
 *
 * Nota: Next marca esta página como ○ (Static) porque no exporta
 * getServerSideProps/getStaticProps; el cascarón se pre-renderiza en el build.
 */
const STATUS = { loading: 'loading', ready: 'ready', error: 'error' };

const useExchangeRates = () => {
  const [state, setState] = useState({ status: STATUS.loading, data: null });

  useEffect(() => {
    const controller = new AbortController();

    fetch('/api/rates', { signal: controller.signal })
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json();
      })
      .then((data) => setState({ status: STATUS.ready, data }))
      .catch((error) => {
        if (error.name !== 'AbortError') {
          setState({ status: STATUS.error, data: null });
        }
      });

    return () => controller.abort();
  }, []);

  return state;
};

const CsrPage = () => {
  const { status, data } = useExchangeRates();

  return (
    <LabLayout
      title="CSR · Client-Side Rendering"
      description="Los datos se piden desde el navegador después de cargar el JavaScript."
    >
      {status === STATUS.loading && (
        <p className="placeholder" role="status" data-testid="csr-loading">
          Cargando tasas…
        </p>
      )}
      {status === STATUS.error && (
        <p role="alert">No fue posible cargar las tasas. Intenta de nuevo.</p>
      )}
      {status === STATUS.ready && (
        <>
          <RenderBadge technique="CSR" where="el navegador" generatedAt={data.generatedAt} />
          <RatesTable rates={data.rates} />
        </>
      )}
    </LabLayout>
  );
};

export default CsrPage;
