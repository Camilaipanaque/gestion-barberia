import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { UserEntity } from '../identidad/infrastructure/persistence/user.entity';

@Entity({ name: 'audit_logs' })
@Index('idx_audit_logs_entity_date', ['entidad', 'entidadId', 'fecha'])
export class AuditoriaEntity {
  @PrimaryGeneratedColumn('uuid') id!: string;
  @ManyToOne(() => UserEntity, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'user_id' })
  usuario!: UserEntity | null;
  @Column({ name: 'action', length: 120 }) accion!: string;
  @Column({ name: 'entity', length: 80 }) entidad!: string;
  @Column({ name: 'entity_id', type: 'varchar', length: 36, nullable: true }) entidadId!:
    string | null;
  @CreateDateColumn({ name: 'created_at', type: 'datetime' }) fecha!: Date;
}
