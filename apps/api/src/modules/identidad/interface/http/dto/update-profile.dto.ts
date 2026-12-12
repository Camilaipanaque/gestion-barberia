import { Transform } from 'class-transformer';
import { IsEmail, IsOptional, IsString, Matches, MaxLength, MinLength } from 'class-validator';
import { HUMAN_NAME_PATTERN, normalizeHumanName } from '../../../../../shared-kernel/human-name';

export class UpdateProfileDto {
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? normalizeHumanName(value) : value))
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  @Matches(HUMAN_NAME_PATTERN, { message: 'El nombre completo solo puede contener letras y separadores.' })
  fullName?: string;

  @IsOptional()
  @IsEmail()
  @MaxLength(190)
  email?: string;

  @IsOptional()
  @IsString()
  @Matches(/^\+?[0-9 ()-]{7,30}$/)
  phone?: string | null;
}
