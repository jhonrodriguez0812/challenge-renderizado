import React from 'react';

/*
 * Zona horaria y locale FIJOS: si el servidor (UTC) y el navegador (Bogotá)
 * formatean la fecha distinto, React detecta que el HTML del servidor no
 * coincide con el render del cliente → "hydration mismatch". Error clásico de SSR.
 */
const timeFormat = new Intl.DateTimeFormat('es-CO', {
  timeZone: 'America/Bogota',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hour12: false,
});

/**
 * Muestra qué técnica se usó y CUÁNDO se generaron los datos.
 * Recarga cada página y observa cómo cambia (o no) la hora:
 *  - SSG: hora del build, nunca cambia.
 *  - ISR: cambia como máximo cada `revalidate` segundos.
 *  - SSR: cambia en cada recarga.
 *  - CSR: cambia en cada recarga, pero después de un "Cargando…".
 */
const RenderBadge = ({ technique, where, generatedAt }) => (
  <p className="badge" data-testid="render-badge">
    <strong>{technique}</strong> · datos obtenidos en {where}
    {generatedAt && <> a las {timeFormat.format(new Date(generatedAt))}</>}
  </p>
);

export default RenderBadge;
