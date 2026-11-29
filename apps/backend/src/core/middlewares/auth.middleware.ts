import type { RequestHandler } from 'express';
import jwt from 'jsonwebtoken';
import { isObjectIdOrHexString } from 'mongoose';
import { UserModel } from '../../modules/auth/user.model.js';
import { env } from '../../config/env.js';
import { AppError } from '../errors/app-error.js';

export const authMiddleware: RequestHandler = async (req, res, next) => {
  const publicPaths = [
    '/health',
    '/api/auth/login',
    '/api/auth/register',
    '/api/auth/verify-email',
    '/api/auth/resend-verification'
  ];
  if (publicPaths.includes(req.baseUrl + req.path)) return next();

  const authHeader = req.header('authorization');
  const token = authHeader?.replace(/^Bearer\s+/i, '');

  if (!token) {
    res.status(401).json({
      success: false,
      error: 'Autenticación requerida. Proporcione un token Bearer válido.'
    });
    return;
  }

  let payload: jwt.JwtPayload | string;
  try {
    payload = jwt.verify(token, env.JWT_SECRET, { algorithms: ['HS256'] });
  } catch {
    res.status(401).json({ success: false, error: 'Token inválido o expirado.' });
    return;
  }
  if (typeof payload === 'string' || payload.scope !== undefined || !isObjectIdOrHexString(payload.sub)
    || typeof payload.tenantId !== 'string' || !payload.tenantId) {
    res.status(401).json({ success: false, error: 'Token de sesión inválido.' });
    return;
  }

  try {
    const user = await UserModel.findOne({ _id: payload.sub, tenantId: payload.tenantId, isActive: true })
      .select('_id roles').lean();
    if (!user) {
      res.status(401).json({ success: false, error: 'La sesión ya no es válida.' });
      return;
    }
    req.user = { id: String(user._id), roles: user.roles };
    req.authTenantId = payload.tenantId;
    req.tenantId = payload.tenantId;
    next();
  } catch (error) {
    next(error);
  }
};

export function requireRoles(...requiredRoles: string[]): RequestHandler {
  return (req, _res, next) => {
    if (!req.user) return next(new AppError(401, 'No autenticado'));
    const hasRole = req.user.roles.some((role) => requiredRoles.includes(role));
    if (!hasRole) {
      return next(new AppError(403, `Permiso denegado. Se requiere uno de los siguientes roles: ${requiredRoles.join(', ')}`));
    }
    next();
  };
}

