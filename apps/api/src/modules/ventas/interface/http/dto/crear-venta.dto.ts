import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsEnum,
  IsInt,
  IsOptional,
  IsUUID,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';
import { MetodoPago } from '../../../domain/metodo-pago';
import { TipoItemVenta } from '../../../domain/tipo-item-venta';

export class ItemVentaDto {
  @IsEnum(TipoItemVenta)
  tipo!: TipoItemVenta;

  @IsUUID()
  referenciaId!: string;

  @IsInt()
  @Min(1)
  @Max(10000)
  cantidad!: number;
}

export class CrearVentaDto {
  @IsOptional()
  @IsUUID()
  clienteId?: string;

  @IsEnum(MetodoPago)
  metodoPago!: MetodoPago;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => ItemVentaDto)
  items!: ItemVentaDto[];
}
