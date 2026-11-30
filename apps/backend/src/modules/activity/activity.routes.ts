import { readPage, pageMeta } from '../../core/utils/pagination.js';
import { Router } from 'express';
import { requireRoles } from '../../core/middlewares/auth.middleware.js';
import { AuditLogModel } from '../audit/audit.model.js';
import { UserModel } from '../auth/user.model.js';

const router: Router = Router();

router.get('/', requireRoles('admin'), async (req, res, next) => {
  try {
    const { page, limit, skip } = readPage(req.query);
    const filter = { tenantId: req.tenantId };
    const [logs, stats] = await Promise.all([
      AuditLogModel.find(filter).sort({ timestamp: -1, _id: -1 }).skip(skip).limit(limit).lean(),
      AuditLogModel.aggregate<{ total: number; successful: number }>([
        { $match: filter },
        { $group: { _id: null, total: { $sum: 1 }, successful: { $sum: { $cond: [{ $lt: [{ $ifNull: ['$statusCode', 0] }, 400] }, 1, 0] } } } }
      ])
    ]);
    const ids = [...new Set(logs.map((log) => log.userId).filter(id => /^[0-9a-f]{24}$/i.test(id)))];
    const users = await UserModel.find({ _id: { $in: ids }, tenantId: req.tenantId }).select('name').lean();
    const names = new Map(users.map((user) => [String(user._id), user.name]));
    res.json({ success: true, meta: pageMeta(page, limit, stats[0]?.total ?? 0), summary: { successful: stats[0]?.successful ?? 0 }, data: logs.map((log) => ({ id: String(log._id), userId: log.userId, userName: names.get(log.userId) ?? 'Sistema', action: log.action, resource: log.resource, statusCode: log.statusCode ?? 0, timestamp: log.timestamp })) });
  } catch (error) { next(error); }
});

export default router;
