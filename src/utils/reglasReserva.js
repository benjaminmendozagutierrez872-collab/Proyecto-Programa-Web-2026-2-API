// HU-4 · Reglas de las reservas, sin base de datos (las mismas de reservationService.js
// y utils/reglas.js del frontend). El servicio las usa con los datos que trae el repositorio.
//
// Las horas son de Lima: config/zonaHoraria.js fija TZ = 'America/Lima' antes de todo
// (Vercel corre en UTC), así que fechaHora y hoyISO de utils/fechas.js ya dan hora de Lima.
import { esFechaISO, fechaHora, hoyISO } from './fechas.js'

export const TOPE_HORAS_SEMANALES = 8;
export const HORAS_CANCELACION_SIN_PENALIDAD = 2;
export const UMBRAL_INASISTENCIAS = 3;
export const DIAS_BLOQUEO_POR_INASISTENCIAS = 15;
export const MOTIVO_MIN_CARACTERES = 5;
export const MOTIVO_MAX_CARACTERES = 200;

/** Estados que ocupan el bloque y cuentan para el tope (una cancelada lo libera). */
export const ESTADOS_QUE_OCUPAN = ['confirmada', 'atendida', 'inasistencia'];
/** Valores válidos del filtro "Estado" de Mis reservas. */
export const ESTADOS_FILTRO = ['todos', 'confirmada', 'en_curso', 'atendida', 'inasistencia', 'cancelada'];

const MS_HORA = 60 * 60 * 1000;

export { esFechaISO, fechaHora, hoyISO };

/* ------------------------------ Fechas ------------------------------------ */
// Las fechas sueltas son texto 'YYYY-MM-DD'; estas cuentas se hacen en UTC para que
// no dependan de la zona horaria (sumar días o buscar el lunes es solo calendario).

