import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { randomBytes } from 'node:crypto';
import { DataSource, In, Repository } from 'typeorm';
import { ClienteEntity } from '../../clientes/infrastructure/persistence/cliente.entity';
import { ServicioEntity } from '../../agenda/infrastructure/persistence/servicio.entity';
import { ProductoEntity } from '../../inventario/infrastructure/persistence/producto.entity';
import { MovimientoInventarioEntity } from '../../inventario/infrastructure/persistence/movimiento-inventario.entity';
import { TipoMovimientoInventario } from '../../inventario/domain/tipo-movimiento';
import { AuthenticatedRequest } from '../../identidad/interface/http/auth.guard';
import { CrearVentaDto, ItemVentaDto } from '../interface/http/dto/crear-venta.dto';
import { ConsultaVentasDto } from '../interface/http/dto/consulta-ventas.dto';
import { TipoItemVenta } from '../domain/tipo-item-venta';
import { VentaEntity } from '../infrastructure/persistence/venta.entity';
import { VentaDetalleEntity } from '../infrastructure/persistence/venta-detalle.entity';

type ItemCalculado = {
  input: ItemVentaDto;
  tipo: TipoItemVenta;
  nombre: string;
  sku: string | null;
  precio: number;
  producto?: ProductoEntity;
  servicio?: ServicioEntity;
};

@Injectable()
export class VentasService {
  constructor(
    @InjectRepository(VentaEntity) private readonly ventas: Repository<VentaEntity>,
    private readonly dataSource: DataSource,
  ) {}

  async crear(input: CrearVentaDto, request: AuthenticatedRequest) {
    return this.dataSource.transaction(async (manager) => {
      const cliente = input.clienteId
        ? await manager.getRepository(ClienteEntity).findOne({ where: { id: input.clienteId, activo: true } })
        : null;
      if (input.clienteId && !cliente) throw new NotFoundException('No se encontró el cliente activo.');

      const productQuantities = new Map<string, number>();
      for (const item of input.items) {
        if (item.tipo === TipoItemVenta.PRODUCTO) {
          productQuantities.set(item.referenciaId, (productQuantities.get(item.referenciaId) ?? 0) + item.cantidad);
        }
      }

      const products = new Map<string, ProductoEntity>();
      const productRepo = manager.getRepository(ProductoEntity);
      for (const id of [...productQuantities.keys()].sort()) {
        const product = await productRepo.findOne({
          where: { id, activo: true },
          lock: { mode: 'pessimistic_write' },
        });
        if (!product) throw new NotFoundException('Uno de los productos ya no está disponible.');
        const cantidad = productQuantities.get(id)!;
        if (product.stock < cantidad) throw new BadRequestException(`Stock insuficiente para ${product.nombre}. Disponible: ${product.stock}.`);
        products.set(id, product);
      }

      const serviceIds = [...new Set(input.items.filter((item) => item.tipo === TipoItemVenta.SERVICIO).map((item) => item.referenciaId))];
      const services = serviceIds.length
        ? await manager.getRepository(ServicioEntity).find({ where: { id: In(serviceIds), activo: true } })
        : [];
      const serviceMap = new Map(services.map((service) => [service.id, service]));

      const calculated: ItemCalculado[] = input.items.map((item) => {
        if (item.tipo === TipoItemVenta.PRODUCTO) {
          const product = products.get(item.referenciaId);
          if (!product) throw new NotFoundException('No se encontró uno de los productos.');
          return { input: item, tipo: item.tipo, nombre: product.nombre, sku: product.sku, precio: Number(product.precio), producto: product };
        }
        const service = serviceMap.get(item.referenciaId);
        if (!service) throw new NotFoundException('No se encontró uno de los servicios activos.');
        return { input: item, tipo: item.tipo, nombre: service.nombre, sku: null, precio: Number(service.precio), servicio: service };
      });

      const totalCents = calculated.reduce((sum, item) => sum + Math.round(item.precio * 100) * item.input.cantidad, 0);
      if (totalCents > 9999999999) throw new BadRequestException('El total de la venta supera el máximo permitido.');
      const ticketCode = this.generarCodigoTicket();
      const ventaRepo = manager.getRepository(VentaEntity);
      const venta = await ventaRepo.save(ventaRepo.create({
        codigoTicket: ticketCode,
        cliente,
        cajero: { id: request.identity.user.id } as never,
        total: (totalCents / 100).toFixed(2),
        metodoPago: input.metodoPago,
        estado: 'pagada',
      }));

      const detalleRepo = manager.getRepository(VentaDetalleEntity);
      const details = calculated.map((item) => detalleRepo.create({
        venta,
        tipo: item.tipo,
        producto: item.producto ?? null,
        servicio: item.servicio ?? null,
        nombreItem: item.nombre,
        skuItem: item.sku,
        cantidad: item.input.cantidad,
        precioUnitario: (Math.round(item.precio * 100) / 100).toFixed(2),
        totalLinea: ((Math.round(item.precio * 100) * item.input.cantidad) / 100).toFixed(2),
      }));
      await detalleRepo.save(details);

      const movementRepo = manager.getRepository(MovimientoInventarioEntity);
      for (const [id, cantidad] of productQuantities) {
        const product = products.get(id)!;
        product.stock -= cantidad;
        await productRepo.save(product);
        await movementRepo.save(movementRepo.create({
          producto: product,
          tipo: TipoMovimientoInventario.SALIDA,
          cantidad,
          motivo: `Venta ${ticketCode}`,
          referencia: ticketCode,
          usuario: { id: request.identity.user.id } as never,
        }));
      }

      return { ...venta, detalles: details };
    });
  }

