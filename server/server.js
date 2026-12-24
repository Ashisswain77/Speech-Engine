import { fileURLToPath } from 'node:url';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import { config } from './config/env.js';
import apiRouter from './routes/index.js';
import notFound from './middleware/notFound.middleware.js';
import errorHandler from './middleware/error.middleware.js';
import { globalApiLimiter } from './middleware/rateLimit.middleware.js';
import { testConnection, pool } from './config/db.js';

const app = express();

// Trust only explicitly configured reverse proxy addresses.
app.set('trust proxy', config.trustProxy);

// Security headers (X-Content-Type-Options, X-Frame-Options, HSTS, etc.)
app.use(helmet());

// CORS response headers alone do not block state changes.
app.use('/api', (req, res, next) => {
  res.set('Cache-Control', 'private, no-store');
  const origin = req.get('Origin');
  if (origin && !config.corsOrigins.includes(origin)) {
    return res.status(403).json({ success: false, message: 'Origin not allowed.' });
  }
  next();
});
app.use(
  cors({
    origin: config.corsOrigins,
    credentials: true,
  })
);

// Allow room for 5,000 JSON-escaped characters.
app.use('/api', globalApiLimiter);
app.use(express.json({ limit: '32kb' }));

// Parse HTTP cookies (used for httpOnly JWT authentication)
app.use(cookieParser());

// Mount modular API routes under /api
app.use('/api', apiRouter);

// Catch-all 404 handler for unknown routes
app.use(notFound);

// Centralized error handling middleware
app.use(errorHandler);

// Start HTTP server when executed directly
if (process.argv[1] && process.argv[1] === fileURLToPath(import.meta.url)) {
  const server = app.listen(config.port, config.host, async () => {
    console.log(`SpeechEngine API running on port ${config.port}`);
    if (config.databaseUrl) {
      try {
        await testConnection();
        console.log('PostgreSQL connected.');
      } catch (err) {
        console.error('Database connection check failed.', err.code);
      }
    }
  });

  // Drain active HTTP requests before closing their database pool.
  const handleShutdown = () => {
    server.close(async () => {
      await pool?.end();
    });
  };

  process.once('SIGTERM', handleShutdown);
  process.once('SIGINT', handleShutdown);
}

export default app;
