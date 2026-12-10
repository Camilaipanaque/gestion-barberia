import { Column, Entity, JoinColumn, ManyToOne, PrimaryGeneratedColumn } from 'typeorm';
import { ProductoEntity } from '../../../inventario/infrastructure/persistence/producto.entity';
import { ServicioEntity } from '../../../agenda/infrastructure/persistence/servicio.entity';
import { TipoItemVenta } from '../../domain/tipo-item-venta';
import { VentaEntity } from './venta.entity';

@Entity({ name: 'sale_items' })
export class VentaDetalleEntity {
  @PrimaryGeneratedColumn('uuid') id!: string;

  @ManyToOne(() => VentaEntity, (venta) => venta.detalles, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'sale_id' })
  venta!: VentaEntity;

  @Column({ name: 'item_type', type: 'enum', enum: TipoItemVenta }) tipo!: TipoItemVenta;

  @ManyToOne(() => ProductoEntity, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'product_id' })
  producto!: ProductoEntity | null;

  @ManyToOne(() => ServicioEntity, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'service_id' })
  servicio!: ServicioEntity | null;

  @Column({ name: 'item_name', length: 120 }) nombreItem!: string;

  @Column({ name: 'item_sku', type: 'varchar', length: 60, nullable: true }) skuItem!:
    string | null;

  @Column({ type: 'int', unsigned: true }) cantidad!: number;

  @Column({ name: 'unit_price', type: 'decimal', precision: 10, scale: 2 }) precioUnitario!: string;

  @Column({ name: 'line_total', type: 'decimal', precision: 10, scale: 2 }) totalLinea!: string;
}
