import { IsDateString, IsOptional, IsString, IsUUID, Matches, MaxLength } from 'class-validator';

export class CrearCitaClienteDto {
  @IsUUID()
  profesionalId!: string;

  @IsUUID()
  servicioId!: string;

  @IsDateString({ strict: true })
  @Matches(/(?:Z|[+-]\d{2}:\d{2})$/)
  fechaHora!: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  notas?: string | null;
}