  async listar(query: ConsultaVentasDto) {
    const pagina = query.pagina ?? 1;
    const limite = query.limite ?? 20;
    const qb = this.ventas.createQueryBuilder('venta')
      .leftJoinAndSelect('venta.cliente', 'cliente')
      .leftJoinAndSelect('venta.cajero', 'cajero')
      .leftJoinAndSelect('venta.detalles', 'detalle');
    if (query.desde) qb.andWhere('venta.created_at >= :desde', { desde: `${query.desde} 00:00:00` });
    if (query.hasta) qb.andWhere('venta.created_at <= :hasta', { hasta: `${query.hasta} 23:59:59` });
    if (query.codigoTicket?.trim()) qb.andWhere('venta.ticket_code LIKE :ticket', { ticket: `%${query.codigoTicket.trim()}%` });
    const [items, total] = await qb.orderBy('venta.created_at', 'DESC')
      .skip((pagina - 1) * limite).take(limite).getManyAndCount();
    return { items, pagina, limite, total, paginas: Math.ceil(total / limite) };
  }

  async ticket(id: string) {
    const venta = await this.ventas.findOne({
      where: [{ id }, { codigoTicket: id }],
      relations: { cliente: true, cajero: true, detalles: true },
    });
    if (!venta) throw new NotFoundException('No se encontró la venta.');
    return {
      id: venta.id,
      codigoTicket: venta.codigoTicket,
      fecha: venta.creadoEn,
      cliente: venta.cliente ? `${venta.cliente.nombres} ${venta.cliente.apellidos}` : 'Público general',
      cajero: venta.cajero.fullName,
      metodoPago: venta.metodoPago,
      estado: venta.estado,
      total: venta.total,
      detalles: venta.detalles.map((item) => ({
        tipo: item.tipo,
        nombre: item.nombreItem,
        sku: item.skuItem,
        cantidad: item.cantidad,
        precioUnitario: item.precioUnitario,
        total: item.totalLinea,
      })),
    };
  }

  private generarCodigoTicket(): string {
    const fecha = new Date().toISOString().replace(/[-:TZ.]/g, '').slice(0, 14);
    return `V-${fecha}-${randomBytes(3).toString('hex').toUpperCase()}`;
  }
}
