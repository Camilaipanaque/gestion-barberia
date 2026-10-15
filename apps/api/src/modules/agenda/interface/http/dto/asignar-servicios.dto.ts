import { ArrayMaxSize, ArrayUnique, IsArray, IsUUID } from 'class-validator';

export class AsignarServiciosDto {
  @IsArray()
  @ArrayUnique()
  @ArrayMaxSize(100)
  @IsUUID('4', { each: true })
  servicioIds!: string[];
}
