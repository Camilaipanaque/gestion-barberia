import { IsBoolean, IsInt, IsNumber, IsOptional, IsString, Max, MaxLength, Min, MinLength } from 'class-validator';

export class ActualizarProductoDto {
  @IsOptional() @IsString() @MinLength(1) @MaxLength(60) sku?: string;
  @IsOptional() @IsString() @MinLength(2) @MaxLength(120) nombre?: string;
  @IsOptional() @IsString() @MaxLength(1000) descripcion?: string | null;
  @IsOptional() @IsString() @MinLength(2) @MaxLength(80) categoria?: string;
  @IsOptional() @IsNumber({ maxDecimalPlaces: 2 }) @Min(0.01) @Max(99999999.99) precio?: number;
  @IsOptional() @IsInt() @Min(0) @Max(2147483647) stockMinimo?: number;
  @IsOptional() @IsBoolean() activo?: boolean;
}
