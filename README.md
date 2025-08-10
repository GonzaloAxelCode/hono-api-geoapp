# API Reconstructa (Hono) — Cloudflare Workers

Proyecto reconstruido y reestructurado. Incluye Access JWT con exp/nbf/iat, refresh tokens rotativos y separación por archivos.

## Quick start

1. Instala dependencias:
```bash
npm install
```

2. Poner secret JWT_SECRET:
```bash
npx wrangler secret put JWT_SECRET
```

3. Crear la tabla RefreshToken en tu D1 (usa la UI o una migración):
```sql
CREATE TABLE IF NOT EXISTS RefreshToken (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  token_hash TEXT NOT NULL,
  expires_at INTEGER NOT NULL,
  revoked INTEGER DEFAULT 0,
  created_at INTEGER NOT NULL
);
```

4. Ejecutar en desarrollo:
```bash
npx wrangler dev
```

## Endpoints principales
- `POST /admin/login` — login admin (retorna `token` y `refresh_token`)
- `POST /admin/register` — crear admin (si ya existe un admin requiere token admin)
- `POST /user/login` — login usuario (retorna `token` y `refresh_token`)
- `POST /user/register` — crear usuario (requiere admin)
- `POST /auth/refresh` — intercambio/rotación de refresh token (retorna nuevo access + refresh)
- `POST /auth/revoke` — revocar refresh token o revocar por user (admin)
- Rutas CRUD `/trips/*`, `/users/*` (iguales a la versión anterior)

## Notas de seguridad
- **Usa un JWT_SECRET fuerte** guardado con `wrangler secret put JWT_SECRET`.
- Considera usar bcrypt para contraseñas (recomendado).
- Revisa y limita scopes y expiraciones según tu política.
