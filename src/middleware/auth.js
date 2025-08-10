// src/middleware/auth.js
import { verifyJWT } from '../utils/jwt.js';

export const requireAuth = (opts = {}) => {
  return async (c, next) => {
    const header = c.req.header('Authorization') || '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : null;
    if (!token) return c.json({ error: 'Token no proporcionado' }, 401);
    const secret = c.env.JWT_SECRET;
    if (!secret) return c.json({ error: 'JWT_SECRET not configured' }, 500);
    const res = await verifyJWT(token, secret);
    if (!res.ok) {
      return c.json({ error: 'Token inválido', reason: res.reason }, 401);
    }
    c.set('jwt', res.payload);
    if (opts.role && res.payload.role !== opts.role) {
      return c.json({ error: 'Rol no autorizado' }, 403);
    }
    return next();
  };
};
