// src/routes/users.js - management endpoints under /users/*
import { Hono } from 'hono';
import { prepare } from '../db.js';
import { requireAuth } from '../middleware/auth.js';

const userRouter = new Hono();

// list users (admin)
userRouter.get('/', requireAuth({ role: 'admin' }), async (c) => {
  try {
    const t = await prepare(c, 'SELECT * FROM User').all();
    return c.json({ success: true, message: 'Users retrieved successfully', users: t.results });
  } catch (err) {
    return c.json({ success: false, message: 'Error while retrieving users', error: err.message });
  }
});

// get user by id (admin or the user themself)
userRouter.get('/:id', requireAuth(), async (c) => {
  try {
    const id = c.req.param('id');
    if (!id) return c.json({ success: false, message: 'User ID is required' });
    const r = await prepare(c, 'SELECT * FROM User WHERE id_user = ?').bind(id).first();
    return r ? c.json({ success: true, message: 'User retrieved successfully', user: r }) : c.json({ success: true, message: 'User not found', user: null });
  } catch (err) {
    return c.json({ success: false, message: 'Error while retrieving user', error: err.message });
  }
});

// update user (admin)
userRouter.put('/:id', requireAuth({ role: 'admin' }), async (c) => {
  try {
    const id = c.req.param('id');
    const body = await c.req.json();
    const {
      active_user, map_type, show_notifications, username, theme, voice_enabled,
      nombres, apellidos, dni, placa_auto, correo_electronico, telefono, direccion
    } = body;
    if (!id || active_user === undefined || map_type === undefined || show_notifications === undefined || username === undefined || theme === undefined || voice_enabled === undefined || nombres === undefined || apellidos === undefined || dni === undefined || placa_auto === undefined || correo_electronico === undefined || telefono === undefined || direccion === undefined) {
      return c.json({ success: false, message: 'All fields are required' });
    }
    const res = await prepare(c, `
      UPDATE User SET
        active_user = ?, map_type = ?, show_notifications = ?, username = ?, theme = ?, voice_enabled = ?,
        nombres = ?, apellidos = ?, dni = ?, placa_auto = ?, correo_electronico = ?, telefono = ?, direccion = ?
      WHERE id_user = ?
    `).bind(active_user, map_type, show_notifications, username, theme, voice_enabled, nombres, apellidos, dni, placa_auto, correo_electronico, telefono, direccion, id).run();
    return res.changes === 0 ? c.json({ success: false, message: 'User not found or no changes made' }) : c.json({ success: true, message: 'User updated successfully' });
  } catch (err) {
    return c.json({ success: false, message: 'Error while updating user', error: err.message });
  }
});

// change status (admin)
userRouter.post('/:id/status', requireAuth({ role: 'admin' }), async (c) => {
  try {
    const id = c.req.param('id');
    const { active_user } = await c.req.json();
    if (!id || active_user === undefined) return c.json({ success: false, message: 'User ID and active_user status are required' });
    const { changes } = await prepare(c, 'UPDATE User SET active_user = ? WHERE id_user = ?').bind(active_user, id).run();
    return changes === 0 ? c.json({ success: false, message: 'User not found or no changes made' }) : c.json({ success: true, message: 'User status updated successfully' });
  } catch (err) {
    return c.json({ success: false, message: 'Error while updating user status', error: err.message });
  }
});

export default userRouter;
