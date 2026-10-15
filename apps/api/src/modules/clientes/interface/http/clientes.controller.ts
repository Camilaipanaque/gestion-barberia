import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ClientesService } from '../../application/clientes.service';
import { UserRole } from '../../../identidad/domain/user-role';
import { AuthGuard } from '../../../identidad/interface/http/auth.guard';
import { Roles } from '../../../identidad/interface/http/roles.decorator';
import { RolesGuard } from '../../../identidad/interface/http/roles.guard';
import { ActualizarClienteDto } from './dto/actualizar-cliente.dto';
import { CrearClienteDto } from './dto/crear-cliente.dto';
import { ConsultaClientesDto } from './dto/consulta-clientes.dto';

@Controller('clientes')
@UseGuards(AuthGuard, RolesGuard)
export class ClientesController {
  constructor(private readonly clientes: ClientesService) {}

  @Post()
  @Roles(UserRole.ADMIN, UserRole.RECEPTION)
  crear(@Body() body: CrearClienteDto) {
    return this.clientes.crear(body);
  }

  @Get()
  @Roles(UserRole.ADMIN, UserRole.RECEPTION, UserRole.BARBER)
  listar(@Query() query: ConsultaClientesDto) {
    return this.clientes.listar(query);
  }

  @Get(':id/citas')
  @Roles(UserRole.ADMIN, UserRole.RECEPTION, UserRole.BARBER)
  historialCitas(@Param('id', ParseUUIDPipe) id: string) {
    return this.clientes.historialCitas(id);
  }

  @Get(':id/compras')
  @Roles(UserRole.ADMIN, UserRole.RECEPTION)
  historialCompras(@Param('id', ParseUUIDPipe) id: string) {
    return this.clientes.historialCompras(id);
  }

  @Patch(':id')
  @Roles(UserRole.ADMIN, UserRole.RECEPTION)
  actualizar(@Param('id', ParseUUIDPipe) id: string, @Body() body: ActualizarClienteDto) {
    if (Object.keys(body).length === 0)
      throw new BadRequestException('Envía al menos un dato para actualizar.');
    return this.clientes.actualizar(id, body);
  }
}
