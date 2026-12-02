// HU-4 · Reservas del estudiante (recurso /reservas).
// La operación del encargado (llegada, inasistencia, cancelar) está en /operacion (HU-5).
import express from 'express';
import controller from '../controllers/reservas.controller.js';

const router = express.Router();

router.get('/', controller.findAll);                 // GET   /reservas?usuarioId=1&estado=todos&desde=&hasta=&texto=
router.get('/validacion', controller.validacion);    // GET   /reservas/validacion?usuarioId=1&espacioId=2&bloqueId=5&fecha=2026-12-07
router.get('/uso-semanal', controller.usoSemanal);   // GET   /reservas/uso-semanal?usuarioId=1&fecha=2026-12-07
router.get('/:id', controller.findOne);              // GET   /reservas/RSV-2026-0473?usuarioId=1  (o /reservas/34) — va DESPUÉS de las anteriores
router.post('/', controller.create);                 // POST  /reservas
router.patch('/:id', controller.update);             // PATCH /reservas/34   { "estado": "cancelada", "usuarioId": 1, "motivo": "…" }

export default router;