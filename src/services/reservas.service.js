// HU-4 · Reservas del estudiante: prevalidar, crear, Mis reservas, uso semanal,
// detalle por código y cancelación. Mismas reglas que reservationService.js del
// frontend, ahora del lado del servidor. Las reglas puras están en utils/reglasReserva.js.
import repository from '../repositories/reservas.repository.js'
import { crearError } from '../utils/errores.js'
import {
  TOPE_HORAS_SEMANALES, ESTADOS_FILTRO,
  aVista, calcularInasistencias, horasUsadasEnSemana, validarCampos, siguienteCodigo,
  esFechaISO, fechaHora, hoyISO, formatearFecha, rangoSemana, minutosEntre,
  nombreCompleto, seCruzan
} from '../utils/reglasReserva.js'

/* ------------------------------ Ayudas ------------------------------------ */

/** Los ids llegan como texto desde la URL o el body: '3' → 3. */
const aId = (valor) => {
  const n = Number(valor);
  return Number.isInteger(n) && n > 0 ? n : null;
};

const exigirId = (valor, campo) => {
  const id = aId(valor);
  if (!id) throw crearError(400, 'Faltan datos de la reserva.', { code: 'VALIDACION', campos: { [campo]: 'Id inválido.' } });
  return id;
};

const leer = (resultado, mensaje) => {
  if (resultado === null) throw crearError(500, mensaje);
  return resultado;
};

/* ------------------------------ Portero de reglas ------------------------- */

/**
 * Revisa si ESE bloque se puede reservar (no mira el formulario). Devuelve el primer
 * impedimento como error con status, o null. También devuelve lo que leyó para no
 * volver a consultar la base.
 */
async function validarReglas({ usuarioId, espacioId, bloqueId, fecha }, ahora) {
  const usuario = usuarioId ? await repository.findUsuario(usuarioId) : null;
  if (!usuario || usuario.rol !== 'estudiante') {
    return { error: crearError(403, 'Solo los estudiantes pueden reservar espacios.', { code: 'SIN_PERMISO' }) };
  }

  const espacio = espacioId ? await repository.findEspacio(espacioId) : null;
  const bloque = bloqueId ? await repository.findBloque(bloqueId) : null;
  if (!espacio || !bloque || !esFechaISO(fecha)) {
    return { usuario, espacio, bloque, error: crearError(400, 'El bloque seleccionado no existe.', { code: 'VALIDACION' }) };
  }
  const contexto = { usuario, espacio, bloque };

  if (espacio.estado !== 'disponible') {
    return { ...contexto, error: crearError(409, 'Este espacio no está disponible para reservas en este momento.', { code: 'ESPACIO_NO_DISPONIBLE' }) };
  }

  if (fechaHora(fecha, bloque.horaInicio) <= ahora) {
    return { ...contexto, error: crearError(400, 'Este bloque ya empezó o ya pasó. Elige uno posterior.', { code: 'BLOQUE_PASADO' }) };
  }

  const delUsuario = leer(await repository.findDelUsuario(usuarioId), 'No se pudieron leer tus reservas.');
  contexto.delUsuario = delUsuario;

  const { cantidad, bloqueadoHasta } = calcularInasistencias(delUsuario, ahora);
  if (bloqueadoHasta) {
    return {
      ...contexto,
      error: crearError(403,
        `Tus reservas están bloqueadas hasta el ${formatearFecha(bloqueadoHasta)} por acumular ${cantidad} inasistencias.`,
        { code: 'USUARIO_BLOQUEADO', detalle: { inasistencias: cantidad, bloqueadoHasta } })
    };
  }

  // Bloqueo de la HU-5: sin bloques = todo el día; con bloques = solo esos.
  const bloqueos = leer(await repository.findBloqueosDelDia({ espacioId, fecha }), 'No se pudieron leer los bloqueos.');
  const bloqueado = bloqueos.some((b) => !b.bloques?.length || b.bloques.some((f) => f.bloqueId === bloqueId));
  const ocupante = await repository.findOcupante({ espacioId, fecha, bloqueId });
  if (bloqueado || ocupante) {
    return { ...contexto, error: crearError(409, 'Este bloque ya no está libre. Elige otro bloque.', { code: 'BLOQUE_OCUPADO' }) };
  }

  // Solapamiento con otra reserva propia (en cualquier espacio).
  const propia = delUsuario.find((r) =>
    r.fecha === fecha && r.estado === 'confirmada' && r.bloqueHorario && seCruzan(r.bloqueHorario, bloque));
  if (propia) {
    const otra = aVista(propia, ahora);
    return {
      ...contexto,
      error: crearError(409,
        `Ya tienes una reserva el ${otra.fechaTexto} de ${otra.horaInicio} a ${otra.horaFin} en ${otra.espacio?.nombre ?? 'otro espacio'} (${otra.codigo}).`,
        { code: 'SOLAPAMIENTO', detalle: { reserva: otra } })
    };
  }

  // Tope semanal (de la semana del bloque elegido).
  const usadas = horasUsadasEnSemana(delUsuario, fecha);
  const horasBloque = minutosEntre(bloque.horaInicio, bloque.horaFin) / 60;
  if (usadas + horasBloque > TOPE_HORAS_SEMANALES) {
    const { desde, hasta } = rangoSemana(fecha);
    return {
      ...contexto,
      error: crearError(409,
        `Ya tienes ${usadas} de ${TOPE_HORAS_SEMANALES} horas reservadas del ${formatearFecha(desde).slice(0, 5)} al ${formatearFecha(hasta).slice(0, 5)}. Cancela una reserva o elige la próxima semana.`,
        { code: 'TOPE_EXCEDIDO', detalle: { usadas, tope: TOPE_HORAS_SEMANALES, restantes: Math.max(TOPE_HORAS_SEMANALES - usadas, 0) } })
    };
  }

  return { ...contexto, error: null };
}

