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
import { ProductoEntity } from './producto.entity';
import { TipoMovimientoInventario } from '../../domain/tipo-movimiento';

@Entity({ name: 'inventory_movements' })
@Index('idx_inventory_movements_product_date', ['producto', 'creadoEn'])
export class MovimientoInventarioEntity {
  @PrimaryGeneratedColumn('uuid') id!: string;
  @ManyToOne(() => ProductoEntity, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'product_id' })
  producto!: ProductoEntity;
  @Column({ name: 'type', type: 'enum', enum: TipoMovimientoInventario })
  tipo!: TipoMovimientoInventario;
  @Column({ name: 'quantity', type: 'int', unsigned: true }) cantidad!: number;
  @Column({ name: 'reason', type: 'varchar', length: 500, nullable: true }) motivo!: string | null;
  @Column({ name: 'reference', type: 'varchar', length: 120, nullable: true }) referencia!:
    string | null;
  @ManyToOne(() => UserEntity, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'user_id' })
  usuario!: UserEntity;
  @CreateDateColumn({ name: 'created_at', type: 'datetime' }) creadoEn!: Date;
}
