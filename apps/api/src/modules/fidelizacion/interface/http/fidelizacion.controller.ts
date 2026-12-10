import { Body, Controller, Get, Post, Query, Req, UseGuards } from '@nestjs/common';
import { UserRole } from '../../../identidad/domain/user-role';
import { AuthGuard, AuthenticatedRequest } from '../../../identidad/interface/http/auth.guard';
import { Roles } from '../../../identidad/interface/http/roles.decorator';
import { RolesGuard } from '../../../identidad/interface/http/roles.guard';
import { CrearPromocionDto } from './dto/crear-promocion.dto';
import { ConsultaFrecuentesDto } from './dto/consulta-frecuentes.dto';
import { FidelizacionService } from '../../application/fidelizacion.service';

@Controller('fidelizacion')
@UseGuards(AuthGuard, RolesGuard)
@Roles(UserRole.ADMIN, UserRole.RECEPTION)
export class FidelizacionController {
  constructor(private readonly fidelizacion: FidelizacionService) {}

  @Get('clientes-frecuentes') clientesFrecuentes(@Query() query: ConsultaFrecuentesDto) {
    return this.fidelizacion.clientesFrecuentes(query);
  }

  @Post('promociones') crearPromocion(
    @Body() body: CrearPromocionDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.fidelizacion.crearPromocion(body, request);
  }

  @Get('promociones') promociones(@Query('clienteId') clienteId?: string) {
    return this.fidelizacion.listarPromociones(clienteId);
  }
}
