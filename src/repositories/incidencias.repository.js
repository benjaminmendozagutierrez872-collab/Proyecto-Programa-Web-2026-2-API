import {
  ComentarioIncidencia,
  Espacio,
  Incidencia,
  Usuario
} from '../models/relaciones.js';

const incluirRelaciones = [
  {
    model: Espacio,
    attributes: ['id', 'codigo', 'nombre', 'ubicacion']
  },
  {
    model: Usuario,
    attributes: ['id', 'nombres', 'apellidos']
  },
  {
    model: ComentarioIncidencia,
    as: 'comentarios',
    include: [{
      model: Usuario,
      as: 'autor',
      attributes: ['id', 'nombres', 'apellidos']
    }]
  }
];

const listarPorUsuario = (usuarioId) =>
  Incidencia.findAll({
    where: { usuarioId },
    include: incluirRelaciones,
    order: [['detectadaEn', 'DESC']]
  });

const listar = (filtros = {}) => {
  const where = {};

  if (filtros.espacioId) where.espacioId = Number(filtros.espacioId);
  if (filtros.tipo) where.tipo = filtros.tipo;
  if (filtros.estado) where.estado = filtros.estado;

  return Incidencia.findAll({
    where,
    include: incluirRelaciones,
    order: [['detectadaEn', 'DESC']]
  });
};

const buscarPorId = (id) =>
  Incidencia.findByPk(id, { include: incluirRelaciones });

const buscarUsuarioPorId = (id) =>
  Usuario.findByPk(id);

const buscarEspacioPorId = (id) =>
  Espacio.findByPk(id);

const buscarEstudiantePorCorreo = (correo) =>
  Usuario.findOne({
    where: { correo, rol: 'estudiante' },
    attributes: ['id']
  });

const crear = (datos) =>
  Incidencia.create(datos);

const crearComentario = (datos) =>
  ComentarioIncidencia.create(datos);

const actualizar = async (id, datos) => {
  await Incidencia.update(datos, { where: { id } });
  return buscarPorId(id);
};

const listarEspacios = () =>
  Espacio.findAll({
    attributes: ['id', 'codigo', 'nombre'],
    order: [['codigo', 'ASC']]
  });



export default { listarPorUsuario, listar, buscarPorId, buscarUsuarioPorId, buscarEspacioPorId, buscarEstudiantePorCorreo, crear, crearComentario, actualizar, listarEspacios };
