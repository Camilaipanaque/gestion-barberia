import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsInt,
  IsOptional,
  IsString,
  Length,
  Matches,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';

export class TurnoExcepcionDto {
  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/)
  inicio!: string;

  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/)
  fin!: string;
}

export class DiaExcepcionHorarioDto {
  @IsInt()
  @Min(0)
  @Max(6)
  diaSemana!: number;

  @IsBoolean()
  cerrado!: boolean;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(2)
  @ValidateNested({ each: true })
  @Type(() => TurnoExcepcionDto)
  turnos?: TurnoExcepcionDto[];
}

export class ExcepcionHorarioDto {
  @IsDateString({ strict: true })
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  desde!: string;

  @IsDateString({ strict: true })
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  hasta!: string;

  @IsString()
  @Length(2, 250)
  motivo!: string;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(6)
  @ValidateNested({ each: true })
  @Type(() => DiaExcepcionHorarioDto)
  horarios!: DiaExcepcionHorarioDto[];
}

export class AplicarExcepcionHorarioDto extends ExcepcionHorarioDto {
  @IsString()
  @Length(64, 64)
  tokenConfirmacion!: string;
}

export class ConfirmarRestauracionHorarioDto {
  @IsString()
  @Length(64, 64)
  tokenConfirmacion!: string;
}
