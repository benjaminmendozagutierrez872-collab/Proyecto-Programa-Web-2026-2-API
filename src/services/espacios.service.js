// HU-2 · Reglas del catálogo de espacios (las mismas de frontend/src/services/spaceCatalogService.js,
// ahora del lado del servidor). El controlador solo recibe y responde; aquí se valida y se decide.
import repository from '../repositories/espacios.repository.js'
import RepositoryBase from '../repositories/RepositoryBase.js'
import { Sede } from '../models/relaciones.js'
import { crearError } from '../utils/errores.js'
import { exigirEncargado as exigirEncargadoBase } from '../utils/permisos.js'
import { hoyISO, esFechaISO, fechaHora } from '../utils/fechas.js'

const sedes = new RepositoryBase(Sede);

/* ------------------------------ Reglas ------------------------------------ */

const TIPOS = ['laboratorio', 'sala', 'sala_reuniones', 'cabina', 'auditorio'];
const ESTADOS = ['disponible', 'mantenimiento', 'baja'];
const DIAS = ['lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado', 'domingo'];
const MOTIVO_MIN = 5;
const MAX_FOTOS = 5;
const HORA = /^([01]\d|2[0-3]):[0-5]\d$/;

/** Errores por campo (vacío si todo está bien), como validarEspacio del frontend. */
function validarDatos(d) {
  const errores = {};
  if (!String(d.codigo ?? '').trim()) errores.codigo = 'Ingresa el código del espacio.';
  if (!String(d.nombre ?? '').trim()) errores.nombre = 'Ingresa el nombre del espacio.';
  if (!TIPOS.includes(d.tipo)) errores.tipo = 'Elige el tipo de espacio.';
  if (!Number.isInteger(Number(d.capacidad)) || Number(d.capacidad) <= 0) {
    errores.capacidad = 'El aforo debe ser un número mayor que cero.';
  }
  if (!d.sedeId) errores.sedeId = 'Selecciona la sede.';
  if (d.piso !== undefined && d.piso !== null && d.piso !== '' && !Number.isInteger(Number(d.piso))) {
    errores.piso = 'El piso debe ser un número.';
  }
  if (d.fotos !== undefined) {
    if (!Array.isArray(d.fotos) || d.fotos.length > MAX_FOTOS) {
      errores.fotos = `Puedes subir hasta ${MAX_FOTOS} fotografías.`;
    } else if (d.fotos.some((f) => typeof f?.url !== 'string' || !/^(data:image\/|https?:\/\/)/.test(f.url))) {
      errores.fotos = 'Una de las fotografías no es válida.';
    }
  }
  return errores;
}

const lanzarSiHayErrores = (campos) => {
  if (Object.keys(campos).length > 0) {
    throw crearError(400, 'Revisa los campos marcados.', { code: 'VALIDACION', campos });
  }
};

/* ------------------------------ Vistas ------------------------------------ */
/* Arman el JSON que recibe el frontend (sin los objetos de Sequelize). */

/** Las 7 filas de horarios_atencion → { dias: [{ id, enabled, open, close }], duracion } */
function aVistaHorario(espacio) {
  const filas = espacio.horario ?? [];
  if (filas.length === 0) return null;   // todavía no se configuró: el front usa su horario por defecto
  return {
    dias: DIAS.map((dia) => {
      const fila = filas.find((f) => f.dia === dia);
      return {
        id: dia,
        enabled: fila?.habilitado ?? false,
        open: fila?.apertura ?? '',
        close: fila?.cierre ?? ''
      };
    }),
    duracion: espacio.duracionBloque
  };
}

function aVistaEspacio(espacio, reservasVigentes = 0) {
  return {
    id: espacio.id,
    codigo: espacio.codigo,
    nombre: espacio.nombre,
    tipo: espacio.tipo,
    capacidad: espacio.capacidad,
    sedeId: espacio.sedeId,
    sede: espacio.sede ? { id: espacio.sede.id, codigo: espacio.sede.codigo, nombre: espacio.sede.nombre } : null,
    pabellon: espacio.pabellon,
    piso: espacio.piso,
    ubicacion: espacio.ubicacion,
    descripcion: espacio.descripcion,
    foto: espacio.foto,
    fotos: (espacio.fotos ?? []).map((f) => ({ id: f.id, nombre: f.nombre, url: f.url })),
    estado: espacio.estado,
    motivoEstado: espacio.motivoEstado,
    fechaRestablecimiento: espacio.fechaRestablecimiento,
    duracionBloque: espacio.duracionBloque,
    equipamiento: (espacio.equipamiento ?? []).map((e) => ({ id: e.id, nombre: e.nombre, cantidad: e.cantidad })),
    horarioAtencion: aVistaHorario(espacio),
    reservasVigentes
  };
}

