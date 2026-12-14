import { Router } from 'express';
import { TaskController } from '../controllers/taskController';
import { asyncHandler } from '../utils/asyncHandler';
import { authMiddleware } from '../middleware/auth';
import { requireAdmin } from '../middleware/requireAdmin';

export const taskRoutes = Router();

taskRoutes.use(authMiddleware);

taskRoutes.get('/', asyncHandler(TaskController.list));
taskRoutes.post('/', asyncHandler(TaskController.create));
taskRoutes.post('/summarize', asyncHandler(TaskController.summarize));
taskRoutes.put('/:id', asyncHandler(TaskController.update));
taskRoutes.put('/:id/status', asyncHandler(TaskController.setStatus));
taskRoutes.put('/:id/disabled', requireAdmin, asyncHandler(TaskController.setDisabled));