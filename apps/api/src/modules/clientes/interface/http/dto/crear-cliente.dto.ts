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
import { Transform } from 'class-transformer';
import { TipoDocumento } from '../../../domain/tipo-documento';
import { HUMAN_NAME_PATTERN, normalizeHumanName } from '../../../../../shared-kernel/human-name';

export class CrearClienteDto {
  @Transform(({ value }) => (typeof value === 'string' ? normalizeHumanName(value) : value))
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  @Matches(HUMAN_NAME_PATTERN, { message: 'Los nombres solo pueden contener letras y separadores.' })
  nombres!: string;

  @Transform(({ value }) => (typeof value === 'string' ? normalizeHumanName(value) : value))
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  @Matches(HUMAN_NAME_PATTERN, { message: 'Los apellidos solo pueden contener letras y separadores.' })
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
