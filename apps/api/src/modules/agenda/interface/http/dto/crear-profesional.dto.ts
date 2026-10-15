import { IsOptional, IsString, IsUUID, MaxLength, MinLength } from 'class-validator';

export class CrearProfesionalDto {
  @IsUUID()
  usuarioId!: string;

  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  especialidad?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  descripcion?: string | null;
}
