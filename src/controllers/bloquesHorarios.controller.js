// Bloques horarios: solo lectura por ahora (los usan los chips de horas de la HU-5
// y el calendario). El CRUD completo lo puede agregar la HU-4 aquí mismo.
import repository from '../repositories/bloquesHorarios.repository.js'

const findAll = async (req, resp) => {
  const respuesta = await repository.findAll();
  return sendResponse(respuesta, "No se encontró.", 404, resp);
}

const findOne = async (req, resp) => {
  const respuesta = await repository.findOne(req.params.id);
  return sendResponse(respuesta, "No se encontró.", 404, resp);
}

const sendResponse = (respuesta, message, errorCode, resp) => {
  if (!respuesta)
    return resp.status(errorCode).json({ success: false, message })
  else
    return resp.status(200).json(respuesta);
}

const controller = { findAll, findOne }

export default controller;