/* ------------------------------ Casos de uso ------------------------------ */

/**
 * GET /reservas/uso-semanal?usuarioId=1&fecha=2026-11-30
 * @returns {{ usadas, tope, restantes, desde, hasta, inasistencias, bloqueadoHasta }}
 */
const obtenerUsoSemanal = async ({ usuarioId: usuarioIdTexto, fecha } = {}) => {
  const usuarioId = exigirId(usuarioIdTexto, 'usuarioId');
  const dia = esFechaISO(fecha) ? fecha : hoyISO();
  const delUsuario = leer(await repository.findDelUsuario(usuarioId), 'No se pudieron leer tus reservas.');

  const usadas = horasUsadasEnSemana(delUsuario, dia);
  const { desde, hasta } = rangoSemana(dia);
  const { cantidad, bloqueadoHasta } = calcularInasistencias(delUsuario);
  return {
    usadas,
    tope: TOPE_HORAS_SEMANALES,
    restantes: Math.max(TOPE_HORAS_SEMANALES - usadas, 0),
    desde,
    hasta,
    inasistencias: cantidad,
    bloqueadoHasta
  };
};

/**
 * GET /reservas/validacion?usuarioId&espacioId&bloqueId&fecha
 * Para el modal "Reservar bloque": NO lanza el impedimento, lo devuelve en `error`.
 */
const prevalidar = async (query) => {
  const datos = {
    usuarioId: aId(query.usuarioId),
    espacioId: aId(query.espacioId),
    bloqueId: aId(query.bloqueId),
    fecha: query.fecha
  };
  const { error, espacio, bloque } = await validarReglas(datos, new Date());

  return {
    ok: !error,
    error: error && { code: error.code, message: error.message, detalle: error.detalle ?? null },
    espacio: espacio
      ? { id: espacio.id, nombre: espacio.nombre, ubicacion: espacio.ubicacion, capacidad: espacio.capacidad, tipo: espacio.tipo }
      : null,
    bloque: bloque ?? null,
    fecha: datos.fecha ?? null,
    fechaTexto: esFechaISO(datos.fecha) ? formatearFecha(datos.fecha) : '',
    uso: datos.usuarioId ? await obtenerUsoSemanal({ usuarioId: datos.usuarioId, fecha: datos.fecha }) : null
  };
};

