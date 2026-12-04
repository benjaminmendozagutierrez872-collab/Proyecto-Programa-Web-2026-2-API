import express from 'express';
import controller from '../controllers/espacios.controller.js';

const router = express.Router();

router.get('/', controller.findAll);                          // GET    /espacios?sedeId=1&tipo=sala&estado=disponible&texto=H
router.get('/:id', controller.findOne);                       // GET    /espacios/1
router.post('/', controller.create);                          // POST   /espacios
router.put('/:id', controller.update);                        // PUT    /espacios/1
router.put('/:id/equipamiento', controller.updateEquipamiento); // PUT  /espacios/1/equipamiento
router.put('/:id/horario', controller.updateHorario);         // PUT    /espacios/1/horario
router.put('/:id/estado', controller.updateEstado);           // PUT    /espacios/1/estado
router.delete('/:id', controller.remove);                     // DELETE /espacios/1  (baja lógica)

export default router;