/* ------------------------------ Ayudas ------------------------------------ */

const exigirEncargado = (encargadoId) =>
  exigirEncargadoBase(encargadoId, 'Solo un encargado puede gestionar el catálogo de espacios.');

/** Reservas confirmadas cuyo bloque todavía no terminó (las "vigentes"). */
const sonVigentes = (reservas, ahora) =>
  reservas.filter((r) => r.bloqueHorario && fechaHora(r.fecha, r.bloqueHorario.horaFin) > ahora);

/** Mapa espacioId → cantidad de reservas vigentes. */
async function contarVigentes(espacioIds, ahora = new Date()) {
  if (espacioIds.length === 0) return new Map();
  const reservas = await repository.findReservasConfirmadas(espacioIds);
  if (!reservas) throw crearError(500, 'No se pudieron leer las reservas.');
  const conteo = new Map();
  for (const r of sonVigentes(reservas, ahora)) {
    conteo.set(r.espacioId, (conteo.get(r.espacioId) ?? 0) + 1);
  }
  return conteo;
}

async function buscarEspacio(id) {
  const espacio = await repository.findOne(id);
  if (!espacio) throw crearError(404, 'El espacio no existe.', { code: 'NO_ENCONTRADO' });
  return espacio;
}

/** El encargado solo gestiona espacios de su sede. */
function exigirMismaSede(encargado, sedeId) {
  if (encargado.sedeAsignadaId && sedeId !== encargado.sedeAsignadaId) {
    throw crearError(403, 'Ese espacio no pertenece a tu sede.', { code: 'SIN_PERMISO' });
  }
}

async function verificarCodigoLibre(codigo, idActual = null) {
  const existente = await repository.findByCodigo(codigo);
  if (existente && existente.id !== idActual) {
    throw crearError(409, 'Ya existe un espacio con ese código.', {
      code: 'CODIGO_DUPLICADO',
      campos: { codigo: 'Ya existe un espacio con ese código.' }
    });
  }
}

/** Datos propios de la tabla espacios, tomados del body (el resto se ignora). */
const datosDeEspacio = (b) => ({
  codigo: String(b.codigo).trim().toUpperCase(),
  nombre: String(b.nombre).trim(),
  tipo: b.tipo,
  capacidad: Number(b.capacidad),
  sedeId: Number(b.sedeId),
  pabellon: b.pabellon ? String(b.pabellon).trim() : null,
  piso: b.piso === undefined || b.piso === null || b.piso === '' ? null : Number(b.piso),
  ubicacion: b.ubicacion ? String(b.ubicacion).trim() : null,
  descripcion: b.descripcion ? String(b.descripcion).trim() : null
});

/** Lista de fotos del body (undefined si no la mandó: entonces no se tocan). */
const fotosDeBody = (b) => (Array.isArray(b.fotos)
  ? b.fotos.map((f) => ({ nombre: f.nombre ? String(f.nombre) : null, url: f.url }))
  : undefined);

async function guardarFotos(espacioId, fotos) {
  if (fotos === undefined) return;
  const ok = await repository.reemplazarFotos(espacioId, fotos);
  if (!ok) throw crearError(500, 'No se pudieron guardar las fotografías.');
}

/* ------------------------------ Casos de uso ------------------------------ */

/** GET /espacios?sedeId=1&tipo=sala&estado=disponible&texto=H-3 */
const listar = async ({ sedeId, tipo, estado, texto }) => {
  const espacios = await repository.findAll({
    sedeId: sedeId ? Number(sedeId) : null, tipo, estado
  });
  if (!espacios) throw crearError(500, 'No se pudieron leer los espacios.');
  const buscado = String(texto ?? '').trim().toLowerCase();
  const filtrados = buscado
    ? espacios.filter((e) => `${e.codigo} ${e.nombre}`.toLowerCase().includes(buscado))
    : espacios;
  const vigentes = await contarVigentes(filtrados.map((e) => e.id));
  return filtrados.map((e) => aVistaEspacio(e, vigentes.get(e.id) ?? 0));
};

