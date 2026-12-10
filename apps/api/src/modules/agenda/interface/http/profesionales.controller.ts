import {
  Body,
  Controller,
  Delete,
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
import { ConfigurarHorariosDto, PrevisualizarHorariosDto } from './dto/configurar-horarios.dto';
import { CrearNoDisponibilidadDto } from './dto/crear-no-disponibilidad.dto';
import { CrearProfesionalDto } from './dto/crear-profesional.dto';
import { ConsultaDisponibilidadDto } from './dto/consulta-disponibilidad.dto';
import {
  AplicarExcepcionHorarioDto,
  ConfirmarRestauracionHorarioDto,
  ExcepcionHorarioDto,
} from './dto/excepcion-horario.dto';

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
  listar(
    @Query('incluirInactivos') incluirInactivos: string,
    @Req() request: AuthenticatedRequest,
  ) {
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

  @Get(':id/no-disponibilidades')
  @Roles(UserRole.ADMIN, UserRole.RECEPTION)
  listarNoDisponibilidades(@Param('id', ParseUUIDPipe) id: string) {
    return this.profesionales.listarNoDisponibilidades(id);
  }

  @Delete(':id/no-disponibilidades/:bloqueoId')
  @Roles(UserRole.ADMIN, UserRole.RECEPTION)
  eliminarNoDisponibilidad(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('bloqueoId', ParseUUIDPipe) bloqueoId: string,
  ) {
    return this.profesionales.eliminarNoDisponibilidad(id, bloqueoId);
  }

  @Get(':id/citas-futuras')
  @Roles(UserRole.ADMIN, UserRole.RECEPTION)
  contarCitasFuturas(@Param('id', ParseUUIDPipe) id: string) {
    return this.profesionales.contarCitasFuturas(id);
  }

  @Get(':id')
  @Roles(UserRole.ADMIN, UserRole.RECEPTION, UserRole.BARBER)
  obtener(@Param('id', ParseUUIDPipe) id: string, @Req() request: AuthenticatedRequest) {
    const staff = [UserRole.ADMIN, UserRole.RECEPTION].includes(request.identity.user.role);
    return this.profesionales.obtener(id, staff);
  }

  @Patch(':id')
  @Roles(UserRole.ADMIN, UserRole.RECEPTION)
  actualizar(@Param('id', ParseUUIDPipe) id: string, @Body() body: ActualizarProfesionalDto) {
    return this.profesionales.actualizar(id, body);
  }

  @Put(':id/servicios')
  @Roles(UserRole.ADMIN, UserRole.RECEPTION)
  asignarServicios(@Param('id', ParseUUIDPipe) id: string, @Body() body: AsignarServiciosDto) {
    return this.profesionales.asignarServicios(id, body);
  }

  @Post(':id/horarios/previsualizar')
  @Roles(UserRole.ADMIN, UserRole.RECEPTION)
  previsualizarHorarios(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: PrevisualizarHorariosDto,
  ) {
    return this.profesionales.previsualizarHorarios(id, body);
  }

  @Put(':id/horarios')
  @Roles(UserRole.ADMIN, UserRole.RECEPTION)
  configurarHorarios(@Param('id', ParseUUIDPipe) id: string, @Body() body: ConfigurarHorariosDto) {
    return this.profesionales.configurarHorarios(id, body);
  }

  @Get(':id/excepciones-horario')
  @Roles(UserRole.ADMIN)
  listarExcepcionesHorario(@Param('id', ParseUUIDPipe) id: string) {
    return this.profesionales.listarExcepcionesHorario(id);
  }

  @Post(':id/excepciones-horario/previsualizar')
  @Roles(UserRole.ADMIN)
  previsualizarExcepcionHorario(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: ExcepcionHorarioDto,
  ) {
    return this.profesionales.previsualizarExcepcionHorario(id, body);
  }

  @Post(':id/excepciones-horario')
  @Roles(UserRole.ADMIN)
  crearExcepcionHorario(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: AplicarExcepcionHorarioDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.profesionales.crearExcepcionHorario(id, body, request.identity.user.id);
  }

  @Post(':id/excepciones-horario/:excepcionId/restaurar/previsualizar')
  @Roles(UserRole.ADMIN)
  previsualizarRestauracionHorario(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('excepcionId', ParseUUIDPipe) excepcionId: string,
  ) {
    return this.profesionales.previsualizarRestauracionHorario(id, excepcionId);
  }

  @Post(':id/excepciones-horario/:excepcionId/restaurar')
  @Roles(UserRole.ADMIN)
  restaurarHorarioHabitual(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('excepcionId', ParseUUIDPipe) excepcionId: string,
    @Body() body: ConfirmarRestauracionHorarioDto,
  ) {
    return this.profesionales.restaurarHorarioHabitual(id, excepcionId, body.tokenConfirmacion);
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
