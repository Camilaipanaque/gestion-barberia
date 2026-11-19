import { Column, CreateDateColumn, Entity, Index, JoinColumn, ManyToOne, PrimaryGeneratedColumn } from 'typeorm';
import { UserEntity } from '../../../identidad/infrastructure/persistence/user.entity';
import { ProfesionalEntity } from './profesional.entity';

export type TurnoExcepcion = { inicio: string; fin: string };
export type DiaExcepcionHorario = { diaSemana: number; cerrado: boolean; turnos: TurnoExcepcion[] };

@Entity({ name: 'professional_schedule_exceptions' })
@Index('idx_schedule_exception_professional_active_dates', ['profesional', 'activo', 'desde', 'hasta'])
export class ExcepcionHorarioProfesionalEntity {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @ManyToOne(() => ProfesionalEntity, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'professional_id', foreignKeyConstraintName: 'fk_schedule_exception_professional' })
  profesional!: ProfesionalEntity;

  @Column({ name: 'created_by_user_id', type: 'char', length: 36 })
  creadoPorId!: string;

  @Column({ name: 'starts_on', type: 'date' })
  desde!: string;

  @Column({ name: 'ends_on', type: 'date' })
  hasta!: string;

  @Column({ name: 'reason', type: 'varchar', length: 250 })
  motivo!: string;

  @Column({ name: 'weekly_schedule', type: 'json' })
  horarios!: DiaExcepcionHorario[];

  @Column({ name: 'active', type: 'boolean', default: true })
  activo!: boolean;

  @CreateDateColumn({ name: 'created_at', type: 'datetime' })
  creadoEn!: Date;
}
