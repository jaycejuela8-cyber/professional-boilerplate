import {
    Entity,
    PrimaryGeneratedColumn,
    Column,
    CreateDateColumn,
    UpdateDateColumn,
    ManyToOne,
    JoinColumn,
    Index
} from 'typeorm';
import { User } from './User';

@Entity('tasks')
export class Task {
    @PrimaryGeneratedColumn()
    id!: number;

    @Column({ length: 200 })
    title!: string;

    @Column({ type: 'text', nullable: true })
    description!: string | null;

    @Column({ type: 'enum', enum: ['low', 'medium', 'high'], default: 'medium' })
    priority!: 'low' | 'medium' | 'high';

    @Column({ type: 'enum', enum: ['pending', 'done'], default: 'pending' })
    status!: 'pending' | 'done';

    @Column({ type: 'date', nullable: true })
    dueDate!: string | null;

    @Column({ default: false })
    isDisabled!: boolean;

    // The user this task is assigned to
    @Index()
    @Column({ type: 'int' })
    userId!: number;

    @ManyToOne(() => User, { onDelete: 'CASCADE' })
    @JoinColumn({ name: 'userId' })
    user!: User;

    @CreateDateColumn()
    createdAt!: Date;

    @UpdateDateColumn()
    updatedAt!: Date;
}