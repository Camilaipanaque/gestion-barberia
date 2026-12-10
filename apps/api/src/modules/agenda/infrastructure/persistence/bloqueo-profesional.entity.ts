import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { ProfesionalEntity } from './profesional.entity';

@Entity({ name: 'professional_unavailability' })
@Index('idx_professional_unavailability_period', ['profesional', 'inicio', 'fin'])
export class BloqueoProfesionalEntity {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @ManyToOne(() => ProfesionalEntity, { onDelete: 'CASCADE' })
  @JoinColumn({
    name: 'professional_id',
    foreignKeyConstraintName: 'fk_unavailability_professional',
  })
  profesional!: ProfesionalEntity;

  @Column({ name: 'starts_at', type: 'datetime' })
  inicio!: Date;

  @Column({ name: 'ends_at', type: 'datetime' })
  fin!: Date;

  @Column({ type: 'varchar', length: 250, nullable: true })
  motivo!: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'datetime' })
  creadoEn!: Date;
}
