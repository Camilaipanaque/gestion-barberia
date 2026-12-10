import { Column, Entity, PrimaryGeneratedColumn } from 'typeorm';

@Entity({ name: 'promotions' })
export class PromocionEntity {
  @PrimaryGeneratedColumn('uuid') id!: string;
  @Column({ name: 'name', length: 120 }) nombre!: string;
  @Column({ type: 'varchar', length: 1000, nullable: true }) descripcion!: string | null;
  @Column({ name: 'starts_at', type: 'date' }) fechaInicio!: string;
  @Column({ name: 'ends_at', type: 'date' }) fechaFin!: string;
  @Column({ type: 'enum', enum: ['activa', 'inactiva', 'vencida'], default: 'activa' })
  estado!: string;
}
