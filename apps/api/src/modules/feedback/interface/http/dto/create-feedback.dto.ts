import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
} from 'class-validator';
import { FeedbackType } from '../../../infrastructure/persistence/customer-feedback.entity';

export class CreateFeedbackDto {
  @IsIn(['opinion', 'suggestion', 'complaint'])
  tipo!: FeedbackType;

  @ValidateIf((value: CreateFeedbackDto) => value.tipo === 'opinion')
  @IsInt()
  @Min(1)
  @Max(5)
  calificacion?: number;

  @ValidateIf((value: CreateFeedbackDto) => value.tipo !== 'opinion')
  @IsOptional()
  @IsString()
  @MaxLength(160)
  asunto?: string;

  @IsString()
  @MinLength(10)
  @MaxLength(3000)
  mensaje!: string;
}
