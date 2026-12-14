import { Request, Response } from 'express';
import bcrypt from 'bcrypt';
import { AppDataSource } from '../config/data-source';
import { User } from '../entities/User';

const userRepo = AppDataSource.getRepository(User);
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const fail = (res: Response, status: number, message: string) =>
    res.status(status).json({ success: false, message });

const toDto = (u: User) => ({
    id: u.id,
    name: u.name,
    email: u.email,
    role: u.role,
    age: u.age ?? null,
    isActive: u.isActive,
    isVerified: u.isVerified,
    createdAt: u.createdAt,
});

/** Loads the target user; blocks admins from changing their own account here. */
const loadTarget = async (req: Request, res: Response): Promise<User | null> => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) {
        fail(res, 400, 'Invalid user id');
        return null;
    }
    if (id === req.user!.userId) {
        fail(res, 400, 'You cannot change your own role or status');
        return null;
    }
    const user = await userRepo.findOne({ where: { id } });
    if (!user) {
        fail(res, 404, 'User not found');
        return null;
    }
    return user;
};

export class AdminUserController {
    static async list(_req: Request, res: Response) {
        const users = await userRepo.find({ order: { id: 'ASC' } });
        res.json({ success: true, data: users.map(toDto) });
    }

    static async create(req: Request, res: Response) {
        const { name, email, password, role, age } = req.body ?? {};

        if (typeof name !== 'string' || name.trim().length < 2) return fail(res, 400, 'Name must be at least 2 characters');
        if (typeof email !== 'string' || !EMAIL_RE.test(email.trim())) return fail(res, 400, 'Enter a valid email address');
        if (typeof password !== 'string' || password.length < 8) return fail(res, 400, 'Password must be at least 8 characters');
        if (role !== undefined && role !== 'user' && role !== 'admin') return fail(res, 400, 'Role must be user or admin');

        let ageNum: number | undefined;
        if (age !== undefined && age !== null && age !== '') {
            ageNum = Number(age);
            if (!Number.isInteger(ageNum) || ageNum < 1 || ageNum > 120) return fail(res, 400, 'Age must be a whole number between 1 and 120');
        }

        const cleanEmail = email.trim().toLowerCase();
        if (await userRepo.findOne({ where: { email: cleanEmail } })) return fail(res, 409, 'That email is already registered');

        const user = userRepo.create({
            name: name.trim(),
            email: cleanEmail,
            password: await bcrypt.hash(password, 10),
            role: role === 'admin' ? 'admin' : 'user',
            age: ageNum,
            isActive: true,
            isVerified: true, // admin-created users can sign in right away
        });
        await userRepo.save(user);
        res.status(201).json({ success: true, message: 'User created successfully.', data: toDto(user) });
    }

    static async setRole(req: Request, res: Response) {
        const user = await loadTarget(req, res);
        if (!user) return;
        const role = req.body?.role;
        if (role !== 'user' && role !== 'admin') return fail(res, 400, 'Role must be user or admin');
        user.role = role;
        await userRepo.save(user);
        res.json({ success: true, message: `${user.name} is now ${role === 'admin' ? 'an admin' : 'a user'}.` });
    }

    static async setActive(req: Request, res: Response) {
        const user = await loadTarget(req, res);
        if (!user) return;
        const isActive = req.body?.isActive;
        if (typeof isActive !== 'boolean') return fail(res, 400, 'isActive must be true or false');
        user.isActive = isActive;
        await userRepo.save(user);
        res.json({ success: true, message: `${user.name} ${isActive ? 'enabled' : 'disabled'}.` });
    }
}