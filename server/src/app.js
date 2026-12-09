import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import env from './config/env.js';
import healthRoutes from './routes/health.js';
import pollRoutes from './routes/polls.js';
import authRoutes from './routes/auth.js';
import { notFound, errorHandler } from './middleware/errorHandler.js';

const app = express();

app.use(helmet());
app.use(
  cors({
    origin(origin, cb) {
      // allow same-origin / tools without an Origin header (curl, health checks)
      if (!origin || env.clientOrigins.includes(origin)) return cb(null, true);
      return cb(new Error(`Origin ${origin} not allowed by CORS`));
    },
    credentials: true,
  })
);
app.use(express.json({ limit: '100kb' }));
app.use(morgan(env.isProd ? 'combined' : 'dev'));

app.get('/', (req, res) => res.json({ name: 'PollVote API', docs: '/api/health' }));
app.use('/api/health', healthRoutes);
app.use('/api/auth', authRoutes);
app.use('/api/polls', pollRoutes);

app.use(notFound);
app.use(errorHandler);

export default app;
