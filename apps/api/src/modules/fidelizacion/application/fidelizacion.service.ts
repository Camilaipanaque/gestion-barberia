import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { AuthenticatedRequest } from '../../identidad/interface/http/auth.guard';
import { ClienteEntity } from '../../clientes/infrastructure/persistence/cliente.entity';
import { CrearPromocionDto } from '../interface/http/dto/crear-promocion.dto';
import { ConsultaFrecuentesDto } from '../interface/http/dto/consulta-frecuentes.dto';
import { PromocionClienteEntity } from '../infrastructure/persistence/promocion-cliente.entity';
import { TipoDescuento } from '../domain/tipo-descuento';

@Injectable()
export class FidelizacionService {
  constructor(
    @InjectRepository(PromocionClienteEntity)
    private readonly promociones: Repository<PromocionClienteEntity>,
    private readonly dataSource: DataSource,
  ) {}

  async clientesFrecuentes(query: ConsultaFrecuentesDto) {
    const desde =
      query.desde ??
      new Date(new Date().getFullYear(), new Date().getMonth() - 2, 1).toISOString().slice(0, 10);
    const hasta = query.hasta ?? new Date().toISOString().slice(0, 10);
    if (desde > hasta)
      throw new BadRequestException('La fecha inicial debe ser anterior o igual a la fecha final.');
    const limite = query.limite ?? 20;
    const pagina = query.pagina ?? 1;
    const params = [`${desde} 00:00:00`, `${hasta} 23:59:59`, query.minVisitas ?? 3];
    const items = await this.dataSource.query(
      `SELECT c.id, c.first_name AS nombres, c.last_name AS apellidos, c.telefono AS telefono,
              visits.visitas, visits.ultimaVisita,
              COALESCE(sales.ventas, 0) AS ventas, COALESCE(sales.gastoTotal, 0) AS gastoTotal
       FROM clients c
       INNER JOIN (
         SELECT client_id, COUNT(*) AS visitas, MAX(starts_at) AS ultimaVisita
         FROM appointments
         WHERE status = 'finalizada' AND starts_at >= ? AND starts_at <= ?
         GROUP BY client_id HAVING COUNT(*) >= ?
       ) visits ON visits.client_id = c.id
       LEFT JOIN (
         SELECT client_id, COUNT(*) AS ventas, SUM(total) AS gastoTotal
         FROM sales WHERE status = 'pagada' AND created_at >= ? AND created_at <= ?
         GROUP BY client_id
       ) sales ON sales.client_id = c.id
       WHERE c.activo = 1
       ORDER BY visits.visitas DESC, visits.ultimaVisita DESC
       LIMIT ? OFFSET ?`,
      [...params, params[0], params[1], limite, (pagina - 1) * limite],
    );
    const [count] = await this.dataSource.query(
      `SELECT COUNT(*) AS total FROM (
         SELECT client_id FROM appointments
         WHERE status = 'finalizada' AND starts_at >= ? AND starts_at <= ?
         GROUP BY client_id HAVING COUNT(*) >= ?
       ) frequent JOIN clients c ON c.id = frequent.client_id WHERE c.activo = 1`,
      params,
    );
    const total = Number(count.total);
    return {
      items,
      desde,
      hasta,
      minVisitas: query.minVisitas ?? 3,
      pagina,
      limite,
      total,
      paginas: Math.ceil(total / limite),
    };
  }

  async crearPromocion(input: CrearPromocionDto, request: AuthenticatedRequest) {
    const cliente = await this.dataSource
      .getRepository(ClienteEntity)
      .findOne({ where: { id: input.clienteId, activo: true } });
    if (!cliente) throw new NotFoundException('No se encontró el cliente activo.');
    if (input.validaDesde > input.validaHasta)
      throw new BadRequestException(
        'La vigencia inicial debe ser anterior o igual a la fecha final.',
      );
    if (input.tipoDescuento === TipoDescuento.PORCENTAJE && input.valorDescuento > 100) {
      throw new BadRequestException('El descuento porcentual no puede superar el 100%.');
    }
    const promocion = this.promociones.create({
      cliente,
      nombre: input.nombre.trim(),
      descripcion: input.descripcion?.trim() || null,
      tipoDescuento: input.tipoDescuento,
      valorDescuento: input.valorDescuento.toFixed(2),
      validaDesde: input.validaDesde.slice(0, 10),
      validaHasta: input.validaHasta.slice(0, 10),
      estado: 'activa',
      creadaPor: { id: request.identity.user.id } as never,
    });
    return this.promociones.save(promocion);
  }

  listarPromociones(clienteId?: string) {
    return this.promociones.find({
      where: clienteId ? { cliente: { id: clienteId } } : {},
      relations: { cliente: true, creadaPor: true },
      order: { creadaEn: 'DESC' },
      take: 100,
    });
  }
}
