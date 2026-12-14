import { Router } from 'express';
import { AdminUserController } from '../controllers/adminUserController';
import { asyncHandler } from '../utils/asyncHandler';
import { authMiddleware } from '../middleware/auth';
import { requireAdmin } from '../middleware/requireAdmin';

export const adminRoutes = Router();

adminRoutes.use(authMiddleware, requireAdmin);

adminRoutes.get('/users', asyncHandler(AdminUserController.list));
adminRoutes.post('/users', asyncHandler(AdminUserController.create));
adminRoutes.put('/users/:id/role', asyncHandler(AdminUserController.setRole));
adminRoutes.put('/users/:id/status', asyncHandler(AdminUserController.setActive));