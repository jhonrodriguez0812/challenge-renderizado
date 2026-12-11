import React from 'react';
import Link from 'next/link';
import LabLayout from '../../components/LabLayout';

const VARIANTS = [
  { href: '/lab/csr', name: 'CSR', when: 'Navegador, después de cargar el JS', html: 'Vacío (cascarón)' },
  { href: '/lab/ssr', name: 'SSR', when: 'Servidor, en cada request', html: 'Completo' },
  { href: '/lab/ssg', name: 'SSG', when: 'Servidor, una vez en el build', html: 'Completo' },
  { href: '/lab/isr', name: 'ISR', when: 'Build + regeneración cada 10 s', html: 'Completo' },
];

const LabIndex = () => (
  <LabLayout
    title="Laboratorio de renderizado"
    description="Los mismos datos (tasas de cambio con latencia simulada) renderizados con cuatro técnicas."
  >
    <div className="table-scroll">
      <table>
        <caption>Variantes disponibles</caption>
        <thead>
          <tr>
            <th scope="col">Técnica</th>
            <th scope="col">¿Dónde y cuándo se obtienen los datos?</th>
            <th scope="col">¿Qué HTML llega?</th>
          </tr>
        </thead>
        <tbody>
          {VARIANTS.map(({ href, name, when, html }) => (
            <tr key={href}>
              <th scope="row">
                <Link href={href}>{name}</Link>
              </th>
              <td>{when}</td>
              <td>{html}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
    <h2>Cómo experimentar</h2>
    <ol>
      <li>Abre cada variante y usa “Ver código fuente”: ¿aparecen las tasas en el HTML?</li>
      <li>Recarga varias veces y mira la hora del badge: ¿cuándo cambia?</li>
      <li>DevTools → Network → throttling “Slow 4G” → recarga: ¿qué ves primero?</li>
      <li>DevTools → Lighthouse → Navigation (mobile): compara LCP y TTFB.</li>
    </ol>
  </LabLayout>
);

export default LabIndex;
