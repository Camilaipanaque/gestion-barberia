import {
  IsDateString,
  IsEmail,
  IsEnum,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';
import { TipoDocumento } from '../../../domain/tipo-documento';

export class CrearClienteDto {
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  nombres!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(100)
  apellidos!: string;

  @IsOptional()
  @IsEnum(TipoDocumento)
  tipoDocumento?: TipoDocumento;

  @IsOptional()
  @IsString()
  @Matches(/^[A-Za-z0-9-]{5,20}$/)
  numeroDocumento?: string;

  @IsOptional()
  @IsString()
  @Matches(/^\+?[0-9 ()-]{7,30}$/)
  telefono?: string;

  @IsOptional()
  @IsEmail()
  @MaxLength(190)
  email?: string;

  @IsOptional()
  @IsDateString()
  fechaNacimiento?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  notas?: string;
}
