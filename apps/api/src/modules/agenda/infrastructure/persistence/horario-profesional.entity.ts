import { Column, Entity, Index, JoinColumn, ManyToOne, PrimaryGeneratedColumn } from 'typeorm';
import { ProfesionalEntity } from './profesional.entity';

@Entity({ name: 'professional_hours' })
@Index('idx_professional_hours_day', ['profesional', 'diaSemana'])
export class HorarioProfesionalEntity {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @ManyToOne(() => ProfesionalEntity, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'professional_id', foreignKeyConstraintName: 'fk_hours_professional' })
  profesional!: ProfesionalEntity;

  @Column({ name: 'day_of_week', type: 'tinyint', unsigned: true })
  diaSemana!: number;

  @Column({ name: 'start_time', type: 'time' })
  inicio!: string;

  @Column({ name: 'end_time', type: 'time' })
  fin!: string;
}