/**
 * POST /reservas
 * body: { usuarioId, espacioId, bloqueId, fecha, motivo, asistentes, invitados: [{ nombre?, correo }] }
 */
const crear = async (body) => {
  const ahora = new Date();
  const datos = {
    usuarioId: aId(body.usuarioId),
    espacioId: aId(body.espacioId),
    bloqueId: aId(body.bloqueId),
    fecha: body.fecha
  };

  // 1. Reglas del bloque (se vuelven a revisar: pudo cambiar algo desde que se abrió el modal)
  const { error, usuario, espacio, bloque } = await validarReglas(datos, ahora);
  if (error) throw error;

  // 2. Formulario
  const invitados = (Array.isArray(body.invitados) ? body.invitados : []).map((i) => {
    const correo = String(i?.correo ?? '').trim().toLowerCase();
    return { nombre: String(i?.nombre ?? '').trim() || correo.split('@')[0], correo };
  });
  const campos = validarCampos({ motivo: body.motivo, asistentes: body.asistentes, invitados: body.invitados ?? [] }, espacio, usuario);
  if (Object.keys(campos).length) {
    const esAforo = campos.asistentes?.startsWith('El aforo');
    throw crearError(400, esAforo ? campos.asistentes : 'Revisa los campos marcados.', {
      code: esAforo ? 'AFORO_EXCEDIDO' : 'VALIDACION',
      campos
    });
  }

  // 3. Código e historial
  const anio = datos.fecha.slice(0, 4);
  const codigos = leer(await repository.findCodigos(`RSV-${anio}-`), 'No se pudo generar el código.');
  const historial = [{ tipo: 'creada', fecha: ahora, actor: nombreCompleto(usuario) }];
  if (invitados.length) historial.push({ tipo: 'invitados_notificados', fecha: ahora, actor: 'Sistema' });
  historial.push({ tipo: 'confirmada', fecha: ahora, actor: 'Sistema' });

  // 4. Guardar todo en una transacción
  const id = await repository.crearConDetalle({
    reserva: {
      codigo: siguienteCodigo(codigos, anio),
      usuarioId: datos.usuarioId,
      espacioId: datos.espacioId,
      bloqueId: bloque.id,
      fecha: datos.fecha,
      motivo: String(body.motivo).trim(),
      asistentes: Number(body.asistentes),
      estado: 'confirmada'
    },
    invitados,
    historial
  });
  if (!id) throw crearError(500, 'No se pudo guardar la reserva. Inténtalo otra vez.');

  return aVista(await repository.findConDetalle(id), ahora);
};

/**
 * GET /reservas?usuarioId=1&estado&desde&hasta&texto   ("Mis reservas")
 * @returns {{ proximas, historicas, total, totalUsuario }}
 */
const delUsuario = async ({ usuarioId: usuarioIdTexto, estado = 'todos', desde = '', hasta = '', texto = '' } = {}) => {
  const usuarioId = exigirId(usuarioIdTexto, 'usuarioId');
  if (!ESTADOS_FILTRO.includes(estado)) {
    throw crearError(400, 'Estado inválido.', { code: 'VALIDACION', campos: { estado: 'Estado inválido.' } });
  }
  const ahora = new Date();
  const busqueda = String(texto).trim().toLowerCase();

  const todas = leer(await repository.findDelUsuario(usuarioId), 'No se pudieron leer tus reservas.');
  const lista = todas
    .map((r) => aVista(r, ahora))
    .filter((r) => estado === 'todos' || r.estadoVisible === estado)
    .filter((r) => !desde || r.fecha >= desde)
    .filter((r) => !hasta || r.fecha <= hasta)
    .filter((r) =>
      !busqueda ||
      r.codigo.toLowerCase().includes(busqueda) ||
      (r.espacio?.nombre ?? '').toLowerCase().includes(busqueda));

  const clave = (r) => `${r.fecha} ${r.horaInicio}`;
  return {
    proximas: lista.filter((r) => !r.esHistorica).sort((a, b) => clave(a).localeCompare(clave(b))),
    historicas: lista.filter((r) => r.esHistorica).sort((a, b) => clave(b).localeCompare(clave(a))),
    total: lista.length,
    totalUsuario: todas.length
  };
};

