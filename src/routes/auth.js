// src/routes/auth.js - refresh and revoke endpoints
import { Hono } from 'hono';
import { prepare } from '../db.js';
import { generateRefreshToken, hashToken, signJWT } from '../utils/jwt.js';
import { requireAuth } from '../middleware/auth.js';

const auth = new Hono();

// refresh: exchange refresh token for new access + rotated refresh
auth.post('/refresh', async (c) => {
  try {
    const { refresh_token } = await c.req.json();
    if (!refresh_token) return c.json({ error: 'refresh_token required' }, 400);
    const hashed = await hashToken(refresh_token);
    const row = await prepare(c, 'SELECT * FROM RefreshToken WHERE token_hash = ?').bind(hashed).first();
    if (!row) return c.json({ error: 'Invalid refresh token' }, 401);
    const now = Math.floor(Date.now() / 1000);
    if (row.revoked) return c.json({ error: 'Refresh token revoked' }, 401);
    if (row.expires_at <= now) return c.json({ error: 'Refresh token expired' }, 401);
    // find user or admin
    const user = await prepare(c, 'SELECT * FROM User WHERE id_user = ?').bind(row.user_id).first();
    const admin = user ? null : await prepare(c, 'SELECT * FROM Admin WHERE id_admin = ?').bind(row.user_id).first();
    if (!user && !admin) return c.json({ error: 'User not found for token' }, 401);
    const role = admin ? 'admin' : 'user';
    const subject = admin ? admin.id_admin : user.id_user;
    const username = admin ? admin.username : user.username;
    const payload = { sub: subject, role, username };
    // rotate refresh token
    const newRefreshRaw = await generateRefreshToken();
    const newHash = await hashToken(newRefreshRaw);
    const expiresAt = now + 60 * 60 * 24 * 30;
    await prepare(c, 'INSERT INTO RefreshToken (user_id, token_hash, expires_at, revoked, created_at) VALUES (?, ?, ?, ?, ?)').bind(subject, newHash, expiresAt, 0, now).run();
    // revoke old token
    await prepare(c, 'UPDATE RefreshToken SET revoked = 1 WHERE id = ?').bind(row.id).run();
    const access = await signJWT(payload, c.env.JWT_SECRET, { expiresIn: 60 * 15 });
    return c.json({ token: access, refresh_token: newRefreshRaw });
  } catch (err) {
    return c.json({ error: err.message }, 500);
  }
});

// revoke: revoke a refresh token or revoke all tokens for a user (admin)
auth.post('/revoke', async (c) => {
  try {
    const body = await c.req.json();
    // if refresh_token provided, revoke only that one
    if (body.refresh_token) {
      const h = await hashToken(body.refresh_token);
      const { changes } = await prepare(c, 'UPDATE RefreshToken SET revoked = 1 WHERE token_hash = ?').bind(h).run();
      return changes === 0 ? c.json({ success: false, message: 'Token not found' }) : c.json({ success: true, message: 'Token revoked' });
    }
    // otherwise must be admin and provide user_id to revoke all
    const header = c.req.header('Authorization') || '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : null;
    if (!token) return c.json({ error: 'Admin token required to revoke all for a user' }, 401);
    const verify = await import('../utils/jwt.js').then(m => m.verifyJWT(token, c.env.JWT_SECRET));
    if (!verify.ok || verify.payload?.role !== 'admin') return c.json({ error: 'Not authorized' }, 403);
    const { user_id } = body;
    if (!user_id) return c.json({ error: 'user_id required' }, 400);
    await prepare(c, 'UPDATE RefreshToken SET revoked = 1 WHERE user_id = ?').bind(user_id).run();
    return c.json({ success: true, message: 'All tokens revoked for user' });
  } catch (err) {
    return c.json({ error: err.message }, 500);
  }
});

export default auth;
