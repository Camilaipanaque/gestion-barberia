import { IsInt, IsString, Max, MaxLength, Min, MinLength } from 'class-validator';

export class MovimientoInventarioDto {
  @IsInt() @Min(1) @Max(2147483647) cantidad!: number;
  @IsString() @MinLength(3) @MaxLength(500) motivo!: string;
}
