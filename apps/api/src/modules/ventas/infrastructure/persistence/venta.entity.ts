import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  OneToMany,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { ClienteEntity } from '../../../clientes/infrastructure/persistence/cliente.entity';
import { UserEntity } from '../../../identidad/infrastructure/persistence/user.entity';
import { MetodoPago } from '../../domain/metodo-pago';
import { VentaDetalleEntity } from './venta-detalle.entity';

@Entity({ name: 'sales' })
@Index('uq_sales_ticket_code', ['codigoTicket'], { unique: true })
@Index('idx_sales_created_at', ['creadoEn'])
export class VentaEntity {
  @PrimaryGeneratedColumn('uuid') id!: string;

  @Column({ name: 'ticket_code', length: 40 }) codigoTicket!: string;

  @ManyToOne(() => ClienteEntity, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'client_id' })
  cliente!: ClienteEntity | null;

  @ManyToOne(() => UserEntity, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'user_id' })
  cajero!: UserEntity;

  @Column({ name: 'paid_at', type: 'datetime', precision: 6, nullable: true })
  pagadoEn!: Date | null;

  @ManyToOne(() => UserEntity, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'paid_by_user_id', foreignKeyConstraintName: 'fk_sales_paid_by_user' })
  pagadoPor!: UserEntity | null;

  @Column({ type: 'decimal', precision: 10, scale: 2 }) total!: string;

  @Column({ name: 'payment_method', type: 'enum', enum: MetodoPago, nullable: true })
  metodoPago!: MetodoPago | null;

  @Column({ name: 'status', type: 'varchar', length: 20, default: 'pagada' }) estado!: string;

  @CreateDateColumn({ name: 'created_at', type: 'datetime' }) creadoEn!: Date;

  @OneToMany(() => VentaDetalleEntity, (detalle) => detalle.venta)
  detalles!: VentaDetalleEntity[];
}
