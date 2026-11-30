import express, { type ErrorRequestHandler, type Express } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { rateLimit } from 'express-rate-limit';
import { authMiddleware } from './core/middlewares/auth.middleware.js';
import { tenantMiddleware } from './core/middlewares/tenant.middleware.js';
import { auditMiddleware } from './core/middlewares/audit.middleware.js';
import salesRoutes from './modules/sales/sales.routes.js';
import { AppError } from './core/errors/app-error.js';
import { env } from './config/env.js';
import authRoutes from './modules/auth/auth.routes.js';
import inventoryRoutes from './modules/inventory/inventory.routes.js';
import contactsRoutes from './modules/contacts/contacts.routes.js';
import dashboardRoutes from './modules/dashboard/dashboard.routes.js';
import documentsRoutes from './modules/documents/documents.routes.js';
import setupRoutes from './modules/setup/setup.routes.js';
import exportRoutes from './modules/exports/export.routes.js';
import purchasesRoutes from './modules/purchases/purchases.routes.js';
import financeRoutes from './modules/finance/finance.routes.js';
import projectsRoutes from './modules/projects/projects.routes.js';
import teamRoutes from './modules/team/team.routes.js';
import activityRoutes from './modules/activity/activity.routes.js';
import unidadesRoutes from './modules/unidades/unidades.routes.js';
import apuRoutes from './modules/apu/apu.routes.js';
import almacenesRoutes from './modules/almacenes/almacenes.routes.js';

export function createApp(): Express {
  const app = express();

  app.set('trust proxy', env.TRUST_PROXY_HOPS);
  app.use(helmet());

  app.use(cors({
    origin(origin, callback) {
      if (!origin || env.CORS_ORIGINS.includes(origin)) return callback(null, true);
      callback(new AppError(403, 'Origen no permitido por CORS'));
    }
  }));
  const limitOptions = {
    windowMs: env.RATE_LIMIT_WINDOW_MS,
    standardHeaders: 'draft-8' as const,
    legacyHeaders: false,
    message: { success: false, error: 'Demasiadas solicitudes. Inténtalo de nuevo más tarde.' }
  };
  app.use(rateLimit({ ...limitOptions, limit: env.RATE_LIMIT_MAX, identifier: 'api' }));
  app.use('/api/auth', rateLimit({ ...limitOptions, limit: env.AUTH_RATE_LIMIT_MAX, identifier: 'auth' }));
  app.use(express.json({ limit: '1mb' }));

  // Endpoint de salud del sistema
  app.get('/health', (_req, res) => {
    res.json({
      success: true,
      data: {
        status: 'ok',
        service: 'erp-backend',
        timestamp: new Date().toISOString()
      }
    });
  });

  // Los documentos usan enlaces firmados, breves y de un solo recurso.
  app.use('/api/documents', documentsRoutes);

  function mountModule(path: string, router: express.Router) {
    app.use(path, authMiddleware, tenantMiddleware, auditMiddleware, router);
  }

  mountModule('/api/auth', authRoutes);
  mountModule('/api/sales', salesRoutes);
  mountModule('/api/inventory', inventoryRoutes);
  mountModule('/api/contacts', contactsRoutes);
  mountModule('/api/dashboard', dashboardRoutes);
  mountModule('/api/setup', setupRoutes);
  mountModule('/api/exports', exportRoutes);
  mountModule('/api/purchases', purchasesRoutes);
  mountModule('/api/finance', financeRoutes);
  mountModule('/api/projects', projectsRoutes);
  mountModule('/api/team', teamRoutes);
  mountModule('/api/activity', activityRoutes);
  mountModule('/api/unidades', unidadesRoutes);
  mountModule('/api/apu', apuRoutes);
  mountModule('/api/almacenes', almacenesRoutes);

  // Manejador global centralizado de errores
  const errorHandler: ErrorRequestHandler = (error, _req, res, _next) => {
    if (error?.type === 'entity.too.large') {
      res.status(413).json({ success: false, error: 'El cuerpo JSON supera el límite de 1 MiB.' });
      return;
    }
    if (error instanceof AppError) {
      res.status(error.statusCode).json({
        success: false,
        error: error.message,
        details: error.details
      });
      return;
    }

    // Manejo de errores no capturados
    console.error('[Unhandled Error]:', error);
    res.status(500).json({
      success: false,
      error: env.NODE_ENV === 'production' ? 'Error interno del servidor' : error instanceof Error ? error.message : 'Error interno del servidor'
    });
  };

  app.use(errorHandler);
  return app;
}

