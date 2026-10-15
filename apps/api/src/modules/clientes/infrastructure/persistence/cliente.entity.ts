import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { TipoDocumento } from '../../domain/tipo-documento';

@Entity({ name: 'clients' })
@Index('uq_clients_document', ['tipoDocumento', 'numeroDocumento'], { unique: true })
export class ClienteEntity {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'first_name', length: 80 })
  nombres!: string;

  @Column({ name: 'last_name', length: 100 })
  apellidos!: string;

  @Column({ name: 'document_type', type: 'enum', enum: TipoDocumento, nullable: true })
  tipoDocumento!: TipoDocumento | null;

  @Column({ name: 'document_number', type: 'varchar', length: 20, nullable: true })
  numeroDocumento!: string | null;

  @Column({ type: 'varchar', length: 30, nullable: true })
  telefono!: string | null;

  @Column({ type: 'varchar', length: 190, nullable: true })
  email!: string | null;

  @Column({ name: 'birth_date', type: 'date', nullable: true })
  fechaNacimiento!: string | null;

  @Column({ type: 'text', nullable: true })
  notas!: string | null;

  @Column({ default: true })
  activo!: boolean;

  @CreateDateColumn({ name: 'created_at', type: 'datetime' })
  creadoEn!: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'datetime' })
  actualizadoEn!: Date;
}
