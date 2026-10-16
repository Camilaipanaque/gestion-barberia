import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query, Req, UseGuards } from '@nestjs/common';
import { UserRole } from '../../../identidad/domain/user-role';
import { AuthGuard, AuthenticatedRequest } from '../../../identidad/interface/http/auth.guard';
import { Roles } from '../../../identidad/interface/http/roles.decorator';
import { RolesGuard } from '../../../identidad/interface/http/roles.guard';
import { CrearVentaDto } from './dto/crear-venta.dto';
import { ConsultaVentasDto } from './dto/consulta-ventas.dto';
import { VentasService } from '../../application/ventas.service';

@Controller('ventas')
@UseGuards(AuthGuard, RolesGuard)
export class VentasController {
  constructor(private readonly ventas: VentasService) {}

  @Post()
  @Roles(UserRole.ADMIN, UserRole.RECEPTION)
  crear(@Body() body: CrearVentaDto, @Req() request: AuthenticatedRequest) {
    return this.ventas.crear(body, request);
  }

  @Get()
  @Roles(UserRole.ADMIN, UserRole.RECEPTION)
  listar(@Query() query: ConsultaVentasDto) {
    return this.ventas.listar(query);
  }

  @Get(':id/ticket')
  @Roles(UserRole.ADMIN, UserRole.RECEPTION)
  ticket(@Param('id', ParseUUIDPipe) id: string) {
    return this.ventas.ticket(id);
  }
}
