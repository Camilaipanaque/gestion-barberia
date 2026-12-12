import {
  IsEmail,
  IsEnum,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';
import { Transform } from 'class-transformer';
import { UserRole } from '../../../domain/user-role';
import { HUMAN_NAME_PATTERN, normalizeHumanName } from '../../../../../shared-kernel/human-name';

export class CreateUserDto {
  @Transform(({ value }) => (typeof value === 'string' ? normalizeHumanName(value) : value))
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  @Matches(HUMAN_NAME_PATTERN, { message: 'El nombre completo solo puede contener letras y separadores.' })
  fullName!: string;

  @IsEmail()
  @MaxLength(190)
  email!: string;

  @IsString()
  @MinLength(12)
  @MaxLength(128)
  password!: string;

  @IsOptional()
  @IsString()
  @Matches(/^\+?[0-9 ()-]{7,30}$/)
  phone?: string;

  @IsEnum(UserRole)
  role!: UserRole;
}
