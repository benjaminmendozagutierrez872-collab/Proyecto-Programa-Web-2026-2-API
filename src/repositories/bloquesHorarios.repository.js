// Bloques horarios (tabla de la HU-4). Hereda el CRUD de RepositoryBase
// y REEMPLAZA findAll para devolverlos ordenados por hora.
import { BloqueHorario } from '../models/relaciones.js'
import RepositoryBase from './RepositoryBase.js'

const repository = new RepositoryBase(BloqueHorario);

repository.findAll = async () => {
  try {
    return await BloqueHorario.findAll({
      attributes: ['id', 'horaInicio', 'horaFin', 'etiqueta'],
      order: [['horaInicio', 'ASC']]
    });
  } catch (error) {
    console.log(error);
    return null;
  }
}

export default repository;
