import { IsDateString, IsOptional, IsUUID, Matches } from 'class-validator';

export class ConsultaDisponibilidadDto {
  @IsDateString({ strict: true })
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  fecha!: string;

  @IsOptional()
  @IsUUID()
  servicioId?: string;
}
