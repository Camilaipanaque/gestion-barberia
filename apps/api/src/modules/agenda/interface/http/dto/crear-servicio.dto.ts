import {
  IsEnum,
  IsIn,
  Matches,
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

  @IsOptional()
  @IsIn(['caballeros', 'damas', 'ninos'])
  publico?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  @Matches(
    /^(?:\/services\/[a-zA-Z0-9_-]+\.(?:jpg|jpeg|png|webp|avif)|\/api\/publico\/servicios\/imagenes\/[0-9a-f-]{36}\.(?:jpg|png|webp))$/,
    { message: 'Sube una fotografía desde el panel o utiliza una ruta local válida.' },
  )
  imagen?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  imagenAlt?: string | null;
}
