import express from 'express';
import controller from '../controllers/bloquesHorarios.controller.js';

const router = express.Router();

router.get('/', controller.findAll);       // GET /bloques-horarios   (ordenados por hora)
router.get('/:id', controller.findOne);    // GET /bloques-horarios/2

export default router;
