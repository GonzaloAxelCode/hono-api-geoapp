import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { requireAuth } from './middleware/auth.js';
import adminRouter from './routes/admin.js';
import authRouter from './routes/auth.js';
import tripsRouter from './routes/trips.js';
import userAuthRouter from './routes/userAuth.js';
import userRouter from './routes/users.js';

const app = new Hono();

// Simple CORS middleware applied globally
app.use(
	'*',
	cors({
		origin: '*',
		allowMethods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
		allowHeaders: ['Content-Type', 'Authorization'],
	})
);
// verify endpoints
app.get('/verify/admin', requireAuth({ role: 'admin' }), (c) => c.json({ message: 'Contenido protegido para administradores' }));
app.get('/verify/user', requireAuth({ role: 'user' }), (c) => c.json({ message: 'Contenido protegido para usuarios' }));

// Mount routers
app.route('/admin', adminRouter);
app.route('/user', userAuthRouter); // /user/login, /user/register (admin-protected)
app.route('/users', userRouter); // /users endpoints (list, get, update, status)
app.route('/trips', tripsRouter);
app.route('/auth', authRouter); // /auth/refresh, /auth/revoke

app.all('*', (c) => c.text('Not Found', 404));

export default app;
