// src/routes/userAuth.js - public user auth (login) and register (admin required)
import { Hono } from 'hono';
import { signJWT, generateRefreshToken, hashToken } from '../utils/jwt.js';
import { prepare } from '../db.js';

const userAuth = new Hono();

async function hashPw(pw) {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(pw));
  return btoa(String.fromCharCode(...new Uint8Array(d)));
}

// user login
userAuth.post('/login', async (c) => {
  try {
    const { username, password } = await c.req.json();
    const row = await prepare(c, 'SELECT * FROM User WHERE username = ?').bind(username).first();
    if (!row) return c.json({ error: 'Usuario no encontrado' }, 404);
    const ok = (await hashPw(password)) === row.password;
    if (!ok) return c.json({ error: 'Contraseña incorrecta' }, 401);
    const payload = { sub: row.id_user, role: 'user', username: row.username };
    const access = await signJWT(payload, c.env.JWT_SECRET, { expiresIn: 60 * 15 });
    const refreshRaw = await generateRefreshToken();
    const refreshHash = await hashToken(refreshRaw);
    const expiresAt = Math.floor(Date.now() / 1000) + 60 * 60 * 24 * 30;
    await prepare(c, 'INSERT INTO RefreshToken (user_id, token_hash, expires_at, revoked, created_at) VALUES (?, ?, ?, ?, ?)').bind(row.id_user, refreshHash, expiresAt, 0, Math.floor(Date.now()/1000)).run();
    return c.json({ token: access, refresh_token: refreshRaw, user: { id_user: row.id_user, username: row.username } });
  } catch (err) {
    return c.json({ error: err.message }, 500);
  }
});

// user register (requires admin token) - keep minimal, actual check performed in index or via header
userAuth.post('/register', async (c) => {
  try {
    const { username, password } = await c.req.json();
    // require admin token to create user (bundle did this)
    const header = c.req.header('Authorization') || '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : null;
    if (!token) return c.json({ error: 'Token admin requerido para registrar usuarios' }, 401);
    const verify = await import('../utils/jwt.js').then(m => m.verifyJWT(token, c.env.JWT_SECRET));
    if (!verify.ok || verify.payload?.role !== 'admin') return c.json({ error: 'No autorizado' }, 403);

    const s = c.env.DB;
    if ((await prepare(c, 'SELECT id_user FROM User WHERE username = ?').bind(username).all()).results.length > 0) return c.json({ message: 'El usuario ya existe' }, 400);
    const hashed = await hashPw(password);
    await prepare(c, 'INSERT INTO User (username, password, active_user, map_type, show_notifications, theme, voice_enabled, nombres, apellidos, dni, placa_auto, correo_electronico, telefono, direccion) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)').bind(username, hashed, true, 'default', true, 'light', false, '', '', '', '', '', '', '').run();
    const idRow = (await prepare(c, 'SELECT id_user FROM User WHERE username = ?').bind(username).all()).results[0];
    return idRow ? c.json({ message: 'Usuario registrado exitosamente', user: { id_user: idRow.id_user, username, role: 'user' } }, 201) : c.json({ message: 'Error al obtener el ID del usuario' }, 500);
  } catch (err) {
    return c.json({ error: err.message }, 500);
  }
});

export default userAuth;
