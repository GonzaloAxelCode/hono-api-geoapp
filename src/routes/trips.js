// src/routes/trips.js
import { Hono } from 'hono';
import { prepare } from '../db.js';
import { requireAuth } from '../middleware/auth.js';

const trips = new Hono();

// insert trip
trips.post('/insert', requireAuth(), async (c) => {
  const body = await c.req.json();
  const { date_created, lapCompleted, mode, name_ruta, num_vueltas, starttime, state_trip, id_user } = body;
  try {
    const dup = await prepare(c, "SELECT 1 FROM Trip WHERE state_trip IN ('RUN', 'PENDING') AND id_user = ?").bind(id_user).all();
    if (dup.results.length > 0) return c.json({ success: true, message: 'Ya existe una ruta en ejecución o pendiente.' }, 200);
    const insert = await prepare(c, `
      INSERT INTO Trip (
        date_created, lapCompleted, mode, name_ruta, num_vueltas, starttime, state_trip, id_user
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).bind((date_created?.split?.('T')?.[0] ?? date_created) + 'T09:18:24.2830000000', lapCompleted, mode, name_ruta, num_vueltas, starttime, state_trip, id_user).run();
    const last = await prepare(c, 'SELECT last_insert_rowid() as id').all();
    return c.json({ success: true, message: 'Trip data inserted successfully', trip_id: last.results[0].id });
  } catch (err) {
    return c.json({ success: false, message: 'Error while inserting trip data', error: err.message });
  }
});

// get all trips
trips.get('/', requireAuth(), async (c) => {
  try {
    const all = await prepare(c, 'SELECT * FROM Trip ORDER BY date_created DESC').all();
    return c.json({ success: true, message: 'Trips retrieved successfully', trips: all.results || [] });
  } catch (err) {
    return c.json({ success: false, message: 'Error while retrieving trips', error: err.message });
  }
});

// current trip for user
trips.get('/current/:iduser', requireAuth(), async (c) => {
  const iduser = c.req.param('iduser');
  if (!iduser) return c.json({ success: false, message: 'User ID is required' });
  try {
    const q = await prepare(c, `
      SELECT * FROM Trip
      WHERE id_user = ? AND (state_trip = 'RUN' OR state_trip = 'PENDING')
      ORDER BY date_created DESC
      LIMIT 1
    `).bind(iduser).all();
    const s = q.results[0];
    if (!s) return c.json({ success: true, message: 'No current trip found for this user', trip: [{ state_trip: 'NEVER', markingtime: [], fulltramo: [] }] });
    const nid = s.id_trip;
    const marcas = (await prepare(c, 'SELECT * FROM Marca WHERE id_trip = ?').bind(nid).all()).results || [];
    const tramos = (await prepare(c, 'SELECT * FROM Tramo WHERE id_trip = ?').bind(nid).all()).results || [];
    const u = { ...s, markingtime: marcas, fulltramo: tramos };
    return c.json({ success: true, message: 'Current trip retrieved successfully', trip: [u] });
  } catch (err) {
    return c.json({ success: false, message: 'Error while retrieving current trip', error: err.message });
  }
});

// all trips for user
trips.get('/:iduser', requireAuth(), async (c) => {
  const iduser = c.req.param('iduser');
  if (!iduser) return c.json({ success: false, message: 'User ID is required' });
  try {
    const q = await prepare(c, 'SELECT * FROM Trip WHERE id_user = ? ORDER BY date_created ASC').bind(iduser).all();
    const rows = q.results || [];
    const out = [];
    for (const row of rows) {
      const idt = row.id_trip;
      const marcas = (await prepare(c, 'SELECT * FROM Marca WHERE id_trip = ? ORDER BY hora_marca_formated ASC').bind(idt).all()).results || [];
      const tramos = (await prepare(c, 'SELECT * FROM Tramo WHERE id_trip = ?').bind(idt).all()).results || [];
      out.push({ ...row, markingtime: marcas, fulltramo: tramos });
    }
    return c.json({ success: true, message: 'Trips retrieved successfully', trips: out });
  } catch (err) {
    return c.json({ success: false, message: 'Error while retrieving trips', error: err.message });
  }
});

// update trip state
trips.put('/:id', requireAuth(), async (c) => {
  const id = c.req.param('id');
  const { state_trip } = await c.req.json();
  if (!id) return c.json({ success: false, message: 'Trip ID is required' });
  try {
    const { changes } = await prepare(c, 'UPDATE Trip SET state_trip = ? WHERE id_trip = ?').bind(state_trip, id).run();
    return changes === 0 ? c.json({ success: false, message: 'Trip not found or no changes made' }) : c.json({ success: true, message: 'Trip updated successfully' });
  } catch (err) {
    return c.json({ success: false, message: 'Error while updating trip', error: err.message });
  }
});

// delete trip
trips.delete('/:id', requireAuth(), async (c) => {
  const id = c.req.param('id');
  if (!id) return c.json({ success: false, message: 'Trip ID is required' });
  try {
    await prepare(c, 'DELETE FROM Marca WHERE id_trip = ?').bind(id).run();
    await prepare(c, 'DELETE FROM Tramo WHERE id_trip = ?').bind(id).run();
    const { changes } = await prepare(c, 'DELETE FROM Trip WHERE id_trip = ?').bind(id).run();
    return changes === 0 ? c.json({ success: false, message: 'Trip not found or already deleted' }) : c.json({ success: true, message: 'Trip deleted successfully' });
  } catch (err) {
    return c.json({ success: false, message: 'Error while deleting trip', error: err.message });
  }
});

// add marking
trips.post('/addmarking', requireAuth(), async (c) => {
  const body = await c.req.json();
  const {
    id_trip, diferencia_tiempo, hora_marca, hora_marca_formated, state,
    center_origen_lat, center_origen_lon, center_destino_lat, center_destino_lon,
    nombre_destino_ubicacion, nombre_origen_ubicacion, tiempo_demora_establecido,
    hora_inicio_establecido, hora_inicio_establecido_str, hora_termino_establecido,
    hora_termino_establecido_str, isEnd, isLapFinish, laps, id_tramo
  } = body;
  if (!id_trip) return c.json({ success: false, message: 'Trip ID is required' });
  try {
    const res = await prepare(c, `
      INSERT INTO Marca (
        id_trip, diferencia_tiempo, hora_marca, hora_marca_formated, state,
        center_origen_lat, center_origen_lon, center_destino_lat, center_destino_lon,
        nombre_destino_ubicacion, nombre_origen_ubicacion, tiempo_demora_establecido,
        hora_inicio_establecido, hora_inicio_establecido_str, hora_termino_establecido,
        hora_termino_establecido_str, isEnd, isLapFinish, laps, id_tramo
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).bind(id_trip, diferencia_tiempo, hora_marca, hora_marca_formated, state,
      center_origen_lat, center_origen_lon, center_destino_lat, center_destino_lon,
      nombre_destino_ubicacion, nombre_origen_ubicacion, tiempo_demora_establecido,
      hora_inicio_establecido, hora_inicio_establecido_str, hora_termino_establecido,
      hora_termino_establecido_str, isEnd, isLapFinish, laps, id_tramo).run();
    return res.changes === 0 ? c.json({ success: false, message: 'Failed to add new marking' }) : c.json({ success: true, message: 'New marking added successfully' });
  } catch (err) {
    return c.json({ success: false, message: 'Error while adding new marking', error: err.message });
  }
});

// add tramo
trips.post('/addtramo', requireAuth(), async (c) => {
  const body = await c.req.json();
  const { id_trip, hora_inicio_establecido, hora_inicio_establecido_str, hora_termino_establecido, hora_termino_establecido_str, isEnd, isLapFinish, laps, center_origen_lat, center_origen_lon, center_destino_lat, center_destino_lon, nombre_destino_ubicacion, nombre_origen_ubicacion, tiempo_demora_establecido } = body;
  if (!id_trip) return c.json({ success: false, message: 'Trip ID is required' });
  try {
    const res = await prepare(c, `
      INSERT INTO Tramo (
        id_trip, hora_inicio_establecido, hora_inicio_establecido_str, hora_termino_establecido, hora_termino_establecido_str,
        isEnd, isLapFinish, laps, center_origen_lat, center_origen_lon, center_destino_lat, center_destino_lon,
        nombre_destino_ubicacion, nombre_origen_ubicacion, tiempo_demora_establecido
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).bind(id_trip, hora_inicio_establecido, hora_inicio_establecido_str, hora_termino_establecido, hora_termino_establecido_str, isEnd, isLapFinish, laps, center_origen_lat, center_origen_lon, center_destino_lat, center_destino_lon, nombre_destino_ubicacion, nombre_origen_ubicacion, tiempo_demora_establecido).run();
    return res.changes === 0 ? c.json({ success: false, message: 'Failed to add new tramo' }) : c.json({ success: true, message: 'New tramo added successfully' });
  } catch (err) {
    return c.json({ success: false, message: 'Error while adding new tramo', error: err.message });
  }
});

// add multiple tramos
trips.post('/addalltramos', requireAuth(), async (c) => {
  const { id_trip, tramos } = await c.req.json();
  if (!id_trip || !tramos || !Array.isArray(tramos)) return c.json({ success: false, message: 'Valid id_trip and array of tramos are required' });
  try {
    const stmt = prepare(c, `
      INSERT INTO Tramo (
        id_trip, hora_inicio_establecido, hora_inicio_establecido_str, hora_termino_establecido, hora_termino_establecido_str,
        isEnd, isLapFinish, laps, center_origen_lat, center_origen_lon, center_destino_lat, center_destino_lon,
        nombre_destino_ubicacion, nombre_origen_ubicacion, tiempo_demora_establecido
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const n of tramos) {
      await stmt.bind(
        id_trip,
        n.hora_inicio_establecido,
        n.hora_inicio_establecido_str,
        n.hora_termino_establecido,
        n.hora_termino_establecido_str,
        n.isEnd,
        n.isLapFinish,
        n.laps,
        n.center_origen_lat,
        n.center_origen_lon,
        n.center_destino_lat,
        n.center_destino_lon,
        n.nombre_destino_ubicacion,
        n.nombre_origen_ubicacion,
        n.tiempo_demora_establecido
      ).run();
    }
    return c.json({ success: true, message: 'Tramos added successfully' });
  } catch (err) {
    return c.json({ success: false, message: 'Error while adding tramos', error: err.message });
  }
});

export default trips;
