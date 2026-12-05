import { randomUUID } from 'node:crypto';
import repository from '../repositories/incidencias.repository.js';
import { crearError } from '../utils/errores.js';
import { exigirEncargado } from '../utils/permisos.js';

// Valores actuales del formulario HU-6. Se conservan los anteriores para no
// invalidar incidencias existentes ni clientes que todavía los envíen.
const TIPOS = [
  'equipo_fallas',
  'limpieza',
  'mobiliario_danado',
  'falta_equipamiento',
  'otro',
  'equipamiento',
  'infraestructura',
  'seguridad'
];
const ESTADOS = ['recibida', 'en_atencion', 'resuelta', 'desestimada'];

function idValido(valor) {
  const id = Number(valor);
  return Number.isInteger(id) && id > 0 ? id : null;
}

async function buscarEstudiante(usuarioId) {
  const id = idValido(usuarioId);
  if (!id) {
    throw crearError(400, 'El identificador del estudiante no es válido.', {
      code: 'VALIDACION'
    });
  }

  const usuario = await repository.buscarUsuarioPorId(id);
  if (!usuario) {
    throw crearError(404, 'No se encontró el estudiante.', {
      code: 'NO_ENCONTRADO'
    });
  }
  if (usuario.rol !== 'estudiante') {
    throw crearError(403, 'Solo un estudiante puede realizar esta acción.', {
      code: 'SIN_PERMISO'
    });
  }

  return usuario;
}

async function listarPorUsuario(usuarioId) {
  const estudiante = await buscarEstudiante(usuarioId);
  return repository.listarPorUsuario(estudiante.id);
}

async function listar(filtros = {}) {
  await exigirEncargado(filtros.encargadoId);
  return repository.listar(filtros);
}

async function crear(datos = {}) {
  const campos = {};
  const descripcion = String(datos.descripcion ?? '').trim();
  const espacioId = idValido(datos.espacioId);
  const detectadaEn = new Date(datos.detectadaEn);

  const estudiante = await buscarEstudiante(datos.usuarioId);

  if (!espacioId) {
    campos.espacioId = 'Selecciona un espacio válido.';
  } else if (!(await repository.buscarEspacioPorId(espacioId))) {
    campos.espacioId = 'No se encontró el espacio seleccionado.';
  }

  if (!TIPOS.includes(datos.tipo)) {
    campos.tipo = 'Selecciona un tipo de incidencia válido.';
  }

  if (descripcion.length < 10) {
    campos.descripcion = 'Describe la incidencia con al menos 10 caracteres.';
  } else if (descripcion.length > 500) {
    campos.descripcion = 'La descripción no puede superar los 500 caracteres.';
  }

  if (!datos.detectadaEn || Number.isNaN(detectadaEn.getTime())) {
    campos.detectadaEn = 'Indica una fecha válida.';
  }

  if (Object.keys(campos).length > 0) {
    throw crearError(400, 'Revisa los campos indicados.', {
      code: 'VALIDACION',
      campos
    });
  }

  const incidencia = await repository.crear({
    codigo: `INC-${randomUUID()}`,
    usuarioId: estudiante.id,
    espacioId,
    tipo: datos.tipo,
    descripcion,
    equipamientoAfectado: String(datos.equipamientoAfectado ?? '').trim() || null,
    detectadaEn,
    estado: 'recibida',
    solucion: ''
  });

  await repository.crearComentario({
    incidenciaId: incidencia.id,
    autorId: estudiante.id,
    tipo: 'reporte',
    texto: descripcion,
    fecha: new Date()
  });

  return repository.buscarPorId(incidencia.id);
}

