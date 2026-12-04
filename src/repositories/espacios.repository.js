// HU-2 · Consultas de espacios (como ordenes.repository.js de la clase 18).
// Hereda de RepositoryBase (create, update, remove…) y agrega lo que necesita include
// o transacciones. RepositoryBase no se modifica.
import { Op } from 'sequelize'
import sequelize from '../config/database.js'
import {
  Espacio, Equipamiento, HorarioAtencion, FotoEspacio, Sede,
  Reserva, BloqueHorario, EventoReserva
} from '../models/relaciones.js'
import RepositoryBase from './RepositoryBase.js'

const repository = new RepositoryBase(Espacio);

/** Sede + equipamiento + horario de atención: lo que necesita cualquier pantalla de HU-2. */
const includeDetalle = [
  { model: Sede, attributes: ['id', 'codigo', 'nombre'] },
  { model: Equipamiento, as: 'equipamiento', attributes: ['id', 'nombre', 'cantidad'] },
  { model: HorarioAtencion, as: 'horario', attributes: ['id', 'dia', 'apertura', 'cierre', 'habilitado'] },
  { model: FotoEspacio, as: 'fotos', attributes: ['id', 'nombre', 'url', 'orden'] }
];

/** REEMPLAZA findAll: espacios con su detalle, filtrando por sede, tipo o estado. */
repository.findAll = async ({ sedeId, tipo, estado } = {}) => {
  try {
    const where = {};
    if (sedeId) where.sedeId = sedeId;
    if (tipo) where.tipo = tipo;
    if (estado) where.estado = estado;
    return await Espacio.findAll({ where, include: includeDetalle, order: [['codigo', 'ASC'], [{ model: FotoEspacio, as: 'fotos' }, 'orden', 'ASC']] });
  } catch (error) {
    console.log(error);
    return null;
  }
}

/** REEMPLAZA findOne para traer también sede, equipamiento y horario. */
repository.findOne = async (id) => {
  try {
    return await Espacio.findOne({
      where: { id },
      include: includeDetalle,
      order: [[{ model: FotoEspacio, as: 'fotos' }, 'orden', 'ASC']]
    });
  } catch (error) {
    console.log(error);
    return null;
  }
}

/** Para validar que el código no esté repetido (null si no existe). */
repository.findByCodigo = async (codigo) => {
  try {
    return await Espacio.findOne({ where: { codigo } });
  } catch (error) {
    console.log(error);
    return null;
  }
}

/** Reservas confirmadas de uno o varios espacios, con su bloque (para contar o cancelar). */
repository.findReservasConfirmadas = async (espacioIds) => {
  try {
    return await Reserva.findAll({
      where: { espacioId: { [Op.in]: espacioIds }, estado: 'confirmada' },
      include: [{ model: BloqueHorario, attributes: ['id', 'horaInicio', 'horaFin'] }]
    });
  } catch (error) {
    console.log(error);
    return null;
  }
}

/** Cuántas reservas (de cualquier estado) tiene el espacio: decide si se puede borrar. */
repository.contarReservas = async (espacioId) => {
  try {
    return await Reserva.count({ where: { espacioId } });
  } catch (error) {
    console.log(error);
    return null;
  }
}

/** Reemplaza la lista de equipamiento (tabla hija) en una sola transacción. */
repository.reemplazarEquipamiento = async (espacioId, items) => {
  try {
    await sequelize.transaction(async (t) => {
      await Equipamiento.destroy({ where: { espacioId }, transaction: t });
      if (items.length > 0) {
        await Equipamiento.bulkCreate(
          items.map((item) => ({ espacioId, nombre: item.nombre, cantidad: item.cantidad })),
          { transaction: t }
        );
      }
    });
    return await repository.findOne(espacioId);
  } catch (error) {
    console.log(error);
    return null;
  }
}

/**
 * Reemplaza las fotos del espacio (tabla hija) y deja la primera como `foto` principal
 * del espacio, que es la que leen el buscador y el calendario (HU-3).
 */
repository.reemplazarFotos = async (espacioId, fotos) => {
  try {
    await sequelize.transaction(async (t) => {
      await FotoEspacio.destroy({ where: { espacioId }, transaction: t });
      if (fotos.length > 0) {
        await FotoEspacio.bulkCreate(
          fotos.map((f, orden) => ({ espacioId, nombre: f.nombre, url: f.url, orden })),
          { transaction: t }
        );
      }
      await Espacio.update({ foto: fotos[0]?.url ?? null }, { where: { id: espacioId }, transaction: t });
    });
    return true;
  } catch (error) {
    console.log(error);
    return null;
  }
}

/** Reemplaza el horario de atención (7 filas, una por día) y guarda la duración del bloque. */
repository.reemplazarHorario = async (espacioId, dias, duracionBloque) => {
  try {
    await sequelize.transaction(async (t) => {
      await HorarioAtencion.destroy({ where: { espacioId }, transaction: t });
      await HorarioAtencion.bulkCreate(
        dias.map((d) => ({ espacioId, dia: d.dia, apertura: d.apertura, cierre: d.cierre, habilitado: d.habilitado })),
        { transaction: t }
      );
      await Espacio.update({ duracionBloque }, { where: { id: espacioId }, transaction: t });
    });
    return await repository.findOne(espacioId);
  } catch (error) {
    console.log(error);
    return null;
  }
}

/**
 * Cambia el estado del espacio y, si pasa a mantenimiento o baja, cancela sus reservas
 * futuras (reservaIds) dejando el motivo y el evento "cancelada" en su historial.
 * Todo o nada: si algo falla, no se cambia nada.
 */
repository.cambiarEstado = async ({ espacioId, cambios, reservaIds, encargadoId, actor, motivoVisible, motivoCodigo, detalle, ahora }) => {
  try {
    await sequelize.transaction(async (t) => {
      await Espacio.update(cambios, { where: { id: espacioId }, transaction: t });

      if (reservaIds.length > 0) {
        await Reserva.update({
          estado: 'cancelada',
          canceladaEn: ahora,
          canceladaPorId: encargadoId,
          canceladaPorRol: 'encargado',
          motivoCancelacion: motivoVisible,   // lo que ve el estudiante en "Mis reservas"
          motivoCodigo,
          detalleCancelacion: detalle,
          cancelacionTardia: false            // sin penalidad
        }, { where: { id: reservaIds }, transaction: t });

        await EventoReserva.bulkCreate(
          reservaIds.map((reservaId) => ({ reservaId, tipo: 'cancelada', fecha: ahora, actor })),
          { transaction: t }
        );
      }
    });
    return await repository.findOne(espacioId);
  } catch (error) {
    console.log(error);
    return null;
  }
}

export default repository;
