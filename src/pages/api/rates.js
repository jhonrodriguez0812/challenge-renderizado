import { getExchangeRates } from '../../lib/market-data';

/**
 * Endpoint HTTP que SOLO consume la página CSR (el navegador necesita una URL).
 *
 * ⚠️ Error común: llamar a este endpoint desde getServerSideProps/getStaticProps
 * con fetch('http://localhost:3000/api/rates'). Eso agrega un salto HTTP extra
 * dentro del mismo servidor y rompe en el build (no hay servidor corriendo).
 * En el servidor se importa la función directamente: getExchangeRates().
 */
export default async function handler(req, res) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ error: 'Método no permitido' });
  }

  try {
    const data = await getExchangeRates();
    res.setHeader('Cache-Control', 'no-store');
    return res.status(200).json(data);
  } catch {
    return res.status(502).json({ error: 'No fue posible obtener las tasas' });
  }
}
