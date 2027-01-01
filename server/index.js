import cors from 'cors';
import express from 'express';
import fs from 'node:fs';
import helmet from 'helmet';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DEFAULT_ADMIN_USERNAME, IS_VERCEL, PORT } from './config.js';
import { initDatabase, isTurso } from './db.js';
import authRoutes from './routes/auth.js';
import itemRoutes from './routes/items.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const app = express();
app.use(
  helmet({
    contentSecurityPolicy: false,
    crossOriginEmbedderPolicy: false,
  })
);
app.use(cors());
app.use(express.json({ limit: '5mb' }));

// Ensure database is initialized once per process / serverless cold start
let dbInitPromise = null;
export function ensureDbReady() {
  if (!dbInitPromise) {
    dbInitPromise = initDatabase().catch((err) => {
      dbInitPromise = null;
      throw err;
    });
  }
  return dbInitPromise;
}

app.use('/api', async (_req, _res, next) => {
  try {
    await ensureDbReady();
    next();
  } catch (err) {
    next(err);
  }
});

app.get('/api/health', (_req, res) => {
  res.json({
    status: 'ok',
    database: isTurso ? 'turso' : 'local-sqlite',
    service: 'SSTECHnologies Inventory & QR API',
  });
});

app.use('/api/auth', authRoutes);
app.use('/api', itemRoutes);

app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'API endpoint not found.' });
});

const distPath = path.join(__dirname, '..', 'dist');
if (!IS_VERCEL && fs.existsSync(distPath)) {
  app.use(express.static(distPath));
  app.get('/{*splat}', (_req, res) => {
    res.sendFile(path.join(distPath, 'index.html'));
  });
}

app.use((err, _req, res, _next) => {
  console.error('[API Error]', err.message);
  res.status(500).json({ error: 'An unexpected server error occurred.' });
});

// Only bind a port when running standalone (not in Vercel serverless)
if (!IS_VERCEL) {
  ensureDbReady()
    .then(() => {
      app.listen(PORT, () => {
        console.log(`SSTECHnologies API running on http://localhost:${PORT}`);
        console.log(`Database mode: ${isTurso ? 'Turso (libSQL cloud)' : 'Local SQLite'}`);
        console.log(`Default admin login: username "${DEFAULT_ADMIN_USERNAME}"`);
      });
    })
    .catch((err) => {
      console.error('[Startup Error] Failed to initialize database:', err);
      process.exit(1);
    });
}

export default app;
