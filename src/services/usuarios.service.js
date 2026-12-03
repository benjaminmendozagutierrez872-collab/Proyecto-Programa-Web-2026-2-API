import crypto from 'node:crypto';
import usuariosRepository from '../repositories/usuarios.repository.js';
import { cifrarContrasena, verificarContrasena } from '../utils/contrasenas.js';
import { crearError } from '../utils/errores.js';

const MAX_INTENTOS = 5;
const MINUTOS_BLOQUEO = 15;

const limpiarUsuario = (usuario) => {
  const plano = usuario.toJSON ? usuario.toJSON() : { ...usuario };
  delete plano.contrasena;
  delete plano.intentosFallidos;
  delete plano.bloqueadoHasta;

  return {
    ...plano,
    id: Number(plano.id),
    sedeAsignadaId: plano.sedeAsignadaId !== null && plano.sedeAsignadaId !== undefined
      ? Number(plano.sedeAsignadaId)
      : null
  };
};

const esCorreoInstitucional = (correo) =>
  /^[^\s@]+@(aloe\.)?ulima\.edu\.pe$/i.test(String(correo || '').trim());

const login = async ({ correo, contrasena }) => {
  const campos = {};
  if (!correo?.trim()) campos.correo = 'Ingresa tu correo institucional.';
  if (!contrasena) campos.contrasena = 'Ingresa tu contraseña.';
  if (Object.keys(campos).length > 0) {
    throw crearError(400, 'Completa los campos obligatorios.', { code: 'VALIDACION', campos });
  }

  const correoNorm = correo.trim().toLowerCase();
  const usuario = await usuariosRepository.buscarPorCorreo(correoNorm);
  if (!usuario) {
    throw crearError(400, 'Correo o contraseña incorrectos.', { code: 'CREDENCIALES_INVALIDAS' });
  }

  if (usuario.estado !== 'activo') {
    throw crearError(403, 'Tu cuenta se encuentra inactiva. Contacta al administrador.', { code: 'CUENTA_INACTIVA' });
  }

  if (usuario.bloqueadoHasta && new Date(usuario.bloqueadoHasta) > new Date()) {
    throw crearError(403, 'Cuenta bloqueada temporalmente por múltiples intentos fallidos. Intenta en unos minutos.', {
      code: 'CUENTA_BLOQUEADA'
    });
  }

  const esValida = verificarContrasena(contrasena, usuario.contrasena);
  if (!esValida) {
    const nuevosIntentos = (usuario.intentosFallidos || 0) + 1;
    const actualizaciones = { intentosFallidos: nuevosIntentos };

    if (nuevosIntentos >= MAX_INTENTOS) {
      actualizaciones.bloqueadoHasta = new Date(Date.now() + MINUTOS_BLOQUEO * 60 * 1000);
      actualizaciones.intentosFallidos = 0;
      await usuariosRepository.actualizar(usuario.id, actualizaciones);
      throw crearError(403, `Superaste los ${MAX_INTENTOS} intentos. Cuenta bloqueada por ${MINUTOS_BLOQUEO} minutos.`, {
        code: 'CUENTA_BLOQUEADA'
      });
    }

    await usuariosRepository.actualizar(usuario.id, actualizaciones);
    throw crearError(400, 'Correo o contraseña incorrectos.', { code: 'CREDENCIALES_INVALIDAS' });
  }

  if (usuario.intentosFallidos > 0 || usuario.bloqueadoHasta) {
    await usuariosRepository.actualizar(usuario.id, { intentosFallidos: 0, bloqueadoHasta: null });
  }

  return { usuario: limpiarUsuario(usuario) };
};

