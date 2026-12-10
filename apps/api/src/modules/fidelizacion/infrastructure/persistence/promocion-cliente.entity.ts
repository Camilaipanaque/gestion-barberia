import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { ClienteEntity } from '../../../clientes/infrastructure/persistence/cliente.entity';
import { UserEntity } from '../../../identidad/infrastructure/persistence/user.entity';
import { TipoDescuento } from '../../domain/tipo-descuento';

@Entity({ name: 'client_promotions' })
@Index('idx_client_promotions_client_date', ['cliente', 'creadaEn'])
export class PromocionClienteEntity {
  @PrimaryGeneratedColumn('uuid') id!: string;

  @ManyToOne(() => ClienteEntity, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'client_id' })
  cliente!: ClienteEntity;

  @Column({ name: 'name', length: 120 }) nombre!: string;
  @Column({ type: 'varchar', length: 1000, nullable: true }) descripcion!: string | null;
  @Column({ name: 'discount_type', type: 'enum', enum: TipoDescuento })
  tipoDescuento!: TipoDescuento;
  @Column({ name: 'discount_value', type: 'decimal', precision: 10, scale: 2 })
  valorDescuento!: string;
  @Column({ name: 'valid_from', type: 'date' }) validaDesde!: string;
  @Column({ name: 'valid_until', type: 'date' }) validaHasta!: string;
  @Column({ type: 'enum', enum: ['activa', 'canjeada', 'anulada'], default: 'activa' })
  estado!: string;

  @ManyToOne(() => UserEntity, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'created_by' })
  creadaPor!: UserEntity;

  @CreateDateColumn({ name: 'created_at', type: 'datetime' }) creadaEn!: Date;
}
