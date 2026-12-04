import usuariosService from '../services/usuarios.service.js';
import { responderError } from '../utils/errores.js';

const login = async (req, resp) => {
  try {
    const respuesta = await usuariosService.login(req.body);
    return resp.status(200).json(respuesta);
  } catch (error) {
    return responderError(error, resp);
  }
};

const registrar = async (req, resp) => {
  try {
    const respuesta = await usuariosService.registrar(req.body);
    return resp.status(201).json(respuesta);
  } catch (error) {
    return responderError(error, resp);
  }
};

const obtenerPorId = async (req, resp) => {
  try {
    const respuesta = await usuariosService.obtenerPorId(req.params.id);
    return resp.status(200).json(respuesta);
  } catch (error) {
    return responderError(error, resp);
  }
};

const actualizarPerfil = async (req, resp) => {
  try {
    const respuesta = await usuariosService.actualizarPerfil(req.params.id, req.body);
    return resp.status(200).json(respuesta);
  } catch (error) {
    return responderError(error, resp);
  }
};

const cambiarContrasena = async (req, resp) => {
  try {
    const respuesta = await usuariosService.cambiarContrasena(req.params.id, req.body);
    return resp.status(200).json(respuesta);
  } catch (error) {
    return responderError(error, resp);
  }
};

const solicitarRecuperacion = async (req, resp) => {
  try {
    const respuesta = await usuariosService.solicitarRecuperacion(req.body);
    return resp.status(200).json(respuesta);
  } catch (error) {
    return responderError(error, resp);
  }
};

const verificarTokenRecuperacion = async (req, resp) => {
  try {
    const respuesta = await usuariosService.verificarTokenRecuperacion(req.params.token);
    return resp.status(200).json(respuesta);
  } catch (error) {
    return responderError(error, resp);
  }
};

const restablecerContrasena = async (req, resp) => {
  try {
    const respuesta = await usuariosService.restablecerContrasena(req.params.token, req.body);
    return resp.status(200).json(respuesta);
  } catch (error) {
    return responderError(error, resp);
  }
};

const obtenerSedes = async (req, resp) => {
  try {
    const respuesta = await usuariosService.obtenerSedes();
    return resp.status(200).json(respuesta);
  } catch (error) {
    return responderError(error, resp);
  }
};

const usuariosController = {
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

export default usuariosController;