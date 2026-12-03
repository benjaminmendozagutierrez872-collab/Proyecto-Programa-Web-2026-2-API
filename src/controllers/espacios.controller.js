// HU-2 · Controlador de espacios: recibe la petición, llama al servicio y responde.
// Si el servicio lanza un error con status (400, 403, 404, 409), responderError
// lo devuelve con ese código y su `message`.
import service from '../services/espacios.service.js'
import { responderError } from '../utils/errores.js'

const findAll = async (req, resp) => {
  try {
    return resp.status(200).json(await service.listar(req.query));
  } catch (error) {
    return responderError(error, resp);
  }
}

const findOne = async (req, resp) => {
  try {
    return resp.status(200).json(await service.obtener(req.params.id));
  } catch (error) {
    return responderError(error, resp);
  }
}

const create = async (req, resp) => {
  try {
    return resp.status(201).json(await service.crear(req.body));
  } catch (error) {
    return responderError(error, resp);
  }
}

const update = async (req, resp) => {
  try {
    return resp.status(200).json(await service.actualizar(req.params.id, req.body));
  } catch (error) {
    return responderError(error, resp);
  }
}

const updateEquipamiento = async (req, resp) => {
  try {
    return resp.status(200).json(await service.guardarEquipamiento(req.params.id, req.body));
  } catch (error) {
    return responderError(error, resp);
  }
}

const updateHorario = async (req, resp) => {
  try {
    return resp.status(200).json(await service.guardarHorario(req.params.id, req.body));
  } catch (error) {
    return responderError(error, resp);
  }
}

const updateEstado = async (req, resp) => {
  try {
    return resp.status(200).json(await service.cambiarEstado(req.params.id, req.body));
  } catch (error) {
    return responderError(error, resp);
  }
}

const remove = async (req, resp) => {
  try {
    // El motivo y el encargado pueden venir en el body (fetch) o en la query (REST Client)
    const datos = { ...req.query, ...req.body };
    return resp.status(200).json(await service.eliminar(req.params.id, datos));
  } catch (error) {
    return responderError(error, resp);
  }
}

const controller = { findAll, findOne, create, update, updateEquipamiento, updateHorario, updateEstado, remove }

export default controller;
