import { IsDateString, Matches } from 'class-validator';

export class ReprogramarCitaDto {
  @IsDateString({ strict: true })
  @Matches(/(?:Z|[+-]\d{2}:\d{2})$/)
  fechaHora!: string;
}
