import { Request, Response, NextFunction } from 'express';
import { createLogger } from '../utils/logger';

const logger = createLogger('RoleMiddleware');

/**
 * Allow only users with one of the given roles.
 * Gamita human sa authMiddleware.
 */
export const requireRole =
    (...roles: Array<'user' | 'admin'>) =>
    (req: Request, res: Response, next: NextFunction) => {
        const user = req.user;

        if (!user || !roles.includes(user.role)) {
            logger.warn('Forbidden: insufficient role', {
                path: req.path,
                userId: user?.userId,
                role: user?.role,
            });
            return res.status(403).json({
                success: false,
                message: 'Forbidden: you do not have permission to access this resource',
            });
        }

        next();
    };

/**
 * Allow admin, or the user accessing their own record (/:id matches token userId).
 */
export const requireSelfOrAdmin = (
    req: Request,
    res: Response,
    next: NextFunction
) => {
    const user = req.user;

    if (user && (user.role === 'admin' || user.userId === Number(req.params.id))) {
        return next();
    }

    logger.warn('Forbidden: not owner or admin', {
        path: req.path,
        userId: user?.userId,
    });
    return res.status(403).json({
        success: false,
        message: 'Forbidden: you can only access your own account',
    });
};