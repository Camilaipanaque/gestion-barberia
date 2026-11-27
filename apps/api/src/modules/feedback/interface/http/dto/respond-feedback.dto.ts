import { IsString, MaxLength, MinLength } from 'class-validator';

export class RespondFeedbackDto {
  @IsString()
  @MinLength(2)
  @MaxLength(3000)
  respuesta!: string;
}
