import {
  Body,
  Controller,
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
