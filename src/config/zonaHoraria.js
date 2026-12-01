// Zona horaria de la API: Lima (UTC-5).
// Los servidores de Vercel usan UTC. Sin esto, en la nube "hoy" cambiaría a las 7 p. m.
// y la tolerancia de llegada (HU-5) o la disponibilidad (HU-3) se correrían 5 horas.
// Se importa PRIMERO en app.js y en la semilla, antes de calcular cualquier fecha.
process.env.TZ = 'America/Lima';
