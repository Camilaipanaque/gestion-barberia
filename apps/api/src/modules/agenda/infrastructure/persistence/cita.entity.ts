import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { ClienteEntity } from '../../../clientes/infrastructure/persistence/cliente.entity';
import { EstadoCita } from '../../domain/estado-cita';
import { ProfesionalEntity } from './profesional.entity';
import { ServicioEntity } from './servicio.entity';

@Entity({ name: 'appointments' })
@Index('idx_appointments_professional_period', ['profesional', 'inicio', 'fin'])
@Index('idx_appointments_client_date', ['cliente', 'inicio'])
@Index('idx_appointments_status_date', ['estado', 'inicio'])
export class CitaEntity {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @ManyToOne(() => ClienteEntity, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'client_id', foreignKeyConstraintName: 'fk_appointments_client' })
  cliente!: ClienteEntity;

  @ManyToOne(() => ProfesionalEntity, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'professional_id', foreignKeyConstraintName: 'fk_appointments_professional' })
  profesional!: ProfesionalEntity;

  @ManyToOne(() => ServicioEntity, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'service_id', foreignKeyConstraintName: 'fk_appointments_service' })
  servicio!: ServicioEntity;

  @Column({ name: 'starts_at', type: 'datetime' })
  inicio!: Date;

  @Column({ name: 'ends_at', type: 'datetime' })
  fin!: Date;

  @Column({ name: 'status', type: 'enum', enum: EstadoCita, default: EstadoCita.PENDING })
  estado!: EstadoCita;

  @Column({ name: 'service_name', length: 100 })
  nombreServicio!: string;

  @Column({ name: 'barber_name', length: 120 })
  nombreProfesional!: string;

  @Column({ name: 'price', type: 'decimal', precision: 10, scale: 2 })
  precio!: string;

  @Column({ name: 'duration_minutes', type: 'smallint', unsigned: true })
  duracionMinutos!: number;

  @Column({ type: 'varchar', length: 1000, nullable: true })
  notas!: string | null;

  @Column({ name: 'cancel_reason', type: 'varchar', length: 250, nullable: true })
  motivoCancelacion!: string | null;

  @Column({ name: 'completed_at', type: 'datetime', nullable: true })
  finalizadaEn!: Date | null;

  @CreateDateColumn({ name: 'created_at', type: 'datetime' })
  creadaEn!: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'datetime' })
  actualizadaEn!: Date;
}
