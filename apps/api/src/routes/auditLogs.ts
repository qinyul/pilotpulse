import { Router, Request, Response, NextFunction } from 'express';
import { PERMISSIONS } from '@pilotpulse/shared';
import { authenticate, requirePermission } from '../middleware/auth';
import { auditLogService } from '../services/auditLogService';

export const auditLogsRouter = Router();

auditLogsRouter.use(authenticate);

auditLogsRouter.get(
  '/',
  requirePermission(PERMISSIONS.system_admin_all),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const logs = await auditLogService.listAuditLogs(req.user!, req.query);
      res.status(200).json({ data: logs });
    } catch (err) {
      next(err);
    }
  },
);
