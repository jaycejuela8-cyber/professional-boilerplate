import { AppDataSource } from '../config/data-source';
import { User } from '../entities/User';
import { NotFoundError, ConflictError } from '../utils/errors';
import bcrypt from 'bcrypt';
import { createLogger } from '../utils/logger';

const logger = createLogger('UserService');
const userRepository = AppDataSource.getRepository(User);

interface FindAllOptions {
    page: number;
    limit: number;
    sort: string;
    order: 'ASC' | 'DESC';
}

interface UpdateUserInput {
    name?: string;
    email?: string;
    age?: number;
    isActive?: boolean;
    role?: 'user' | 'admin';
}

export class UserService {
    static async findAll(options: FindAllOptions): Promise<[User[], number]> {
        const { page, limit, sort, order } = options;
        const skip = (page - 1) * limit;

        return userRepository.findAndCount({
            select: ['id', 'name', 'email', 'role', 'isActive', 'age', 'createdAt', 'updatedAt'],
            order: { [sort]: order },
            skip,
            take: limit,
        });
    }

    static async findById(id: number): Promise<User> {
        const user = await userRepository.findOne({
            where: { id },
            select: ['id', 'name', 'email', 'role', 'isActive', 'age', 'createdAt', 'updatedAt'],
        });

        if (!user) {
            throw new NotFoundError('User', id);
        }

        return user;
    }

    static async create(data: {
        name: string;
        email: string;
        password: string;
        age?: number;
        role?: 'user' | 'admin';
    }): Promise<User> {
        const existing = await userRepository.findOne({
            where: { email: data.email }
        });

        if (existing) {
            throw new ConflictError('A user with this email already exists');
        }

        const hashedPassword = await bcrypt.hash(data.password, 10);

        const user = userRepository.create({
            ...data,
            password: hashedPassword,
        });

        const savedUser = await userRepository.save(user);
        return this.findById(savedUser.id);
    }

    static async update(id: number, data: UpdateUserInput): Promise<User> {
        const user = await userRepository.findOne({ where: { id } });

        if (!user) {
            throw new NotFoundError('User', id);
        }

        if (data.email && data.email !== user.email) {
            const existing = await userRepository.findOne({
                where: { email: data.email }
            });

            if (existing) {
                throw new ConflictError('A user with this email already exists');
            }
        }

        Object.assign(user, data);
        await userRepository.save(user);

        return this.findById(id);
    }

    static async delete(id: number): Promise<void> {
        const user = await userRepository.findOne({ where: { id } });

        if (!user) {
            throw new NotFoundError('User', id);
        }

        await userRepository.remove(user);
    }
}