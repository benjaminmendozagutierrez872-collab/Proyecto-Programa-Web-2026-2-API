import crypto from 'node:crypto';

export const cifrarContrasena = (textoPlano) => {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(textoPlano, salt, 64).toString('hex');
  return `${salt}:${hash}`;
};

export const verificarContrasena = (textoPlano, hashGuardado) => {
  if (!hashGuardado || !hashGuardado.includes(':')) return false;

  const [salt, hashOriginalHex] = hashGuardado.split(':');
  const bufferCalculado = crypto.scryptSync(textoPlano, salt, 64);
  const bufferOriginal = Buffer.from(hashOriginalHex, 'hex');

  if (bufferOriginal.length !== bufferCalculado.length) return false;
  return crypto.timingSafeEqual(bufferOriginal, bufferCalculado);
};