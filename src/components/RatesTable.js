import React, { memo } from 'react';

const currency = new Intl.NumberFormat('es-CO', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/**
 * Tabla de tasas compartida por las 4 variantes del laboratorio.
 * Que el componente sea idéntico en las 4 es a propósito: lo único que cambia
 * entre páginas es DÓNDE y CUÁNDO se obtienen los datos, no cómo se pintan.
 */
const RatesTable = ({ rates }) => (
  <div className="table-scroll" data-testid="rates-table">
    <table>
      <caption>Tasas de cambio de referencia</caption>
      <thead>
        <tr>
          <th scope="col">Par</th>
          <th scope="col" className="num">Valor (COP)</th>
        </tr>
      </thead>
      <tbody>
        {rates.map(({ pair, value }) => (
          <tr key={pair} data-testid="rate-row">
            <th scope="row">{pair}</th>
            <td className="num">{currency.format(value)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  </div>
);

export default memo(RatesTable);
