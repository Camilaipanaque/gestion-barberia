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
  Req,
  UseGuards,
  UseInterceptors,
  UploadedFile,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { saveProductPhoto } from '../../application/product-photos';
import { AuthGuard, AuthenticatedRequest } from '../../../identidad/interface/http/auth.guard';
import { RolesGuard } from '../../../identidad/interface/http/roles.guard';
import { Roles } from '../../../identidad/interface/http/roles.decorator';
import { UserRole } from '../../../identidad/domain/user-role';
import { InventarioService } from '../../application/inventario.service';
import { CrearProductoDto } from './dto/crear-producto.dto';
import { ActualizarProductoDto } from './dto/actualizar-producto.dto';
import { MovimientoInventarioDto } from './dto/movimiento-inventario.dto';
import { ConsultaInventarioDto } from './dto/consulta-inventario.dto';

@Controller('inventario')
@UseGuards(AuthGuard, RolesGuard)
export class InventarioController {
  constructor(private readonly inventario: InventarioService) {}

  @Post('productos')
  @Roles(UserRole.ADMIN, UserRole.RECEPTION)
  crear(@Body() body: CrearProductoDto) {
    return this.inventario.crear(body);
  }

  @Get('productos')
  @Roles(UserRole.ADMIN, UserRole.RECEPTION, UserRole.BARBER)
  listar(@Query() query: ConsultaInventarioDto, @Req() request: AuthenticatedRequest) {
    return this.inventario.listar(query, request.identity.user.role !== UserRole.BARBER);
  }

  @Get('productos/stock-bajo')
  @Roles(UserRole.ADMIN, UserRole.RECEPTION)
  stockBajo() {
    return this.inventario.stockBajo();
  }

  @Get('productos/:id/movimientos')
  @Roles(UserRole.ADMIN, UserRole.RECEPTION)
  historial(@Param('id', ParseUUIDPipe) id: string) {
    return this.inventario.historial(id);
  }

  @Patch('productos/:id')
  @Roles(UserRole.ADMIN, UserRole.RECEPTION)
  actualizar(@Param('id', ParseUUIDPipe) id: string, @Body() body: ActualizarProductoDto) {
    if (!Object.keys(body).length)
      throw new BadRequestException('Envía al menos un dato para actualizar.');
    return this.inventario.actualizar(id, body);
  }

  @Post('productos/:id/imagen')
  @Roles(UserRole.ADMIN, UserRole.RECEPTION)
  @UseInterceptors(
    FileInterceptor('imagen', { limits: { fileSize: 5 * 1024 * 1024, files: 1, fields: 0 } }),
  )
  async subirImagen(
    @Param('id', ParseUUIDPipe) id: string,
    @UploadedFile() file: { buffer: Buffer; size: number },
  ) {
    await this.inventario.obtener(id);
    const photo = await saveProductPhoto(id, file);
    return this.inventario.actualizar(id, photo);
  }

  @Post('productos/:id/entradas')
  @Roles(UserRole.ADMIN, UserRole.RECEPTION)
  entrada(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: MovimientoInventarioDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.inventario.registrarEntrada(id, body, request);
  }

  @Post('productos/:id/salidas')
  @Roles(UserRole.ADMIN, UserRole.RECEPTION)
  salida(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: MovimientoInventarioDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.inventario.registrarSalida(id, body, request);
  }
}
