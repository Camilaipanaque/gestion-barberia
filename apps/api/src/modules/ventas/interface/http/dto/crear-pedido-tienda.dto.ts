import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsInt,
  IsUUID,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';

class ItemPedidoTiendaDto {
  @IsUUID() referenciaId!: string;
  @IsInt() @Min(1) @Max(10000) cantidad!: number;
}

export class CrearPedidoTiendaDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => ItemPedidoTiendaDto)
  items!: ItemPedidoTiendaDto[];
}
