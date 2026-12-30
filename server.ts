import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { env } from './server/config/env.ts';
import { applyStartupMigrations, initDatabase, seedReferenceCatalog } from './server/db/sqliteDb.ts';
import { connectMongoIfConfigured, isMongoConnected } from './server/models/mongooseSchemas.ts';
import {
  dropRemovedMongoCollections,
  getMongoCollectionCounts,
  hydrateSqliteFromMongoIfPresent,
  pushAllTablesToMongo,
  scheduleMongoSync,
} from './server/db/mongoSync.ts';
import { verifySameOriginForCookieAuth } from './server/middleware/auth.ts';
import { authRouter, usersRouter } from './server/routes/authAndUsers.ts';
import {
  appointmentsRouter,
  trainersRouter,
} from './server/routes/trainersAndAppointments.ts';
import {
  dietRouter,
  exercisesRouter,
  progressRouter,
  workoutsRouter,
} from './server/routes/fitnessModules.ts';
import {
  adminRouter,
  attendanceRouter,
  dashboardsRouter,
  notificationsRouter,
  uploadsRouter,
} from './server/routes/operationsAndAdmin.ts';

let mongoErrorReason = '';

async function startServer() {
  initDatabase();
  if (env.mongoUri) {
    try {
      await connectMongoIfConfigured(env.mongoUri);
      mongoErrorReason = '';
      console.log('Connected to MongoDB via Mongoose.');
      // Drop removed membership/payment collections in Atlas, then hydrate and sync remaining tables
      const dropped = await dropRemovedMongoCollections();
      if (dropped.length > 0) {
        console.log(`Dropped removed MongoDB collections: ${dropped.join(', ')}`);
      }
      const restored = await hydrateSqliteFromMongoIfPresent();
      applyStartupMigrations();
      seedReferenceCatalog();
      const counts = await pushAllTablesToMongo();
      console.log(
        `MongoDB Atlas synced (restored ${restored} docs; collections active: ${Object.keys(counts).length}).`
      );
    } catch (err) {
      const raw = err instanceof Error ? `${err.name}: ${err.message}` : String(err);
      mongoErrorReason = raw
        .replace(/mongodb(\+srv)?:\/\/[^\s'"]+/gi, 'mongodb://***')
        .slice(0, 180);
      console.warn(
        'MONGODB_URI connection failed; continuing with local SQLite persistence:',
        mongoErrorReason
      );
    }
  }

  const app = express();
  app.set('trust proxy', 1);

  app.use(
    helmet({
      contentSecurityPolicy: false,
      crossOriginEmbedderPolicy: false,
      frameguard: false,
    })
  );

  // Strict origin reflection only for configured APP_URL or same-origin requests
  app.use(
    cors({
      origin(origin, callback) {
        if (!origin) return callback(null, true);
        if (env.appUrl && origin === env.appUrl) return callback(null, true);
        try {
          const parsed = new URL(origin);
          if (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1') {
            return callback(null, true);
          }
          if (parsed.hostname.endsWith('.run.app')) {
            return callback(null, true);
          }
        } catch {
          return callback(null, false);
        }
        return callback(null, false);
      },
      credentials: true,
    })
  );

  app.use(express.json({ limit: '2mb' }));
  app.use(express.urlencoded({ extended: true, limit: '2mb' }));

  const apiLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: 300,
    standardHeaders: true,
    legacyHeaders: false,
  });

  app.use('/api', apiLimiter, verifySameOriginForCookieAuth);

  // Sync all successful API mutations straight to MongoDB Atlas
  app.use('/api', (req, res, next) => {
    const method = req.method.toUpperCase();
    if (method === 'POST' || method === 'PUT' || method === 'PATCH' || method === 'DELETE') {
      res.on('finish', () => {
        if (res.statusCode < 400) {
          scheduleMongoSync();
        }
      });
    }
    next();
  });

  app.get('/api/health', async (_req, res) => {
    const mongoCounts = isMongoConnected() ? await getMongoCollectionCounts().catch(() => ({})) : {};
    res.json({
      status: 'ok',
      service: 'fittrack-api',
      mongoConfigured: Boolean(env.mongoUri),
      mongoConnected: isMongoConnected(),
      ...(isMongoConnected() ? { mongoCollections: mongoCounts } : {}),
      ...(mongoErrorReason ? { mongoError: mongoErrorReason } : {}),
    });
  });

  app.use('/api/auth', authRouter);
  app.use('/api/users', usersRouter);
  app.use('/api/trainers', trainersRouter);
  app.use('/api/appointments', appointmentsRouter);
  app.use('/api/exercises', exercisesRouter);
  app.use('/api/workouts', workoutsRouter);
  app.use('/api/progress', progressRouter);
  app.use('/api/diet', dietRouter);
  app.use('/api/attendance', attendanceRouter);
  app.use('/api/notifications', notificationsRouter);
  app.use('/api/admin', adminRouter);
  app.use('/api/dashboards', dashboardsRouter);
  app.use('/api/uploads', uploadsRouter);

  app.use('/api/*', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  // Vite dev middleware in development, static dist in production
  const distDir = path.resolve(process.cwd(), 'dist');
  if (!env.isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else if (fs.existsSync(distDir)) {
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  // Centralized error handler — never leak internal stack traces
  app.use(
    (
      err: Error & { statusCode?: number; code?: string },
      _req: express.Request,
      res: express.Response,
      _next: express.NextFunction
    ) => {
      const status = err.statusCode && err.statusCode >= 400 && err.statusCode < 600 ? err.statusCode : 500;
      if (status >= 500) {
        console.error('Server error:', err.message);
      }
      res.status(status).json({
        error: err.message || 'An unexpected server error occurred.',
        ...(err.code ? { code: err.code } : {}),
      });
    }
  );

  app.listen(env.port, '0.0.0.0', () => {
    console.log(`FitTrack full-stack server running on http://localhost:${env.port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start FitTrack server:', err);
  process.exit(1);
});
