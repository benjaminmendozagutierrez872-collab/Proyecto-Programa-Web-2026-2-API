import { Router } from 'express';
import controller from '../controllers/usuarios.controller.js';

const router = Router();

router.get('/sedes', controller.obtenerSedes);
router.post('/login', controller.login);
router.post('/', controller.registrar);

router.post('/recuperacion', controller.solicitarRecuperacion);
router.get('/recuperacion/:token', controller.verificarTokenRecuperacion);
router.put('/recuperacion/:token', controller.restablecerContrasena);

router.get('/:id', controller.obtenerPorId);
router.put('/:id', controller.actualizarPerfil);
router.put('/:id/contrasena', controller.cambiarContrasena);

export default router;