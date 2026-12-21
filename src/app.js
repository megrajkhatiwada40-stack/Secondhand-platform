import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import morgan from 'morgan';
import swaggerUi from 'swagger-ui-express';
import env from './config/env.js';
import prisma from './config/prisma.js';
import { swaggerSpec } from './config/swagger.js';
import { requestContext } from './middleware/requestContext.js';
import { apiLimiter } from './middleware/rateLimit.js';
import { notFoundHandler, errorHandler } from './middleware/error.js';
import routes from './routes/index.js';
import { createSandboxPageRouter } from './payments/sandboxPage.js';
import ApiError from './utils/ApiError.js';

export function createApp() {
  const app = express();
  const prefix = env.API_PREFIX.replace(/\/+$/, '');

  app.set('trust proxy', 1);
  app.disable('x-powered-by');

  app.use(requestContext);

  app.use(
    helmet({
      contentSecurityPolicy: false,
      crossOriginEmbedderPolicy: false,
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    })
  );

  const corsMiddleware = cors({
    origin(origin, callback) {
      if (!origin) return callback(null, true);
      if (env.corsOrigins.includes('*') || env.corsOrigins.includes(origin)) {
        return callback(null, true);
      }
      return callback(
        new ApiError(403, 'Origin is not allowed by CORS', { code: 'CORS_NOT_ALLOWED' })
      );
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: [
      'Content-Type',
      'Authorization',
      'Idempotency-Key',
      'X-Request-Id',
      'X-Webhook-Signature',
    ],
    exposedHeaders: ['X-Request-Id'],
  });

  app.use((req, res, next) => {
    const isSandboxPage =
      env.PAYMENT_PROVIDER === 'sandbox' && (req.path === '/pay' || req.path.startsWith('/pay/'));
    if (isSandboxPage) return next();
    return corsMiddleware(req, res, next);
  });

  app.use(cookieParser());

  app.use(
    express.json({
      limit: '1mb',
      verify: (req, res, buf) => {
        if (buf && buf.length) req.rawBody = Buffer.from(buf);
      },
    })
  );
  app.use(express.urlencoded({ extended: false, limit: '1mb' }));

  if (!env.isTest) {
    app.use(morgan(env.isProduction ? 'combined' : 'dev'));
  }

  app.get('/health', async (req, res) => {
    let database = 'up';
    try {
      await prisma.$queryRaw`SELECT 1`;
    } catch {
      database = 'down';
    }
    if (database === 'down') {
      return res.status(503).json({
        success: false,
        message: 'Service unavailable',
        code: 'DATABASE_UNAVAILABLE',
        requestId: req.id,
      });
    }
    return res.json({
      success: true,
      message: 'OK',
      data: { status: 'ok', database, timestamp: new Date().toISOString() },
      requestId: req.id,
    });
  });

  app.use(prefix, apiLimiter);
  app.use(prefix, routes);

  if (env.PAYMENT_PROVIDER === 'sandbox') {
    app.use('/pay', createSandboxPageRouter());
  }

  app.use('/docs', swaggerUi.serve, swaggerUi.setup(swaggerSpec, { customSiteTitle: 'Hamro Naya Bazar API' }));
  app.get('/openapi.json', (req, res) => res.json(swaggerSpec));

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

export default createApp;
