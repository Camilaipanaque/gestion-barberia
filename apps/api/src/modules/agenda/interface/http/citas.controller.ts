import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { UserRole } from '../../../identidad/domain/user-role';
import { AuthenticatedRequest, AuthGuard } from '../../../identidad/interface/http/auth.guard';
import { Roles } from '../../../identidad/interface/http/roles.decorator';
import { RolesGuard } from '../../../identidad/interface/http/roles.guard';
import { CitasService } from '../../application/citas.service';
import { CancelarCitaDto } from './dto/cancelar-cita.dto';
import { ConsultaCitasDto } from './dto/consulta-citas.dto';
import { CrearCitaDto } from './dto/crear-cita.dto';
import { CrearCitaClienteDto } from './dto/crear-cita-cliente.dto';
import { ReprogramarCitaDto } from './dto/reprogramar-cita.dto';

@Controller('citas')
@UseGuards(AuthGuard, RolesGuard)
export class CitasController {
  constructor(private readonly citas: CitasService) {}

  @Post()
  @Roles(UserRole.ADMIN, UserRole.RECEPTION)
  crear(@Body() body: CrearCitaDto) {
    return this.citas.crear(body);
  }

  @Get('mias')
  @Roles(UserRole.CLIENT)
  listarMisCitas(@Query() query: ConsultaCitasDto, @Req() request: AuthenticatedRequest) {
    return this.citas.listar(query, request.identity);
  }

  @Post('mias')
  @Roles(UserRole.CLIENT)
  crearMiCita(@Body() body: CrearCitaClienteDto, @Req() request: AuthenticatedRequest) {
    const clientId = request.identity.user.clientId;
    if (!clientId) throw new ForbiddenException('La cuenta no tiene un perfil de cliente asociado.');
    return this.citas.crearParaCliente(clientId, body);
  }

  @Patch('mias/:id/cancelar')
  @Roles(UserRole.CLIENT)
  cancelarMiCita(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: CancelarCitaDto = {},
    @Req() request: AuthenticatedRequest,
  ) {
    const clientId = request.identity.user.clientId;
    if (!clientId) throw new ForbiddenException('La cuenta no tiene un perfil de cliente asociado.');
    return this.citas.cancelarParaCliente(id, clientId, body);
  }

  @Get()
  @Roles(UserRole.ADMIN, UserRole.RECEPTION, UserRole.BARBER)
  listar(@Query() query: ConsultaCitasDto, @Req() request: AuthenticatedRequest) {
    return this.citas.listar(query, request.identity);
  }

  @Get(':id')
  @Roles(UserRole.ADMIN, UserRole.RECEPTION, UserRole.BARBER)
  obtener(@Param('id', ParseUUIDPipe) id: string, @Req() request: AuthenticatedRequest) {
    return this.citas.obtener(id, request.identity);
  }

  @Patch(':id/reprogramar')
  @Roles(UserRole.ADMIN, UserRole.RECEPTION)
  reprogramar(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: ReprogramarCitaDto,
  ) {
    return this.citas.reprogramar(id, body);
  }

  @Patch(':id/cancelar')
  @Roles(UserRole.ADMIN, UserRole.RECEPTION)
  cancelar(@Param('id', ParseUUIDPipe) id: string, @Body() body: CancelarCitaDto = {}) {
    return this.citas.cancelar(id, body);
  }

  @Patch(':id/confirmar')
  @Roles(UserRole.ADMIN, UserRole.RECEPTION)
  confirmar(@Param('id', ParseUUIDPipe) id: string) {
    return this.citas.confirmar(id);
  }

  @Patch(':id/finalizar')
  @Roles(UserRole.ADMIN, UserRole.RECEPTION, UserRole.BARBER)
  finalizar(@Param('id', ParseUUIDPipe) id: string, @Req() request: AuthenticatedRequest) {
    return this.citas.finalizar(id, request.identity);
  }
}
