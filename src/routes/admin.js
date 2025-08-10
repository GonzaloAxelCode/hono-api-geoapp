// src/routes/admin.js
import { Hono } from 'hono';
import { signJWT, generateRefreshToken, hashToken } from '../utils/jwt.js';
import { prepare } from '../db.js';

const adminRouter = new Hono();

async function hashPw(pw) {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(pw));
  return btoa(String.fromCharCode(...new Uint8Array(d)));
}

// admin login
adminRouter.post('/login', async (c) => {
  try {
    const { username, password } = await c.req.json();
    const row = await prepare(c, 'SELECT * FROM Admin WHERE username = ?').bind(username).first();
    if (!row) return c.json({ error: 'Usuario no encontrado' }, 404);
    const ok = (await hashPw(password)) === row.password;
    if (!ok) return c.json({ error: 'Contraseña incorrecta' }, 401);
    const payload = { sub: row.id_admin, role: 'admin', username: row.username };
    const access = await signJWT(payload, c.env.JWT_SECRET, { expiresIn: 60 * 15 });
    const refreshRaw = await generateRefreshToken();
    const refreshHash = await hashToken(refreshRaw);
    const expiresAt = Math.floor(Date.now() / 1000) + 60 * 60 * 24 * 30;
    await prepare(c, 'INSERT INTO RefreshToken (user_id, token_hash, expires_at, revoked, created_at) VALUES (?, ?, ?, ?, ?)').bind(row.id_admin, refreshHash, expiresAt, 0, Math.floor(Date.now()/1000)).run();
    return c.json({ token: access, refresh_token: refreshRaw, admin: { id_admin: row.id_admin, username: row.username } });
  } catch (err) {
    return c.json({ error: err.message }, 500);
  }
});

// admin register - if no admin exists allow public creation, else require admin token (handled in index or via header)
adminRouter.post('/register', async (c) => {
  try {
    const { username, password } = await c.req.json();
    // check if any admin exists
    const any = (await prepare(c, 'SELECT id_admin FROM Admin LIMIT 1').all()).results;
    if (any && any.length > 0) {
      // must be performed by an admin token
      const header = c.req.header('Authorization') || '';
      const token = header.startsWith('Bearer ') ? header.slice(7) : null;
      if (!token) return c.json({ error: 'Token admin requerido para crear administradores' }, 401);
      // verify token
      const verify = await import('../utils/jwt.js').then(m => m.verifyJWT(token, c.env.JWT_SECRET));
      if (!verify.ok || verify.payload?.role !== 'admin') return c.json({ error: 'No autorizado' }, 403);
    }
    // create admin
    if ((await prepare(c, 'SELECT id_admin FROM Admin WHERE username = ?').bind(username).all()).results.length > 0) {
      return c.json({ message: 'El usuario ya existe' }, 400);
    }
    const hashed = await hashPw(password);
    await prepare(c, 'INSERT INTO Admin (username, password) VALUES (?, ?)').bind(username, hashed).run();
    const idRow = (await prepare(c, 'SELECT id_admin FROM Admin WHERE username = ?').bind(username).all()).results[0];
    return idRow ? c.json({ message: 'Usuario registrado exitosamente', user: { id_admin: idRow.id_admin, username } }, 201) : c.json({ message: 'Error al obtener el ID del usuario' }, 500);
  } catch (err) {
    return c.json({ error: err.message }, 500);
  }
});

export default adminRouter;