/** GET /espacios/:id (ficha pública y pantallas de edición) */
const obtener = async (id) => {
  const espacio = await buscarEspacio(id);
  const vigentes = await contarVigentes([espacio.id]);
  return aVistaEspacio(espacio, vigentes.get(espacio.id) ?? 0);
};

/** POST /espacios · body: { encargadoId, codigo, nombre, tipo, capacidad, sedeId, pabellon, piso, descripcion, foto } */
const crear = async (body) => {
  const encargado = await exigirEncargado(body.encargadoId);
  lanzarSiHayErrores(validarDatos(body));
  const sede = await sedes.findOne(body.sedeId);
  if (!sede) throw crearError(404, 'La sede no existe.', { code: 'NO_ENCONTRADO' });
  exigirMismaSede(encargado, sede.id);

  const datos = datosDeEspacio(body);
  await verificarCodigoLibre(datos.codigo);

  const creado = await repository.create({ ...datos, estado: 'disponible' });
  if (!creado) throw crearError(500, 'No se pudo registrar el espacio.');
  await guardarFotos(creado.id, fotosDeBody(body));
  return aVistaEspacio(await buscarEspacio(creado.id), 0);
};

/** PUT /espacios/:id · mismos campos que el POST. El estado se cambia aparte. */
const actualizar = async (id, body) => {
  const encargado = await exigirEncargado(body.encargadoId);
  const espacio = await buscarEspacio(id);
  exigirMismaSede(encargado, espacio.sedeId);
  lanzarSiHayErrores(validarDatos(body));

  const datos = datosDeEspacio(body);
  exigirMismaSede(encargado, datos.sedeId);
  await verificarCodigoLibre(datos.codigo, espacio.id);

  const respuesta = await repository.update(datos, espacio.id);
  if (respuesta === null) throw crearError(500, 'No se pudieron guardar los cambios.');
  await guardarFotos(espacio.id, fotosDeBody(body));
  return obtener(espacio.id);
};

/** PUT /espacios/:id/equipamiento · body: { encargadoId, equipamiento: [{ nombre, cantidad }] } */
const guardarEquipamiento = async (id, body) => {
  const encargado = await exigirEncargado(body.encargadoId);
  const espacio = await buscarEspacio(id);
  exigirMismaSede(encargado, espacio.sedeId);

  const items = Array.isArray(body.equipamiento) ? body.equipamiento : null;
  if (!items) {
    throw crearError(400, 'Revisa los campos marcados.', {
      code: 'VALIDACION', campos: { equipamiento: 'Envía la lista de equipamiento.' }
    });
  }
  const limpios = items.map((i) => ({
    nombre: String(i?.nombre ?? '').trim(),
    cantidad: Number(i?.cantidad ?? 1)
  }));
  if (limpios.some((i) => !i.nombre || !Number.isInteger(i.cantidad) || i.cantidad < 1)) {
    throw crearError(400, 'Revisa los campos marcados.', {
      code: 'VALIDACION', campos: { equipamiento: 'Cada ítem necesita nombre y una cantidad de 1 o más.' }
    });
  }

  const actualizado = await repository.reemplazarEquipamiento(espacio.id, limpios);
  if (!actualizado) throw crearError(500, 'No se pudo guardar el equipamiento.');
  return obtener(espacio.id);
};

/** PUT /espacios/:id/horario · body: { encargadoId, dias: [{ id, enabled, open, close }], duracion } */
const guardarHorario = async (id, body) => {
  const encargado = await exigirEncargado(body.encargadoId);
  const espacio = await buscarEspacio(id);
  exigirMismaSede(encargado, espacio.sedeId);

  const duracion = Number(body.duracion ?? 60);
  const dias = Array.isArray(body.dias) ? body.dias : [];
  const errores = {};
  if (!Number.isInteger(duracion) || duracion < 15) errores.duracion = 'La duración del bloque no es válida.';
  if (dias.length !== DIAS.length || DIAS.some((d) => !dias.some((x) => x.id === d))) {
    errores.dias = 'Envía los siete días de la semana.';
  } else {
    for (const d of dias.filter((x) => x.enabled)) {
      if (!HORA.test(d.open ?? '') || !HORA.test(d.close ?? '') || d.open >= d.close) {
        errores[d.id] = 'La hora de cierre debe ser posterior a la de apertura.';
      }
    }
    if (!dias.some((x) => x.enabled)) errores.dias = 'Habilita al menos un día de atención.';
  }
  lanzarSiHayErrores(errores);

  const filas = DIAS.map((dia) => {
    const d = dias.find((x) => x.id === dia);
    return d.enabled
      ? { dia, apertura: d.open, cierre: d.close, habilitado: true }
      : { dia, apertura: null, cierre: null, habilitado: false };
  });
  const actualizado = await repository.reemplazarHorario(espacio.id, filas, duracion);
  if (!actualizado) throw crearError(500, 'No se pudo guardar el horario.');
  return obtener(espacio.id);
};

