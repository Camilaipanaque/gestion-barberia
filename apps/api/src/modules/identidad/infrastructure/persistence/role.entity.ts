import { Column, Entity, PrimaryGeneratedColumn } from 'typeorm';

@Entity({ name: 'roles' })
export class RoleEntity {
  @PrimaryGeneratedColumn('uuid') id!: string;
  @Column({ name: 'name', length: 40, unique: true }) nombre!: string;
}
