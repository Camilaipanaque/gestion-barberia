import { Type } from 'class-transformer';
import { IsDateString, IsInt, IsOptional, Max, Min } from 'class-validator';

export class ConsultaFrecuentesDto {
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100) minVisitas?: number = 3;
  @IsOptional() @IsDateString() desde?: string;
  @IsOptional() @IsDateString() hasta?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) pagina?: number = 1;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100) limite?: number = 20;
}
