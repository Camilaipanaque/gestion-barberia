import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsInt,
  IsString,
  Length,
  Matches,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';

export class IntervaloHorarioDto {
  @IsInt()
  @Min(0)
  @Max(6)
  diaSemana!: number;

  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/)
  inicio!: string;

  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/)
  fin!: string;
}

export class PrevisualizarHorariosDto {
  @IsArray()
  @ArrayMaxSize(70)
  @ValidateNested({ each: true })
  @Type(() => IntervaloHorarioDto)
  horarios!: IntervaloHorarioDto[];
}

export class ConfigurarHorariosDto extends PrevisualizarHorariosDto {
  @IsString()
  @Length(64, 64)
  tokenConfirmacion!: string;
}