const registrar = async (datos) => {
  const { nombres, apellidos, correo, contrasena, rol, carrera, ciclo, sedeAsignadaId, codigo } = datos;
  const campos = {};

  if (!nombres?.trim()) campos.nombres = 'Los nombres son obligatorios.';
  if (!apellidos?.trim()) campos.apellidos = 'Los apellidos son obligatorios.';
  if (!correo?.trim()) {
    campos.correo = 'El correo institucional es obligatorio.';
  } else if (!esCorreoInstitucional(correo)) {
    campos.correo = 'Debe ser un correo institucional (@ulima.edu.pe).';
  }

  if (!contrasena || contrasena.length < 6) {
    campos.contrasena = 'La contraseña debe tener al menos 6 caracteres.';
  }

  if (!['estudiante', 'encargado'].includes(rol)) {
    campos.rol = 'El rol debe ser estudiante o encargado.';
  }

  if (rol === 'estudiante') {
    if (!carrera?.trim()) campos.carrera = 'La carrera es obligatoria para estudiantes.';
    const cicloNum = Number(ciclo);
    if (!ciclo || Number.isNaN(cicloNum) || cicloNum < 1 || cicloNum > 12) {
      campos.ciclo = 'Ingresa un ciclo válido (1 a 12).';
    }
  }

  if (rol === 'encargado' && !sedeAsignadaId) {
    campos.sedeAsignadaId = 'Debes seleccionar una sede asignada.';
  }

  if (Object.keys(campos).length > 0) {
    throw crearError(400, 'Revisa los datos ingresados en el formulario.', { code: 'VALIDACION', campos });
  }

  const correoNorm = correo.trim().toLowerCase();
  const existente = await usuariosRepository.buscarPorCorreo(correoNorm);
  if (existente) {
    throw crearError(409, 'Ya existe una cuenta registrada con este correo.', {
      code: 'CORREO_DUPLICADO',
      campos: { correo: 'Este correo ya está en uso.' }
    });
  }

  const nuevoUsuario = await usuariosRepository.crear({
    codigo: codigo?.trim() || null,
    nombres: nombres.trim(),
    apellidos: apellidos.trim(),
    correo: correoNorm,
    contrasena: cifrarContrasena(contrasena),
    rol,
    carrera: rol === 'estudiante' ? carrera.trim() : null,
    ciclo: rol === 'estudiante' ? Number(ciclo) : null,
    sedeAsignadaId: rol === 'encargado' ? Number(sedeAsignadaId) : null,
    estado: 'activo'
  });

  const completo = await usuariosRepository.buscarPorId(nuevoUsuario.id);
  return { usuario: limpiarUsuario(completo || nuevoUsuario) };
};

const obtenerPorId = async (id) => {
  const usuario = await usuariosRepository.buscarPorId(id);
  if (!usuario) {
    throw crearError(404, 'Usuario no encontrado.', { code: 'NO_ENCONTRADO' });
  }
  return { usuario: limpiarUsuario(usuario) };
};

const actualizarPerfil = async (id, datos) => {
  const usuario = await usuariosRepository.buscarPorId(id);
  if (!usuario) {
    throw crearError(404, 'Usuario no encontrado.', { code: 'NO_ENCONTRADO' });
  }

  const campos = {};
  if (datos.nombres !== undefined && !datos.nombres.trim()) {
    campos.nombres = 'Los nombres no pueden estar vacíos.';
  }
  if (datos.apellidos !== undefined && !datos.apellidos.trim()) {
    campos.apellidos = 'Los apellidos no pueden estar vacíos.';
  }
  if (usuario.rol === 'estudiante' && datos.ciclo !== undefined) {
    const cicloNum = Number(datos.ciclo);
    if (Number.isNaN(cicloNum) || cicloNum < 1 || cicloNum > 12) {
      campos.ciclo = 'Ingresa un ciclo válido (1 a 12).';
    }
  }

  if (Object.keys(campos).length > 0) {
    throw crearError(400, 'Datos de perfil inválidos.', { code: 'VALIDACION', campos });
  }

  const cambios = {};
  if (datos.nombres !== undefined) cambios.nombres = datos.nombres.trim();
  if (datos.apellidos !== undefined) cambios.apellidos = datos.apellidos.trim();
  if (usuario.rol === 'estudiante') {
    if (datos.carrera !== undefined) cambios.carrera = datos.carrera.trim();
    if (datos.ciclo !== undefined) cambios.ciclo = Number(datos.ciclo);
  }

  const actualizado = await usuariosRepository.actualizar(id, cambios);
  return { usuario: limpiarUsuario(actualizado) };
};

