import { IsBoolean, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

export class ActualizarProfesionalDto {
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  nombre?: string;

  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  especialidad?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  descripcion?: string | null;

  @IsOptional()
  @IsBoolean()
  activo?: boolean;

  @IsOptional()
  @IsBoolean()
  confirmarDesactivacion?: boolean;
}
