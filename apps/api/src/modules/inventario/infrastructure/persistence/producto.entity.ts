import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

@Entity({ name: 'products' })
@Index('uq_products_sku', ['sku'], { unique: true })
@Index('idx_products_active_stock', ['activo', 'stock'])
export class ProductoEntity {
  @PrimaryGeneratedColumn('uuid') id!: string;
  @Column({ length: 60 }) sku!: string;
  @Column({ name: 'name', length: 120 }) nombre!: string;
  @Column({ name: 'brand', type: 'varchar', length: 120, nullable: true }) marca!: string | null;
  @Column({ name: 'description', type: 'varchar', length: 1000, nullable: true }) descripcion!:
    string | null;
  @Column({ name: 'image_path', type: 'varchar', length: 255, nullable: true }) imagen!:
    string | null;
  @Column({ name: 'category', length: 80, default: 'general' }) categoria!: string;
  @Column({ name: 'price', type: 'decimal', precision: 10, scale: 2 }) precio!: string;
  @Column({ name: 'stock_quantity', type: 'int', unsigned: true, default: 0 }) stock!: number;
  @Column({ name: 'minimum_stock', type: 'int', unsigned: true, default: 0 }) stockMinimo!: number;
  @Column({ name: 'active', default: true }) activo!: boolean;
  @CreateDateColumn({ name: 'created_at', type: 'datetime' }) creadoEn!: Date;
  @UpdateDateColumn({ name: 'updated_at', type: 'datetime' }) actualizadoEn!: Date;
}