async function agregarComentario(incidenciaId, datos = {}) {
  const id = idValido(incidenciaId);
  const autorId = idValido(datos.autorId);
  const texto = String(datos.texto ?? '').trim();

  if (!id || !autorId || !texto) {
    throw crearError(400, 'Indica una incidencia, un autor y un comentario.', {
      code: 'VALIDACION'
    });
  }

  const incidencia = await repository.buscarPorId(id);
  if (!incidencia) {
    throw crearError(404, 'No se encontró la incidencia.', {
      code: 'NO_ENCONTRADO'
    });
  }

  const autor = await repository.buscarUsuarioPorId(autorId);
  if (!autor) {
    throw crearError(404, 'No se encontró al autor del comentario.', {
      code: 'NO_ENCONTRADO'
    });
  }

  const esReportante = autor.rol === 'estudiante' && incidencia.usuarioId === autor.id;
  const esEncargado = autor.rol === 'encargado';

  if (!esReportante && !esEncargado) {
    throw crearError(403, 'No tienes permiso para comentar esta incidencia.', {
      code: 'SIN_PERMISO'
    });
  }

  await repository.crearComentario({
    incidenciaId: id,
    autorId: autor.id,
    tipo: 'seguimiento',
    texto,
    fecha: new Date()
  });

  return repository.buscarPorId(id);
}

async function actualizarEstado(incidenciaId, datos = {}) {
  const encargadoId = idValido(datos.encargadoId);
  const id = idValido(incidenciaId);

  if (!id) {
    throw crearError(400, 'El identificador de la incidencia no es válido.', {
      code: 'VALIDACION'
    });
  }

  const encargado = await exigirEncargado(encargadoId);
  const incidencia = await repository.buscarPorId(id);

  if (!incidencia) {
    throw crearError(404, 'No se encontró la incidencia.', {
      code: 'NO_ENCONTRADO'
    });
  }

  if (!ESTADOS.includes(datos.estado)) {
    throw crearError(400, 'El estado seleccionado no es válido.', {
      code: 'VALIDACION',
      campos: { estado: 'Selecciona un estado válido.' }
    });
  }

  const solucion = String(datos.solucion ?? '').trim();

  if (datos.estado === 'resuelta' && !solucion) {
    throw crearError(400, 'Describe la solución para cerrar la incidencia.', {
      code: 'VALIDACION',
      campos: { solucion: 'La solución es obligatoria al resolver.' }
    });
  }

  await repository.actualizar(id, {
    estado: datos.estado,
    solucion: datos.estado === 'resuelta' ? solucion : ''
  });

  if (datos.estado !== incidencia.estado) {
    await repository.crearComentario({
      incidenciaId: id,
      autorId: encargado.id,
      tipo: 'estado',
      texto: `Estado actualizado: ${datos.estado}.`,
      fecha: new Date()
    });
  }

  if (datos.estado === 'resuelta' && solucion !== incidencia.solucion) {
    await repository.crearComentario({
      incidenciaId: id,
      autorId: encargado.id,
      tipo: 'solucion',
      texto: `Solución: ${solucion}`,
      fecha: new Date()
    });
  }

  return repository.buscarPorId(id);
}

async function resolverEstudiantePorCorreo(correo) {
  const correoNormalizado = String(correo ?? '').trim().toLowerCase();

  if (!correoNormalizado) {
    throw crearError(400, 'Indica el correo del estudiante.', {
      code: 'VALIDACION',
      campos: { correo: 'El correo es obligatorio.' }
    });
  }

  const estudiante = await repository.buscarEstudiantePorCorreo(correoNormalizado);

  if (!estudiante) {
    throw crearError(404, 'No se encontró al estudiante.', {
      code: 'NO_ENCONTRADO'
    });
  }

  return { id: Number(estudiante.id) };
}

async function listarEspacios() {
  const espacios = await repository.listarEspacios();

  if (!espacios) {
    throw crearError(500, 'No se pudieron leer los espacios.');
  }

  return espacios;
}

export default { listarPorUsuario, listar, crear, agregarComentario, actualizarEstado, resolverEstudiantePorCorreo, listarEspacios };
