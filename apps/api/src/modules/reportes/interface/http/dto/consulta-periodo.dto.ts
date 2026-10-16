import { IsDateString, IsOptional } from 'class-validator';

export class ConsultaPeriodoDto {
  @IsOptional() @IsDateString() desde?: string;
  @IsOptional() @IsDateString() hasta?: string;
}
