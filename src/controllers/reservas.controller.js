// HU-4 · Controlador de reservas del estudiante: recibe, llama al servicio y responde.
// Si el servicio lanza un error con status (400, 403, 404, 409), responderError
// lo devuelve con ese código, su `message`, `code` y `campos`.
import service from '../services/reservas.service.js'
import { responderError } from '../utils/errores.js'

/** GET /reservas?usuarioId=1&estado=&desde=&hasta=&texto=   ("Mis reservas") */
const findAll = async (req, resp) => {
  try {
    const respuesta = await service.delUsuario(req.query);
    return resp.status(200).json(respuesta);
  } catch (error) {
    return responderError(error, resp);
  }
}

/** GET /reservas/validacion?usuarioId&espacioId&bloqueId&fecha   (modal "Reservar bloque") */
const validacion = async (req, resp) => {
  try {
    const respuesta = await service.prevalidar(req.query);
    return resp.status(200).json(respuesta);
  } catch (error) {
    return responderError(error, resp);
  }
}

/** GET /reservas/uso-semanal?usuarioId=1&fecha=2026-12-07 */
const usoSemanal = async (req, resp) => {
  try {
    const respuesta = await service.obtenerUsoSemanal(req.query);
    return resp.status(200).json(respuesta);
  } catch (error) {
    return responderError(error, resp);
  }
}

/** GET /reservas/:id?usuarioId=1   (:id = id o código) */
const findOne = async (req, resp) => {
  try {
    const respuesta = await service.obtener(req.params.id, req.query);
    return resp.status(200).json(respuesta);
  } catch (error) {
    return responderError(error, resp);
  }
}

/** POST /reservas */
const create = async (req, resp) => {
  try {
    const respuesta = await service.crear(req.body);
    return resp.status(201).json(respuesta);
  } catch (error) {
    return responderError(error, resp);
  }
}

/** PATCH /reservas/:id   body: { estado: 'cancelada', usuarioId, motivo } */
const update = async (req, resp) => {
  try {
    const respuesta = await service.cancelar(req.params.id, req.body);
    return resp.status(200).json(respuesta);
  } catch (error) {
    return responderError(error, resp);
  }
}

const controller = { findAll, validacion, usoSemanal, findOne, create, update }

export default controller;