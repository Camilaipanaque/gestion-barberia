import { IsOptional, IsString, MaxLength } from 'class-validator';

export class CancelarCitaDto {
  @IsOptional()
  @IsString()
  @MaxLength(250)
  motivo?: string | null;
}