/** '2026-11-30' + n días → 'YYYY-MM-DD' */
export const sumarDias = (fechaISO, n) => {
  const d = new Date(`${fechaISO}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

/** '2026-11-30' → '30/11/2026' */
export const formatearFecha = (fechaISO) => {
  const [y, m, d] = fechaISO.split('-');
  return `${d}/${m}/${y}`;
};

/** Lunes y sábado de la semana de una fecha: el tope se cuenta de lunes a sábado. */
export const rangoSemana = (fechaISO) => {
  const dia = new Date(`${fechaISO}T00:00:00Z`).getUTCDay(); // 0 domingo … 6 sábado
  const lunes = sumarDias(fechaISO, -((dia + 6) % 7));
  return { desde: lunes, hasta: sumarDias(lunes, 5) };
};

/** ('10:00', '11:00') → 60 */
export const minutosEntre = (inicio, fin) => {
  const [h1, m1] = inicio.split(':').map(Number);
  const [h2, m2] = fin.split(':').map(Number);
  return h2 * 60 + m2 - (h1 * 60 + m1);
};

export const nombreCompleto = (usuario) =>
  [usuario?.nombres, usuario?.apellidos].filter(Boolean).join(' ') || 'Usuario';

/** Dos rangos de horas se cruzan si cada uno empieza antes de que termine el otro. */
export const seCruzan = (a, b) => a.horaInicio < b.horaFin && b.horaInicio < a.horaFin;

/* ------------------------------ Vista ------------------------------------- */

/**
 * Reserva de la base (con espacio, bloqueHorario, invitados e historial) → el mismo JSON
 * que devolvía reservationService.js del frontend. Así las páginas no cambian.
 * Lo que depende de la hora (en curso, histórica, se puede cancelar) se CALCULA aquí.
 */
export function aVista(r, ahora = new Date()) {
  const bloque = r.bloqueHorario ?? null;
  const inicio = fechaHora(r.fecha, bloque?.horaInicio ?? '00:00');
  const fin = fechaHora(r.fecha, bloque?.horaFin ?? '00:00');
  const limiteSinPenalidad = new Date(inicio.getTime() - HORAS_CANCELACION_SIN_PENALIDAD * MS_HORA);

  const estadoVisible = r.estado === 'confirmada' && ahora >= inicio && ahora < fin ? 'en_curso' : r.estado;
  const esHistorica = fin <= ahora || ['atendida', 'inasistencia', 'cancelada'].includes(r.estado);

  return {
    id: r.id,
    codigo: r.codigo,
    usuarioId: r.usuarioId,
    espacioId: r.espacioId,
    bloqueId: r.bloqueId,
    fecha: r.fecha,
    motivo: r.motivo,
    asistentes: r.asistentes,
    invitados: (r.invitados ?? []).map((i) => ({ nombre: i.nombre, correo: i.correo })),
    estado: r.estado,
    creadaEn: r.createdAt,
    llegadaRegistradaEn: r.llegadaRegistradaEn ?? null,
    // Las columnas de cancelación vuelven a ser el objeto que usa el frontend.
    cancelacion: r.canceladaEn
      ? {
          fecha: r.canceladaEn,
          porUsuarioId: r.canceladaPorId ?? null,
          porRol: r.canceladaPorRol ?? 'estudiante',
          motivo: r.motivoCancelacion ?? null,
          tardia: Boolean(r.cancelacionTardia),
        }
      : null,
    historial: [...(r.historial ?? [])]
      .sort((a, b) => new Date(a.fecha) - new Date(b.fecha))
      .map((e) => ({ tipo: e.tipo, fecha: e.fecha, actor: e.actor })),

    // Calculado (no se guarda)
    espacio: r.espacio
      ? {
          id: r.espacio.id,
          nombre: r.espacio.nombre,
          ubicacion: r.espacio.ubicacion,
          capacidad: r.espacio.capacidad,
          tipo: r.espacio.tipo,
        }
      : null,
    horaInicio: bloque?.horaInicio ?? '',
    horaFin: bloque?.horaFin ?? '',
    fechaTexto: formatearFecha(r.fecha),
    estadoVisible,
    esHistorica,
    puedeCancelar: r.estado === 'confirmada' && ahora < inicio,
    cancelacionSinPenalidadHasta: limiteSinPenalidad.toISOString(),
    cancelacionGeneraInasistencia: ahora >= limiteSinPenalidad,
  };
}

/* ------------------------------ Inasistencias y tope ---------------------- */

/**
 * Inasistencias del estudiante (marcadas por el encargado + cancelaciones tardías).
 * Con 3 o más no puede reservar durante 15 días desde la última.
 * @param {Object[]} reservas  reservas DEL estudiante
 */
export function calcularInasistencias(reservas, ahora = new Date()) {
  const fechas = reservas
    .filter((r) => r.estado === 'inasistencia' || (r.estado === 'cancelada' && r.cancelacionTardia))
    .map((r) => r.fecha)
    .sort();

  let bloqueadoHasta = null;
  if (fechas.length >= UMBRAL_INASISTENCIAS) {
    const fin = sumarDias(fechas[fechas.length - 1], DIAS_BLOQUEO_POR_INASISTENCIAS);
    if (fechaHora(fin, '00:00') > ahora) bloqueadoHasta = fin;
  }
  return { cantidad: fechas.length, bloqueadoHasta };
}

/** Horas que ocupa el estudiante en la semana de `fechaISO` (reservas con su bloqueHorario). */
export function horasUsadasEnSemana(reservas, fechaISO) {
  const { desde, hasta } = rangoSemana(fechaISO);
  return reservas
    .filter((r) => ESTADOS_QUE_OCUPAN.includes(r.estado) && r.fecha >= desde && r.fecha <= hasta)
    .reduce((total, r) => {
      const b = r.bloqueHorario;
      return total + (b ? minutosEntre(b.horaInicio, b.horaFin) / 60 : 1);
    }, 0);
}

/* ------------------------------ Formulario -------------------------------- */

const esCorreoUlima = (correo) => /^[^\s@]+@ulima\.edu\.pe$/i.test(correo);

/**
 * Valida motivo, asistentes (aforo) e invitados.
 * @returns {Object} { campo: mensaje } — vacío si todo está bien
 */
export function validarCampos({ motivo, asistentes, invitados = [] }, espacio, usuario) {
  const campos = {};

  const texto = String(motivo ?? '').trim();
  if (!texto) campos.motivo = 'Indica el motivo de la reserva.';
  else if (texto.length < MOTIVO_MIN_CARACTERES)
    campos.motivo = `El motivo debe tener al menos ${MOTIVO_MIN_CARACTERES} caracteres.`;
  else if (texto.length > MOTIVO_MAX_CARACTERES)
    campos.motivo = `El motivo no puede superar los ${MOTIVO_MAX_CARACTERES} caracteres.`;

  const n = Number(asistentes);
  if (!Number.isInteger(n) || n < 1) campos.asistentes = 'Indica un número de asistentes válido.';
  else if (espacio && n > espacio.capacidad)
    campos.asistentes = `El aforo de este espacio es de ${espacio.capacidad} personas.`;

  if (!Array.isArray(invitados)) {
    campos.invitados = 'La lista de invitados no es válida.';
    return campos;
  }
  const vistos = new Set();
  for (const invitado of invitados) {
    const correo = String(invitado?.correo ?? '').trim().toLowerCase();
    if (!esCorreoUlima(correo)) {
      campos.invitados = `"${invitado?.correo ?? ''}" no es un correo @ulima.edu.pe válido.`;
      break;
    }
    if (usuario && correo === String(usuario.correo).toLowerCase()) {
      campos.invitados = 'No necesitas invitarte a ti mismo.';
      break;
    }
    if (vistos.has(correo)) {
      campos.invitados = `${correo} está repetido.`;
      break;
    }
    vistos.add(correo);
  }
  if (!campos.invitados && !campos.asistentes && invitados.length > n - 1) {
    campos.invitados = `Con ${n} asistente(s) puedes agregar hasta ${n - 1} invitado(s).`;
  }
  return campos;
}

/** Siguiente código del año: el mayor 'RSV-2026-NNNN' + 1. */
export function siguienteCodigo(codigos, anio) {
  const prefijo = `RSV-${anio}-`;
  const max = codigos
    .filter((c) => c?.startsWith(prefijo))
    .map((c) => Number(c.slice(prefijo.length)) || 0)
    .reduce((a, b) => Math.max(a, b), 0);
  return `${prefijo}${String(max + 1).padStart(4, '0')}`;
}