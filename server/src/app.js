import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import env from './config/env.js';
import healthRoutes from './routes/health.js';
import pollRoutes from './routes/polls.js';
import authRoutes from './routes/auth.js';
import { notFound, errorHandler } from './middleware/errorHandler.js';
import rateLimit from './middleware/rateLimit.js';

const app = express();

// Render (and most hosts) sit behind one proxy; trust it so req.ip is the real client
app.set('trust proxy', 1);
app.disable('x-powered-by');

app.use(helmet());
app.use(
  cors({
    origin(origin, cb) {
      // allow same-origin / tools without an Origin header (curl, health checks)
      if (!origin || env.isAllowedOrigin(origin)) return cb(null, true);
      // No CORS headers: the browser blocks the response, other clients are unaffected
      return cb(null, false);
    },
    credentials: true,
  })
);
app.use(express.json({ limit: '100kb' }));
if (!env.isTest) app.use(morgan(env.isProd ? 'combined' : 'dev'));

const FIFTEEN_MINUTES = 15 * 60_000;
app.use('/api', rateLimit({ name: 'Reads', windowMs: FIFTEEN_MINUTES, max: env.rateLimit.reads, methods: ['GET'] }));
app.use(
  '/api',
  rateLimit({ name: 'Writes', windowMs: FIFTEEN_MINUTES, max: env.rateLimit.writes, methods: ['POST', 'PATCH', 'PUT', 'DELETE'] })
);

app.get('/', (req, res) => res.json({ name: 'PollVote API', docs: '/api/health' }));
app.use('/api/health', healthRoutes);
app.use('/api/auth', authRoutes);
app.use('/api/polls', pollRoutes);

app.use(notFound);
app.use(errorHandler);

export default app;
