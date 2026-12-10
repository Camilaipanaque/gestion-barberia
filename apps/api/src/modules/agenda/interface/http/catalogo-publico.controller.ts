import { Controller, Get, Param, ParseUUIDPipe, Query, Res } from '@nestjs/common';
import { Response } from 'express';
import { servicePhotoPath } from '../../application/service-photos';
import { ProfesionalesService } from '../../application/profesionales.service';
import { ServiciosService } from '../../application/servicios.service';
import { ConsultaDisponibilidadDto } from './dto/consulta-disponibilidad.dto';

@Controller('publico')
export class CatalogoPublicoController {
  constructor(
    private readonly servicios: ServiciosService,
    private readonly profesionales: ProfesionalesService,
  ) {}

  @Get('servicios/imagenes/:name')
  obtenerImagen(@Param('name') name: string, @Res() response: Response) {
    response.setHeader('X-Content-Type-Options', 'nosniff');
    response.setHeader('Cache-Control', 'public, max-age=86400');
    response.sendFile(servicePhotoPath(name), (error) => {
      if (error && !response.headersSent)
        response.status(404).json({ message: 'Fotografía no encontrada.' });
    });
  }

  @Get('servicios')
  async listarServicios() {
    const first = await this.servicios.listar({ pagina: 1, limite: 100, activo: true }, false);
    const items = [...first.items];
    for (let pagina = 2; pagina <= first.paginas; pagina++) {
      const next = await this.servicios.listar({ pagina, limite: 100, activo: true }, false);
      items.push(...next.items);
    }
    return items.map(
      ({
        id,
        nombre,
        descripcion,
        precio,
        duracionMinutos,
        categoria,
        publico,
        imagen,
        imagenAlt,
      }) => ({
        id,
        nombre,
        descripcion,
        precio,
        duracionMinutos,
        categoria,
        publico,
        imagen,
        imagenAlt,
      }),
    );
  }

  @Get('profesionales')
  async listarProfesionales() {
    const items = await this.profesionales.listar();
    return items.map(({ id, nombre, usuario, especialidad, descripcion, servicios }) => ({
      id,
      nombre: nombre || usuario?.fullName || 'Profesional',
      especialidad,
      descripcion,
      servicios: servicios.map(({ id: servicioId, nombre, duracionMinutos, precio }) => ({
        id: servicioId,
        nombre,
        duracionMinutos,
        precio,
      })),
    }));
  }

  @Get('profesionales/:id/disponibilidad')
  consultarDisponibilidad(
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: ConsultaDisponibilidadDto,
  ) {
    return this.profesionales.consultarDisponibilidad(id, query);
  }
}
