import {
  IsEnum,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { CategoriaServicio } from '../../../domain/categoria-servicio';

export class CrearServicioDto {
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  nombre!: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  descripcion?: string | null;

  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  @Max(99999999.99)
  precio!: number;

  @IsInt()
  @Min(5)
  @Max(480)
  duracionMinutos!: number;

  @IsEnum(CategoriaServicio)
  categoria!: CategoriaServicio;
}
