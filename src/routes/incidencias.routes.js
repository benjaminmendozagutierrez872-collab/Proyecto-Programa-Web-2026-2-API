import express from 'express';
import controller from '../controllers/incidencias.controller.js';

const router = express.Router();

router.get('/usuario/:id', controller.listarPorUsuario);
router.get('/', controller.listar);
router.post('/', controller.crear);
router.post('/:id/comentarios', controller.agregarComentario);
router.put('/:id/estado', controller.actualizarEstado);
router.get('/estudiantes/por-correo', controller.resolverEstudiantePorCorreo);
router.get('/espacios', controller.listarEspacios);

export default router;
