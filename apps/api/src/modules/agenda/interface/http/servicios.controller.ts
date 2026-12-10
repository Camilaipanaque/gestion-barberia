import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { saveServicePhoto, SERVICE_PHOTO_LIMIT } from '../../application/service-photos';
import { ServiciosService } from '../../application/servicios.service';
import { UserRole } from '../../../identidad/domain/user-role';
import { AuthenticatedRequest, AuthGuard } from '../../../identidad/interface/http/auth.guard';
import { Roles } from '../../../identidad/interface/http/roles.decorator';
import { RolesGuard } from '../../../identidad/interface/http/roles.guard';
import { ActualizarServicioDto } from './dto/actualizar-servicio.dto';
import { ConsultaServiciosDto } from './dto/consulta-servicios.dto';
import { CrearServicioDto } from './dto/crear-servicio.dto';

@Controller('servicios')
@UseGuards(AuthGuard, RolesGuard)
export class ServiciosController {
  constructor(private readonly servicios: ServiciosService) {}

  @Post('imagen')
  @Roles(UserRole.ADMIN, UserRole.RECEPTION)
  @UseInterceptors(
    FileInterceptor('imagen', { limits: { fileSize: SERVICE_PHOTO_LIMIT, files: 1, fields: 0 } }),
  )
  subirImagen(@UploadedFile() file?: { buffer: Buffer; size: number }) {
    return saveServicePhoto(file);
  }

  @Post()
  @Roles(UserRole.ADMIN, UserRole.RECEPTION)
  crear(@Body() body: CrearServicioDto) {
    return this.servicios.crear(body);
  }

  @Get()
  @Roles(UserRole.ADMIN, UserRole.RECEPTION, UserRole.BARBER)
  listar(@Query() query: ConsultaServiciosDto, @Req() request: AuthenticatedRequest) {
    const puedeVerInactivos = [UserRole.ADMIN, UserRole.RECEPTION].includes(
      request.identity.user.role,
    );
    return this.servicios.listar(query, puedeVerInactivos);
  }

  @Get(':id')
  @Roles(UserRole.ADMIN, UserRole.RECEPTION, UserRole.BARBER)
  obtener(@Param('id', ParseUUIDPipe) id: string, @Req() request: AuthenticatedRequest) {
    const puedeVerInactivo = [UserRole.ADMIN, UserRole.RECEPTION].includes(
      request.identity.user.role,
    );
    return this.servicios.obtener(id, puedeVerInactivo);
  }

  @Patch(':id')
  @Roles(UserRole.ADMIN, UserRole.RECEPTION)
  actualizar(@Param('id', ParseUUIDPipe) id: string, @Body() body: ActualizarServicioDto) {
    return this.servicios.actualizar(id, body);
  }

  @Delete(':id')
  @Roles(UserRole.ADMIN)
  eliminar(@Param('id', ParseUUIDPipe) id: string) {
    return this.servicios.eliminar(id);
  }
}