/**
 * PUT /espacios/:id/estado
 * body: { encargadoId, estado, motivo, fechaRestablecimiento }
 * mantenimiento / baja cancelan las reservas futuras confirmadas, sin penalidad.
 */
const cambiarEstado = async (id, body) => {
  const ahora = new Date();
  const encargado = await exigirEncargado(body.encargadoId);
  const espacio = await buscarEspacio(id);
  exigirMismaSede(encargado, espacio.sedeId);

  const { estado } = body;
  const motivo = String(body.motivo ?? '').trim();
  const fechaRestablecimiento = body.fechaRestablecimiento;
  const errores = {};
  if (!ESTADOS.includes(estado)) errores.estado = 'El estado seleccionado no es válido.';
  if (estado && estado !== 'disponible' && motivo.length < MOTIVO_MIN) {
    errores.motivo = `Describe el motivo con al menos ${MOTIVO_MIN} caracteres.`;
  }
  if (estado === 'mantenimiento' && (!esFechaISO(fechaRestablecimiento) || fechaRestablecimiento <= hoyISO(ahora))) {
    errores.fechaRestablecimiento = 'Indica una fecha de restablecimiento posterior a hoy.';
  }
  lanzarSiHayErrores(errores);

  // Reservas que se cancelan: confirmadas, con bloque aún no terminado. En mantenimiento,
  // solo las anteriores a la fecha de restablecimiento (ese día ya podría operar).
  let reservaIds = [];
  if (estado !== 'disponible') {
    const reservas = await repository.findReservasConfirmadas([espacio.id]);
    if (!reservas) throw crearError(500, 'No se pudieron leer las reservas.');
    reservaIds = sonVigentes(reservas, ahora)
      .filter((r) => estado === 'baja' || r.fecha < fechaRestablecimiento)
      .map((r) => r.id);
  }

  const motivoVisible = estado === 'mantenimiento'
    ? `Mantenimiento: ${motivo}. Restablecimiento estimado: ${fechaRestablecimiento}.`
    : `Espacio dado de baja: ${motivo}.`;

  const actualizado = await repository.cambiarEstado({
    espacioId: espacio.id,
    cambios: {
      estado,
      motivoEstado: estado === 'disponible' ? null : motivo,
      fechaRestablecimiento: estado === 'mantenimiento' ? fechaRestablecimiento : null
    },
    reservaIds,
    encargadoId: encargado.id,
    actor: `${encargado.nombres} ${encargado.apellidos}`,
    motivoVisible,
    motivoCodigo: estado === 'mantenimiento' ? 'mantenimiento_espacio' : 'baja_espacio',
    detalle: motivo,
    ahora
  });
  if (!actualizado) throw crearError(500, 'No se pudo cambiar el estado del espacio.');

  return { ...(await obtener(espacio.id)), reservasCanceladas: reservaIds.length };
};

/**
 * DELETE /espacios/:id · body: { encargadoId, motivo }
 * "Eliminar" es una BAJA LÓGICA: el espacio pasa a estado "baja" y se cancelan sus reservas
 * futuras, pero la fila se conserva para no perder el historial de reservas pasadas.
 */
const eliminar = async (id, { encargadoId, motivo }) => {
  const resultado = await cambiarEstado(id, { encargadoId, estado: 'baja', motivo });
  return { eliminado: resultado.id, baja: true, reservasCanceladas: resultado.reservasCanceladas };
};

const service = { listar, obtener, crear, actualizar, guardarEquipamiento, guardarHorario, cambiarEstado, eliminar };

export default service;
