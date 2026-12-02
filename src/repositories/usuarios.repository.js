import { Usuario, TokenRecuperacion, Sede } from '../models/relaciones.js';

const buscarPorCorreo = (correo) =>
  Usuario.findOne({ where: { correo } });

const buscarPorId = (id) =>
  Usuario.findByPk(id, {
    include: [{ model: Sede, as: 'sedeAsignada', attributes: ['id', 'codigo', 'nombre'] }]
  });

const crear = (datos) =>
  Usuario.create(datos);

const actualizar = async (id, datos) => {
  await Usuario.update(datos, { where: { id } });
  return buscarPorId(id);
};

const listarSedes = () =>
  Sede.findAll({
    attributes: ['id', 'codigo', 'nombre'],
    order: [['id', 'ASC']]
  });

const crearTokenRecuperacion = (datos) =>
  TokenRecuperacion.create(datos);

const buscarTokenRecuperacion = (token) =>
  TokenRecuperacion.findOne({ where: { token } });

const eliminarTokensUsuario = (usuarioId) =>
  TokenRecuperacion.destroy({ where: { usuarioId } });

const usuariosRepository = {
  buscarPorCorreo,
  buscarPorId,
  crear,
  actualizar,
  listarSedes,
  crearTokenRecuperacion,
  buscarTokenRecuperacion,
  eliminarTokensUsuario
};

export default usuariosRepository;