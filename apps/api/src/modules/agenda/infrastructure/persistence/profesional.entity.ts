import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  JoinTable,
  ManyToMany,
  OneToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { UserEntity } from '../../../identidad/infrastructure/persistence/user.entity';
import { ServicioEntity } from './servicio.entity';

@Entity({ name: 'professionals' })
@Index('uq_professionals_user', ['usuario'], { unique: true })
export class ProfesionalEntity {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @OneToOne(() => UserEntity, { eager: true, nullable: true })
  @JoinColumn({ name: 'user_id', foreignKeyConstraintName: 'fk_professionals_user' })
  usuario!: UserEntity | null;

  @Column({ name: 'display_name', type: 'varchar', length: 120 })
  nombre!: string;

  @Column({ type: 'varchar', length: 120, nullable: true })
  especialidad!: string | null;

  @Column({ type: 'text', nullable: true })
  descripcion!: string | null;

  @Column({ default: true })
  activo!: boolean;

  @ManyToMany(() => ServicioEntity)
  @JoinTable({
    name: 'professional_services',
    joinColumn: { name: 'professional_id', referencedColumnName: 'id' },
    inverseJoinColumn: { name: 'service_id', referencedColumnName: 'id' },
  })
  servicios!: ServicioEntity[];

  @CreateDateColumn({ name: 'created_at', type: 'datetime' })
  creadoEn!: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'datetime' })
  actualizadoEn!: Date;
}
