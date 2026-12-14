import { Request, Response } from 'express';
import { AppDataSource } from '../config/data-source';
import { Task } from '../entities/Task';
import { User } from '../entities/User';

const taskRepo = AppDataSource.getRepository(Task);
const userRepo = AppDataSource.getRepository(User);

const PRIORITIES = ['low', 'medium', 'high'];
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const fail = (res: Response, status: number, message: string) =>
    res.status(status).json({ success: false, message });

const toDto = (t: Task) => ({
    id: t.id,
    title: t.title,
    description: t.description,
    priority: t.priority,
    status: t.status,
    dueDate: t.dueDate,
    isDisabled: t.isDisabled,
    createdAt: t.createdAt,
    assignee: t.user ? { id: t.user.id, name: t.user.name, email: t.user.email } : null,
});

/** Loads a task the current user is allowed to touch (admin: any, user: own). */
const loadAllowed = async (req: Request, res: Response): Promise<Task | null> => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) {
        fail(res, 400, 'Invalid task id');
        return null;
    }
    const task = await taskRepo.findOne({ where: { id }, relations: { user: true } });
    const me = req.user!;
    if (!task || (me.role !== 'admin' && task.userId !== me.userId)) {
        fail(res, 404, 'Task not found');
        return null;
    }
    if (task.isDisabled && me.role !== 'admin') {
        fail(res, 403, 'This task is disabled');
        return null;
    }
    return task;
};

/** Validates the title / priority / dueDate part of a body. Returns an error message or null. */
const checkBody = (b: any, requireTitle: boolean): string | null => {
    if (requireTitle || b.title !== undefined) {
        if (typeof b.title !== 'string' || !b.title.trim()) return 'Title is required';
        if (b.title.trim().length > 200) return 'Title must be 200 characters or fewer';
    }
    if (b.priority !== undefined && !PRIORITIES.includes(b.priority)) return 'Priority must be low, medium or high';
    if (b.dueDate && !DATE_RE.test(b.dueDate)) return 'Due date must look like 2026-12-31';
    return null;
};

/** Admin may assign to any active user; everyone else is always assigned to themselves. */
const resolveAssignee = async (req: Request, res: Response, bodyUserId: unknown): Promise<number | null> => {
    const me = req.user!;
    if (me.role !== 'admin' || bodyUserId === undefined || bodyUserId === null || bodyUserId === '') return me.userId;
    const id = Number(bodyUserId);
    const target = Number.isInteger(id) ? await userRepo.findOne({ where: { id } }) : null;
    if (!target || !target.isActive) {
        fail(res, 400, 'Assignee must be an existing active user');
        return null;
    }
    return target.id;
};

const buildLocalSummary = (tasks: Task[], admin: boolean): string => {
    if (!tasks.length) return 'There are no active tasks yet.';
    const today = new Date().toISOString().slice(0, 10);
    const pending = tasks.filter((t) => t.status === 'pending');
    const done = tasks.filter((t) => t.status === 'done');
    const overdue = pending.filter((t) => t.dueDate && t.dueDate < today);
    const high = pending.filter((t) => t.priority === 'high');
    const next = pending
        .filter((t) => t.dueDate && t.dueDate >= today)
        .sort((a, b) => a.dueDate!.localeCompare(b.dueDate!))[0];

    const lines = [
        `${admin ? 'The team has' : 'You have'} ${tasks.length} active task(s): ${pending.length} pending and ${done.length} done.`,
    ];
    if (high.length) lines.push(`High priority and still pending: ${high.map((t) => t.title).join(', ')}.`);
    if (overdue.length) lines.push(`Overdue: ${overdue.map((t) => `${t.title} (due ${t.dueDate})`).join(', ')}.`);
    if (next) lines.push(`Next deadline: ${next.title} on ${next.dueDate}.`);
    return lines.join('\n');
};

export class TaskController {
    static async list(req: Request, res: Response) {
        const me = req.user!;
        const where = me.role === 'admin' ? {} : { userId: me.userId };
        const tasks = await taskRepo.find({ where, relations: { user: true }, order: { id: 'DESC' } });
        res.json({ success: true, data: tasks.map(toDto) });
    }

