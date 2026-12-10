import {
  IsDateString,
  IsEnum,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { TipoDescuento } from '../../../domain/tipo-descuento';

export class CrearPromocionDto {
  @IsUUID() clienteId!: string;
  @IsString() @MinLength(2) @MaxLength(120) nombre!: string;
  @IsOptional() @IsString() @MaxLength(1000) descripcion?: string | null;
  @IsEnum(TipoDescuento) tipoDescuento!: TipoDescuento;
  @IsNumber({ maxDecimalPlaces: 2 }) @Min(0.01) @Max(99999999.99) valorDescuento!: number;
  @IsDateString() validaDesde!: string;
  @IsDateString() validaHasta!: string;
}
