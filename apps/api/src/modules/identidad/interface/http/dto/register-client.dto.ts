import { IsEmail, IsString, Matches, MaxLength, MinLength } from 'class-validator';
import { Transform } from 'class-transformer';
import { HUMAN_NAME_PATTERN, normalizeHumanName } from '../../../../../shared-kernel/human-name';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

export class RegisterClientDto {
  @Transform(({ value }) => (typeof value === 'string' ? normalizeHumanName(value) : value))
  @IsString()
  @MinLength(2, { message: 'Los nombres deben tener al menos 2 caracteres.' })
  @MaxLength(80, { message: 'Los nombres no pueden superar los 80 caracteres.' })
  @Matches(HUMAN_NAME_PATTERN, { message: 'Los nombres solo pueden contener letras y separadores.' })
  nombres!: string;

  @Transform(({ value }) => (typeof value === 'string' ? normalizeHumanName(value) : value))
  @IsString()
  @MinLength(2, { message: 'Los apellidos deben tener al menos 2 caracteres.' })
  @MaxLength(100, { message: 'Los apellidos no pueden superar los 100 caracteres.' })
  @Matches(HUMAN_NAME_PATTERN, { message: 'Los apellidos solo pueden contener letras y separadores.' })
  apellidos!: string;

  @Transform(trim)
  @IsString({ message: 'El DNI debe enviarse como texto.' })
  @Matches(/^[0-9]{8}$/, { message: 'El DNI debe contener exactamente 8 dígitos.' })
  dni!: string;

  @Transform(trim)
  @IsEmail({}, { message: 'Ingresa un correo electrónico válido.' })
  @MaxLength(190)
  email!: string;

  @Transform(trim)
  @IsString()
  @MaxLength(30, { message: 'El teléfono no puede superar los 30 caracteres.' })
  @Matches(/^\+?[0-9 ()-]{7,30}$/, { message: 'Ingresa un teléfono válido de 7 a 30 caracteres.' })
  telefono!: string;

  @IsString()
  @MinLength(8, { message: 'La contraseña debe tener al menos 8 caracteres.' })
  @MaxLength(128, { message: 'La contraseña no puede superar los 128 caracteres.' })
  password!: string;

  @IsString({ message: 'Confirma tu contraseña.' })
  @MaxLength(128)
  confirmPassword!: string;
}