/**
 * GET /reservas/:id?usuarioId=1 → solo el dueño la ve.
 * :id puede ser el id (34) o el código ('RSV-2026-0473'), que es el que usan las URLs del frontend.
 */
const obtener = async (idOCodigo, { usuarioId } = {}) => {
  const texto = String(idOCodigo);
  const reserva = /^RSV-/i.test(texto)
    ? await repository.findPorCodigo(texto.toUpperCase())
    : aId(texto) ? await repository.findConDetalle(aId(texto)) : null;
  if (!reserva) throw crearError(404, 'No encontramos esa reserva.', { code: 'NO_ENCONTRADA' });
  if (usuarioId && reserva.usuarioId !== aId(usuarioId)) {
    throw crearError(403, 'No tienes permiso para ver esta reserva.', { code: 'SIN_PERMISO' });
  }
  return aVista(reserva);
};

/**
 * PATCH /reservas/:id   body: { estado: 'cancelada', usuarioId, motivo? }
 * El estudiante solo puede cambiar el estado a 'cancelada' (llegada e inasistencia
 * las marca el encargado en /operacion, HU-5). Se puede hasta el inicio del bloque;
 * con menos de 2 h queda como tardía (suma una inasistencia).
 */
const cancelar = async (idTexto, { estado, usuarioId, motivo = '' } = {}) => {
  const id = exigirId(idTexto, 'id');
  if (estado !== 'cancelada') {
    throw crearError(400, "El estudiante solo puede cambiar la reserva a estado 'cancelada'.", {
      code: 'VALIDACION', campos: { estado: "Usa estado: 'cancelada'." }
    });
  }
  const ahora = new Date();

  const reserva = await repository.findConDetalle(id);
  if (!reserva) throw crearError(404, 'No encontramos esa reserva.', { code: 'NO_ENCONTRADA' });
  if (reserva.usuarioId !== aId(usuarioId)) {
    throw crearError(403, 'Solo puedes cancelar tus propias reservas.', { code: 'SIN_PERMISO' });
  }

  const actual = aVista(reserva, ahora);
  if (!actual.puedeCancelar) {
    throw crearError(409,
      reserva.estado === 'confirmada' ? 'El bloque ya empezó; ya no se puede cancelar.' : 'Esta reserva ya no se puede cancelar.',
      { code: 'NO_CANCELABLE' });
  }

  const usuario = await repository.findUsuario(reserva.usuarioId);
  const filas = await repository.cancelar({
    reservaId: id,
    cambios: {
      estado: 'cancelada',
      canceladaEn: ahora,
      canceladaPorId: reserva.usuarioId,
      canceladaPorRol: 'estudiante',
      motivoCancelacion: String(motivo ?? '').trim() || null,
      cancelacionTardia: actual.cancelacionGeneraInasistencia
    },
    evento: { tipo: 'cancelada', fecha: ahora, actor: nombreCompleto(usuario) }
  });
  if (filas === null) throw crearError(500, 'No se pudo cancelar la reserva.');
  if (filas === 0) throw crearError(409, 'Esta reserva ya no se puede cancelar.', { code: 'NO_CANCELABLE' });

  return aVista(await repository.findConDetalle(id), ahora);
};

const service = { prevalidar, crear, delUsuario, obtenerUsoSemanal, obtener, cancelar };

export default service;