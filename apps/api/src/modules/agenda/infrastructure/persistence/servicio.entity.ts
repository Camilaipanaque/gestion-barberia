import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { CategoriaServicio } from '../../domain/categoria-servicio';

@Entity({ name: 'services' })
@Index('uq_services_name', ['nombre'], { unique: true })
@Index('idx_services_category_active', ['categoria', 'activo'])
export class ServicioEntity {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'name', length: 100 })
  nombre!: string;

  @Column({ type: 'varchar', length: 1000, nullable: true })
  descripcion!: string | null;

  @Column({ type: 'decimal', precision: 10, scale: 2 })
  precio!: string;

  @Column({ name: 'duration_minutes', type: 'smallint', unsigned: true })
  duracionMinutos!: number;

  @Column({ type: 'enum', enum: CategoriaServicio })
  categoria!: CategoriaServicio;

  @Column({ default: true })
  activo!: boolean;

  @CreateDateColumn({ name: 'created_at', type: 'datetime' })
  creadoEn!: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'datetime' })
  actualizadoEn!: Date;
}
