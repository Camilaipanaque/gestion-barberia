import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { UserRole } from '../../../identidad/domain/user-role';
import { AuthenticatedRequest, AuthGuard } from '../../../identidad/interface/http/auth.guard';
import { Roles } from '../../../identidad/interface/http/roles.decorator';
import { RolesGuard } from '../../../identidad/interface/http/roles.guard';
import { ProfesionalesService } from '../../application/profesionales.service';
import { ActualizarProfesionalDto } from './dto/actualizar-profesional.dto';
import { AsignarServiciosDto } from './dto/asignar-servicios.dto';
import { ConfigurarHorariosDto } from './dto/configurar-horarios.dto';
import { CrearNoDisponibilidadDto } from './dto/crear-no-disponibilidad.dto';
import { CrearProfesionalDto } from './dto/crear-profesional.dto';
import { ConsultaDisponibilidadDto } from './dto/consulta-disponibilidad.dto';

@Controller('profesionales')
@UseGuards(AuthGuard, RolesGuard)
export class ProfesionalesController {
  constructor(private readonly profesionales: ProfesionalesService) {}

  @Post()
  @Roles(UserRole.ADMIN, UserRole.RECEPTION)
  crear(@Body() body: CrearProfesionalDto) {
    return this.profesionales.crear(body);
  }

  @Get()
  @Roles(UserRole.ADMIN, UserRole.RECEPTION, UserRole.BARBER)
  listar(@Query('incluirInactivos') incluirInactivos: string, @Req() request: AuthenticatedRequest) {
    const staff = [UserRole.ADMIN, UserRole.RECEPTION].includes(request.identity.user.role);
    return this.profesionales.listar(staff && incluirInactivos === 'true');
  }

  @Get(':id/disponibilidad')
  @Roles(UserRole.ADMIN, UserRole.RECEPTION, UserRole.BARBER)
  consultarDisponibilidad(
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: ConsultaDisponibilidadDto,
  ) {
    return this.profesionales.consultarDisponibilidad(id, query);
  }

  @Get(':id/horarios')
  @Roles(UserRole.ADMIN, UserRole.RECEPTION, UserRole.BARBER)
  listarHorarios(@Param('id', ParseUUIDPipe) id: string) {
    return this.profesionales.listarHorarios(id);
  }

  @Get(':id')
  @Roles(UserRole.ADMIN, UserRole.RECEPTION, UserRole.BARBER)
  obtener(@Param('id', ParseUUIDPipe) id: string, @Req() request: AuthenticatedRequest) {
    const staff = [UserRole.ADMIN, UserRole.RECEPTION].includes(request.identity.user.role);
    return this.profesionales.obtener(id, staff);
  }

  @Patch(':id')
  @Roles(UserRole.ADMIN, UserRole.RECEPTION)
  actualizar(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: ActualizarProfesionalDto,
  ) {
    return this.profesionales.actualizar(id, body);
  }

  @Put(':id/servicios')
  @Roles(UserRole.ADMIN, UserRole.RECEPTION)
  asignarServicios(@Param('id', ParseUUIDPipe) id: string, @Body() body: AsignarServiciosDto) {
    return this.profesionales.asignarServicios(id, body);
  }

  @Put(':id/horarios')
  @Roles(UserRole.ADMIN, UserRole.RECEPTION)
  configurarHorarios(@Param('id', ParseUUIDPipe) id: string, @Body() body: ConfigurarHorariosDto) {
    return this.profesionales.configurarHorarios(id, body);
  }

  @Post(':id/no-disponibilidades')
  @Roles(UserRole.ADMIN, UserRole.RECEPTION)
  registrarNoDisponibilidad(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: CrearNoDisponibilidadDto,
  ) {
    return this.profesionales.registrarNoDisponibilidad(id, body);
  }
}
