import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { UserEntity } from '../../../identidad/infrastructure/persistence/user.entity';
import { ClienteEntity } from '../../../clientes/infrastructure/persistence/cliente.entity';

export type FeedbackType = 'opinion' | 'suggestion' | 'complaint';
export type FeedbackStatus =
  'pending_approval' | 'approved' | 'rejected' | 'received' | 'in_review' | 'resolved';

@Entity({ name: 'customer_feedback' })
@Index('idx_feedback_client_date', ['cliente', 'creadoEn'])
@Index('idx_feedback_queue', ['tipo', 'estado', 'creadoEn'])
export class CustomerFeedbackEntity {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @ManyToOne(() => ClienteEntity, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'client_id', foreignKeyConstraintName: 'fk_feedback_client' })
  cliente!: ClienteEntity;

  @ManyToOne(() => UserEntity, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'submitted_by_user_id', foreignKeyConstraintName: 'fk_feedback_submitter' })
  enviadoPor!: UserEntity;

  @Column({ name: 'type', type: 'enum', enum: ['opinion', 'suggestion', 'complaint'] })
  tipo!: FeedbackType;

  @Column({ name: 'rating', type: 'tinyint', unsigned: true, nullable: true })
  calificacion!: number | null;

  @Column({ name: 'subject', type: 'varchar', length: 160, nullable: true })
  asunto!: string | null;

  @Column({ name: 'message', type: 'varchar', length: 3000 })
  mensaje!: string;

  @Column({
    name: 'status',
    type: 'enum',
    enum: ['pending_approval', 'approved', 'rejected', 'received', 'in_review', 'resolved'],
  })
  estado!: FeedbackStatus;

  @Column({ name: 'response', type: 'text', nullable: true })
  respuesta!: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'datetime' })
  creadoEn!: Date;

  @Column({ name: 'reviewed_at', type: 'datetime', nullable: true })
  revisadoEn!: Date | null;

  @ManyToOne(() => UserEntity, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'reviewed_by_user_id', foreignKeyConstraintName: 'fk_feedback_reviewer' })
  revisadoPor!: UserEntity | null;

  @Column({ name: 'responded_at', type: 'datetime', nullable: true })
  respondidoEn!: Date | null;

  @ManyToOne(() => UserEntity, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'responded_by_user_id', foreignKeyConstraintName: 'fk_feedback_responder' })
  respondidoPor!: UserEntity | null;
}
