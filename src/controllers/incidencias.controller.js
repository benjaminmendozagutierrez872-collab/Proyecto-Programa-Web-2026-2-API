import service from '../services/incidencias.service.js';
import { responderError } from '../utils/errores.js';

const listarPorUsuario = async (req, resp) => {
  try {
    const resultado = await service.listarPorUsuario(req.params.id);
    return resp.status(200).json(resultado);
  } catch (error) {
    return responderError(error, resp);
  }
};

const listar = async (req, resp) => {
  try {
    const resultado = await service.listar(req.query);
    return resp.status(200).json(resultado);
  } catch (error) {
    return responderError(error, resp);
  }
};

const crear = async (req, resp) => {
  try {
    const resultado = await service.crear(req.body);
    return resp.status(201).json(resultado);
  } catch (error) {
    return responderError(error, resp);
  }
};

const agregarComentario = async (req, resp) => {
  try {
    const resultado = await service.agregarComentario(
      req.params.id,
      req.body
    );
    return resp.status(201).json(resultado);
  } catch (error) {
    return responderError(error, resp);
  }
};

const actualizarEstado = async (req, resp) => {
  try {
    const resultado = await service.actualizarEstado(
      req.params.id,
      req.body
    );
    return resp.status(200).json(resultado);
  } catch (error) {
    return responderError(error, resp);
  }
};

const resolverEstudiantePorCorreo = async (req, resp) => {
  try {
    const resultado = await service.resolverEstudiantePorCorreo(req.query.correo);
    return resp.status(200).json(resultado);
  } catch (error) {
    return responderError(error, resp);
  }
};

const listarEspacios = async (req, resp) => {
  try {
    const resultado = await service.listarEspacios();
    return resp.status(200).json(resultado);
  } catch (error) {
    return responderError(error, resp);
  }
};

export default { listarPorUsuario, listar, crear, agregarComentario, actualizarEstado, resolverEstudiantePorCorreo, listarEspacios };
