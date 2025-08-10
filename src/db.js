// src/db.js - small helpers for D1
export function prepare(c, sql) {
  return c.env.DB.prepare(sql);
}

export async function first(c, sql, ...binds) {
  const r = await prepare(c, sql).bind(...binds).first();
  return r;
}

export async function all(c, sql, ...binds) {
  const r = await prepare(c, sql).bind(...binds).all();
  return r.results || [];
}
