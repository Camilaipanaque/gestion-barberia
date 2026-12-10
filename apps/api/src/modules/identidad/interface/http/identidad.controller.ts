import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { IdentidadService } from '../../application/identidad.service';
import { UserRole } from '../../domain/user-role';
import { AuthGuard, AuthenticatedRequest } from './auth.guard';
import { CreateUserDto } from './dto/create-user.dto';
import { LoginDto } from './dto/login.dto';
import { UpdateProfileDto } from './dto/update-profile.dto';
import { RegisterClientDto } from './dto/register-client.dto';
import { Roles } from './roles.decorator';
import { RolesGuard } from './roles.guard';

@Controller('identidad')
export class IdentidadController {
  constructor(private readonly identidad: IdentidadService) {}

  @Post('sesiones')
  @HttpCode(HttpStatus.OK)
  login(@Body() body: LoginDto) {
    return this.identidad.login(body.email, body.password);
  }

  @Post('clientes/registro')
  registerClient(@Body() body: RegisterClientDto) {
    return this.identidad.registerClient(body);
  }

  @Post('usuarios')
  @UseGuards(AuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  createUser(@Body() body: CreateUserDto) {
    return this.identidad.createUser(body);
  }

  @Post('sesiones/cerrar')
  @HttpCode(HttpStatus.NO_CONTENT)
  @UseGuards(AuthGuard)
  async logout(@Req() request: AuthenticatedRequest): Promise<void> {
    await this.identidad.logout(request.identity.sessionId);
  }

  @Get('perfil')
  @UseGuards(AuthGuard)
  profile(@Req() request: AuthenticatedRequest) {
    return request.identity.user;
  }

  @Patch('perfil')
  @UseGuards(AuthGuard)
  updateProfile(@Req() request: AuthenticatedRequest, @Body() body: UpdateProfileDto) {
    if (Object.keys(body).length === 0)
      throw new BadRequestException('Envía al menos un dato para actualizar.');
    return this.identidad.updateProfile(request.identity.user.id, body);
  }
}