    static async create(req: Request, res: Response) {
        const b = req.body ?? {};
        const problem = checkBody(b, true);
        if (problem) return fail(res, 400, problem);

        const assigneeId = await resolveAssignee(req, res, b.userId);
        if (assigneeId === null) return;

        const task = taskRepo.create({
            title: b.title.trim(),
            description: typeof b.description === 'string' && b.description.trim() ? b.description.trim() : null,
            priority: b.priority ?? 'medium',
            dueDate: b.dueDate || null,
            userId: assigneeId,
        });
        await taskRepo.save(task);
        const saved = await taskRepo.findOneOrFail({ where: { id: task.id }, relations: { user: true } });
        res.status(201).json({ success: true, message: 'Task created successfully.', data: toDto(saved) });
    }

    static async update(req: Request, res: Response) {
        const task = await loadAllowed(req, res);
        if (!task) return;

        const b = req.body ?? {};
        const problem = checkBody(b, false);
        if (problem) return fail(res, 400, problem);

        if (b.title !== undefined) task.title = b.title.trim();
        if (b.description !== undefined) task.description = b.description?.trim() || null;
        if (b.priority !== undefined) task.priority = b.priority;
        if (b.dueDate !== undefined) task.dueDate = b.dueDate || null;
        if (req.user!.role === 'admin' && b.userId !== undefined) {
            const assigneeId = await resolveAssignee(req, res, b.userId);
            if (assigneeId === null) return;
            task.userId = assigneeId;
        }
        await taskRepo.save(task);
        const saved = await taskRepo.findOneOrFail({ where: { id: task.id }, relations: { user: true } });
        res.json({ success: true, message: 'Task updated successfully.', data: toDto(saved) });
    }

    static async setStatus(req: Request, res: Response) {
        const task = await loadAllowed(req, res);
        if (!task) return;
        const status = req.body?.status;
        if (status !== 'pending' && status !== 'done') return fail(res, 400, 'Status must be pending or done');
        task.status = status;
        await taskRepo.save(task);
        res.json({ success: true, message: status === 'done' ? 'Task marked as done.' : 'Task reopened.' });
    }

    static async setDisabled(req: Request, res: Response) {
        const task = await loadAllowed(req, res); // route is admin-only
        if (!task) return;
        const isDisabled = req.body?.isDisabled;
        if (typeof isDisabled !== 'boolean') return fail(res, 400, 'isDisabled must be true or false');
        task.isDisabled = isDisabled;
        await taskRepo.save(task);
        res.json({ success: true, message: isDisabled ? 'Task disabled.' : 'Task enabled.' });
    }

    /**
     * Summary of the caller's active tasks (admin: all tasks).
     * Works out of the box with a built-in summary. If ANTHROPIC_API_KEY is set in .env,
     * the summary is written by Claude instead.
     */
    static async summarize(req: Request, res: Response) {
        const me = req.user!;
        const where = me.role === 'admin' ? { isDisabled: false } : { userId: me.userId, isDisabled: false };
        const tasks = await taskRepo.find({ where, relations: { user: true }, order: { id: 'ASC' } });
        const fallback = buildLocalSummary(tasks, me.role === 'admin');

        const key = process.env.ANTHROPIC_API_KEY;
        if (!key || !tasks.length) {
            return res.json({ success: true, data: { summary: fallback, source: 'built-in' } });
        }

        try {
            const compact = tasks.map((t) => ({
                title: t.title,
                priority: t.priority,
                status: t.status,
                due: t.dueDate,
                assignee: t.user?.name,
            }));
            const r = await fetch('https://api.anthropic.com/v1/messages', {
                method: 'POST',
                headers: {
                    'content-type': 'application/json',
                    'x-api-key': key,
                    'anthropic-version': '2023-06-01',
                },
                body: JSON.stringify({
                    model: 'claude-sonnet-5-5',
                    max_tokens: 400,
                    messages: [
                        {
                            role: 'user',
                            content:
                                'Summarize these tasks in 3-5 short plain-text lines. Mention what is overdue (today is ' +
                                new Date().toISOString().slice(0, 10) +
                                '), what is high priority, and what to do next. Tasks: ' +
                                JSON.stringify(compact),
                        },
                    ],
                }),
            });
            if (!r.ok) throw new Error('AI request failed: ' + r.status);
            const data: any = await r.json();
            const text = (data.content ?? []).map((c: any) => c.text ?? '').join('').trim();
            return res.json({ success: true, data: { summary: text || fallback, source: text ? 'ai' : 'built-in' } });
        } catch {
            return res.json({ success: true, data: { summary: fallback, source: 'built-in' } });
        }
    }
}