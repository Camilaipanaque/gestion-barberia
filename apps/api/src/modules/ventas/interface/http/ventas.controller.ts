import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Headers,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Req,
  UseGuards,
  Patch,
} from '@nestjs/common';
import { isUUID } from 'class-validator';
import { UserRole } from '../../../identidad/domain/user-role';
import { AuthGuard, AuthenticatedRequest } from '../../../identidad/interface/http/auth.guard';
import { Roles } from '../../../identidad/interface/http/roles.decorator';
import { RolesGuard } from '../../../identidad/interface/http/roles.guard';
import { CrearVentaDto } from './dto/crear-venta.dto';
import { ConsultaVentasDto } from './dto/consulta-ventas.dto';
import { ActualizarPedidoDto } from './dto/actualizar-pedido.dto';
import { ConfirmarPagoDto } from './dto/confirmar-pago.dto';
import { CrearPedidoTiendaDto } from './dto/crear-pedido-tienda.dto';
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

  @Post('tienda')
  @Roles(UserRole.CLIENT)
  crearPedidoTienda(
    @Body() body: CrearPedidoTiendaDto,
    @Headers('idempotency-key') key: string,
    @Req() request: AuthenticatedRequest,
  ) {
    if (!key || !isUUID(key))
      throw new BadRequestException('Envía una clave idempotente UUID para este pedido.');
    return this.ventas.crearPedidoCliente(body, request, key);
  }

  @Get()
  @Roles(UserRole.ADMIN, UserRole.RECEPTION)
  listar(@Query() query: ConsultaVentasDto) {
    return this.ventas.listar(query);
  }

  @Patch(':id/estado')
  @Roles(UserRole.ADMIN, UserRole.RECEPTION)
  actualizarPedido(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: ActualizarPedidoDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.ventas.actualizarPedido(id, body, request);
  }

  @Post(':id/confirmar-pago')
  @Roles(UserRole.ADMIN)
  confirmarPago(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: ConfirmarPagoDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.ventas.confirmarPago(id, body, request);
  }

  @Get(':id/ticket')
  @Roles(UserRole.ADMIN, UserRole.RECEPTION)
  ticket(@Param('id', ParseUUIDPipe) id: string) {
    return this.ventas.ticket(id);
  }
}
