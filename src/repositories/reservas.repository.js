// HU-4 · Consultas de reservas del estudiante (Sequelize).
// Como el repositorio de la HU-5: parte de RepositoryBase y agrega las consultas propias.
// Si algo falla, devuelve null y el servicio responde 500.
import { Op } from 'sequelize'
import sequelize from '../config/database.js'
import {
  Reserva, Espacio, BloqueHorario, Usuario, Invitado, EventoReserva, Bloqueo, BloqueoBloque
} from '../models/relaciones.js'
import RepositoryBase from './RepositoryBase.js'
import { ESTADOS_QUE_OCUPAN } from '../utils/reglasReserva.js'

const repository = new RepositoryBase(Reserva);

/** Todo lo que necesita la vista de una reserva (aVista en utils/reglasReserva.js). */
const includeReserva = [
  { model: Espacio, attributes: ['id', 'nombre', 'ubicacion', 'capacidad', 'tipo'] },
  { model: BloqueHorario, attributes: ['id', 'horaInicio', 'horaFin', 'etiqueta'] },
  { model: Invitado, as: 'invitados', attributes: ['id', 'nombre', 'correo'] },
  { model: EventoReserva, as: 'historial', attributes: ['id', 'tipo', 'fecha', 'actor'] }
];

/** Objeto de Sequelize → objeto plano (o null). */
const plano = (fila) => (fila ? fila.get({ plain: true }) : null);

repository.findUsuario = async (id) => {
  try {
    return plano(await Usuario.findOne({ where: { id }, attributes: ['id', 'nombres', 'apellidos', 'correo', 'rol'] }));
  } catch (error) {
    console.log(error);
    return null;
  }
}

repository.findEspacio = async (id) => {
  try {
    return plano(await Espacio.findOne({
      where: { id },
      attributes: ['id', 'nombre', 'ubicacion', 'capacidad', 'tipo', 'estado']
    }));
  } catch (error) {
    console.log(error);
    return null;
  }
}

repository.findBloque = async (id) => {
  try {
    return plano(await BloqueHorario.findOne({ where: { id } }));
  } catch (error) {
    console.log(error);
    return null;
  }
}

/** Todas las reservas de un estudiante, con su detalle. */
repository.findDelUsuario = async (usuarioId) => {
  try {
    const filas = await Reserva.findAll({ where: { usuarioId }, include: includeReserva });
    return filas.map(plano);
  } catch (error) {
    console.log(error);
    return null;
  }
}

repository.findConDetalle = async (id) => {
  try {
    return plano(await Reserva.findOne({ where: { id }, include: includeReserva }));
  } catch (error) {
    console.log(error);
    return null;
  }
}

repository.findPorCodigo = async (codigo) => {
  try {
    return plano(await Reserva.findOne({ where: { codigo }, include: includeReserva }));
  } catch (error) {
    console.log(error);
    return null;
  }
}

/** ¿Alguien ya ocupa ese espacio, día y bloque? (las canceladas no cuentan) */
repository.findOcupante = async ({ espacioId, fecha, bloqueId }) => {
  try {
    return plano(await Reserva.findOne({
      where: { espacioId, fecha, bloqueId, estado: ESTADOS_QUE_OCUPAN },
      attributes: ['id', 'codigo']
    }));
  } catch (error) {
    console.log(error);
    return null;
  }
}

/** Bloqueos de la HU-5 de ese espacio que incluyen ese día (con sus bloques). */
repository.findBloqueosDelDia = async ({ espacioId, fecha }) => {
  try {
    const filas = await Bloqueo.findAll({
      where: { espacioId, desde: { [Op.lte]: fecha }, hasta: { [Op.gte]: fecha } },
      include: [{ model: BloqueoBloque, as: 'bloques', attributes: ['id', 'bloqueId'] }]
    });
    return filas.map(plano);
  } catch (error) {
    console.log(error);
    return null;
  }
}

/** Códigos que empiezan con 'RSV-2026-' (para calcular el siguiente). */
repository.findCodigos = async (prefijo) => {
  try {
    const filas = await Reserva.findAll({
      where: { codigo: { [Op.like]: `${prefijo}%` } },
      attributes: ['codigo']
    });
    return filas.map((f) => f.codigo);
  } catch (error) {
    console.log(error);
    return null;
  }
}

/**
 * Crea la reserva con sus invitados y su historial en UNA transacción
 * (como la orden con sus detalles de la clase 18): o se guarda todo o nada.
 * @returns {Promise<number|null>} id de la reserva nueva
 */
repository.crearConDetalle = async ({ reserva, invitados, historial }) => {
  try {
    return await sequelize.transaction(async (t) => {
      const nueva = await Reserva.create(reserva, { transaction: t });
      if (invitados.length) {
        await Invitado.bulkCreate(invitados.map((i) => ({ ...i, reservaId: nueva.id })), { transaction: t });
      }
      await EventoReserva.bulkCreate(historial.map((e) => ({ ...e, reservaId: nueva.id })), { transaction: t });
      return nueva.id;
    });
  } catch (error) {
    console.log(error);
    return null;
  }
}

/**
 * Cancela una reserva CONFIRMADA y agrega el evento al historial, en una transacción.
 * El `where estado: 'confirmada'` evita cancelar dos veces (o cancelar una ya atendida).
 * @returns {Promise<number|null>} filas cambiadas (0 = ya no estaba confirmada), null si falló
 */
repository.cancelar = async ({ reservaId, cambios, evento }) => {
  try {
    return await sequelize.transaction(async (t) => {
      const [filas] = await Reserva.update(cambios, {
        where: { id: reservaId, estado: 'confirmada' },
        transaction: t
      });
      if (filas === 0) return 0;
      await EventoReserva.create({ ...evento, reservaId }, { transaction: t });
      return filas;
    });
  } catch (error) {
    console.log(error);
    return null;
  }
}

export default repository;