const cambiarContrasena = async (id, { contrasenaActual, contrasenaNueva }) => {
  const usuario = await usuariosRepository.buscarPorId(id);
  if (!usuario) {
    throw crearError(404, 'Usuario no encontrado.', { code: 'NO_ENCONTRADO' });
  }

  const campos = {};
  if (!contrasenaActual) campos.contrasenaActual = 'Ingresa tu contraseña actual.';
  if (!contrasenaNueva || contrasenaNueva.length < 6) {
    campos.contrasenaNueva = 'La nueva contraseña debe tener al menos 6 caracteres.';
  }
  if (Object.keys(campos).length > 0) {
    throw crearError(400, 'Revisa los datos ingresados.', { code: 'VALIDACION', campos });
  }

  if (!verificarContrasena(contrasenaActual, usuario.contrasena)) {
    throw crearError(400, 'La contraseña actual es incorrecta.', {
      code: 'CONTRASENA_INCORRECTA',
      campos: { contrasenaActual: 'La contraseña actual no coincide.' }
    });
  }

  await usuariosRepository.actualizar(id, {
    contrasena: cifrarContrasena(contrasenaNueva)
  });

  return { message: 'Contraseña actualizada correctamente.' };
};

const solicitarRecuperacion = async ({ correo }) => {
  if (!correo?.trim()) {
    throw crearError(400, 'Ingresa tu correo institucional.', {
      code: 'VALIDACION',
      campos: { correo: 'El correo es obligatorio.' }
    });
  }

  const usuario = await usuariosRepository.buscarPorCorreo(correo.trim().toLowerCase());
  if (!usuario) {
    throw crearError(404, 'No existe una cuenta asociada a ese correo.', {
      code: 'NO_ENCONTRADO',
      campos: { correo: 'Correo no registrado.' }
    });
  }

  await usuariosRepository.eliminarTokensUsuario(usuario.id);

  const token = crypto.randomBytes(20).toString('hex');
  const expiraEn = new Date(Date.now() + 60 * 60 * 1000); // 1 hora

  await usuariosRepository.crearTokenRecuperacion({
    usuarioId: usuario.id,
    token,
    expiraEn
  });

  return {
    message: 'Se generó un código de recuperación para tu cuenta.',
    token
  };
};

const verificarTokenRecuperacion = async (token) => {
  const registro = await usuariosRepository.buscarTokenRecuperacion(token);
  if (!registro || new Date(registro.expiraEn) < new Date()) {
    throw crearError(400, 'El enlace de recuperación es inválido o ha expirado.', { code: 'TOKEN_INVALIDO' });
  }
  return { valido: true };
};

const restablecerContrasena = async (token, { contrasenaNueva }) => {
  const registro = await usuariosRepository.buscarTokenRecuperacion(token);
  if (!registro || new Date(registro.expiraEn) < new Date()) {
    throw crearError(400, 'El enlace de recuperación es inválido o ha expirado.', { code: 'TOKEN_INVALIDO' });
  }

  if (!contrasenaNueva || contrasenaNueva.length < 6) {
    throw crearError(400, 'La nueva contraseña debe tener al menos 6 caracteres.', {
      code: 'VALIDACION',
      campos: { contrasenaNueva: 'Mínimo 6 caracteres.' }
    });
  }

  await usuariosRepository.actualizar(registro.usuarioId, {
    contrasena: cifrarContrasena(contrasenaNueva),
    intentosFallidos: 0,
    bloqueadoHasta: null
  });

  await usuariosRepository.eliminarTokensUsuario(registro.usuarioId);

  return { message: 'Contraseña restablecida correctamente.' };
};

const obtenerSedes = async () => {
  const sedes = await usuariosRepository.listarSedes();
  return { sedes };
};

const usuariosService = {
  login,
  registrar,
  obtenerPorId,
  actualizarPerfil,
  cambiarContrasena,
  solicitarRecuperacion,
  verificarTokenRecuperacion,
  restablecerContrasena,
  obtenerSedes
};

export default usuariosService;