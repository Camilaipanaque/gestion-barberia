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

  @Column({ name: 'description', type: 'varchar', length: 1000, nullable: true })
  descripcion!: string | null;

  @Column({ name: 'price', type: 'decimal', precision: 10, scale: 2 })
  precio!: string;

  @Column({ name: 'duration_minutes', type: 'smallint', unsigned: true })
  duracionMinutos!: number;

  @Column({ name: 'category', type: 'enum', enum: CategoriaServicio })
  categoria!: CategoriaServicio;

  @Column({ name: 'audience', type: 'varchar', length: 20, nullable: true })
  publico!: string | null;

  @Column({ name: 'image_path', type: 'varchar', length: 255, nullable: true })
  imagen!: string | null;

  @Column({ name: 'image_alt', type: 'varchar', length: 255, nullable: true })
  imagenAlt!: string | null;

  @Column({ name: 'active', default: true })
  activo!: boolean;

  @CreateDateColumn({ name: 'created_at', type: 'datetime' })
  creadoEn!: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'datetime' })
  actualizadoEn!: Date;
}
