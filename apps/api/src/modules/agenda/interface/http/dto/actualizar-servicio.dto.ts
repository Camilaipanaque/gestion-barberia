import {
  IsBoolean,
  IsEnum,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
} from 'class-validator';
import { CategoriaServicio } from '../../../domain/categoria-servicio';

export class ActualizarServicioDto {
  @ValidateIf((_object, value) => value !== undefined)
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  nombre?: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  descripcion?: string | null;

  @ValidateIf((_object, value) => value !== undefined)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  @Max(99999999.99)
  precio?: number;

  @ValidateIf((_object, value) => value !== undefined)
  @IsInt()
  @Min(5)
  @Max(480)
  duracionMinutos?: number;

  @ValidateIf((_object, value) => value !== undefined)
  @IsEnum(CategoriaServicio)
  categoria?: CategoriaServicio;

  @ValidateIf((_object, value) => value !== undefined)
  @IsBoolean()
  activo?: boolean;
}
