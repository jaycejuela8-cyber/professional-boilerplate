import { Request, Response, NextFunction } from 'express';

/**
 * Use AFTER authMiddleware. Only lets admins through.
 */
export const requireAdmin = (req: Request, res: Response, next: NextFunction) => {
    if (req.user?.role !== 'admin') {
        return res.status(403).json({ success: false, message: 'Admin access required' });
    }
    next();
};