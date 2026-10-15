import { IsDateString, IsOptional, IsString, Matches, MaxLength } from 'class-validator';

export class CrearNoDisponibilidadDto {
  @IsDateString({ strict: true })
  @Matches(/(?:Z|[+-]\d{2}:\d{2})$/)
  inicio!: string;

  @IsDateString({ strict: true })
  @Matches(/(?:Z|[+-]\d{2}:\d{2})$/)
  fin!: string;

  @IsOptional()
  @IsString()
  @MaxLength(250)
  motivo?: string | null;
}
