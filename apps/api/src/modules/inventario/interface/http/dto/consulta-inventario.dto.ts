import { Transform, Type } from 'class-transformer';
import { IsBoolean, IsOptional, IsString, MaxLength, IsInt, Min, Max } from 'class-validator';

export class ConsultaInventarioDto {
  @IsOptional() @IsString() @MaxLength(120) q?: string;
  @IsOptional()
  @Transform(({ value }) => value === true || value === 'true')
  @IsBoolean()
  bajoStock?: boolean;
  @IsOptional()
  @Transform(({ value }) => value === true || value === 'true')
  @IsBoolean()
  incluirInactivos?: boolean = false;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) pagina = 1;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100) limite = 20;
}
