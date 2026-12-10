import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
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
import { MetodoPago } from '../domain/metodo-pago';
import { VentaEntity } from '../infrastructure/persistence/venta.entity';
import { VentaDetalleEntity } from '../infrastructure/persistence/venta-detalle.entity';
import { ActualizarPedidoDto } from '../interface/http/dto/actualizar-pedido.dto';
import { CrearPedidoTiendaDto } from '../interface/http/dto/crear-pedido-tienda.dto';
import { ConfirmarPagoDto } from '../interface/http/dto/confirmar-pago.dto';
import { ACTIVE_PRODUCT_RESERVATION_PREDICATE } from '../../inventario/domain/reservas-productos';
import { UserRole } from '../../identidad/domain/user-role';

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

  async crear(
    input: CrearVentaDto,
    request: AuthenticatedRequest,
    clienteForzado?: string,
    estado = 'pagada',
  ) {
    return this.dataSource.transaction(async (manager) => {
      const clienteId = clienteForzado ?? input.clienteId;
      const cliente = clienteId
        ? await manager
            .getRepository(ClienteEntity)
            .findOne({ where: { id: clienteId, activo: true } })
        : null;
      if (clienteId && !cliente) throw new NotFoundException('No se encontró el cliente activo.');

      const productQuantities = new Map<string, number>();
      for (const item of input.items) {
        if (item.tipo === TipoItemVenta.PRODUCTO) {
          productQuantities.set(
            item.referenciaId,
            (productQuantities.get(item.referenciaId) ?? 0) + item.cantidad,
          );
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
        if (product.sku.toUpperCase().startsWith('DEMO-'))
          throw new BadRequestException('Los productos demo no se pueden vender.');
        products.set(id, product);
      }

      const productIds = [...productQuantities.keys()];
      const pendingReservations = productIds.length
        ? ((await manager.query(
            `SELECT si.product_id AS productId, SUM(si.quantity) AS reserved FROM sale_items si JOIN sales s ON s.id=si.sale_id WHERE ${ACTIVE_PRODUCT_RESERVATION_PREDICATE} AND si.product_id IN (${productIds.map(() => '?').join(',')}) GROUP BY si.product_id`,
            productIds,
          )) as Array<{ productId: string; reserved: string | number }>)
        : [];
      const reservedByProduct = new Map(
        pendingReservations.map((row) => [row.productId, Number(row.reserved)]),
      );
      for (const [id, cantidad] of productQuantities) {
        const product = products.get(id)!;
        const disponible = Math.max(0, product.stock - (reservedByProduct.get(id) ?? 0));
        if (cantidad > disponible)
          throw new BadRequestException(
            `Stock disponible insuficiente para ${product.nombre}. Disponible: ${disponible}.`,
          );
      }

      const serviceIds = [
        ...new Set(
          input.items
            .filter((item) => item.tipo === TipoItemVenta.SERVICIO)
            .map((item) => item.referenciaId),
        ),
      ];
      const services = serviceIds.length
        ? await manager
            .getRepository(ServicioEntity)
            .find({ where: { id: In(serviceIds), activo: true } })
        : [];
      const serviceMap = new Map(services.map((service) => [service.id, service]));

      const calculated: ItemCalculado[] = input.items.map((item) => {
        if (item.tipo === TipoItemVenta.PRODUCTO) {
          const product = products.get(item.referenciaId);
          if (!product) throw new NotFoundException('No se encontró uno de los productos.');
          return {
            input: item,
            tipo: item.tipo,
            nombre: product.nombre,
            sku: product.sku,
            precio: Number(product.precio),
            producto: product,
          };
        }
        const service = serviceMap.get(item.referenciaId);
        if (!service) throw new NotFoundException('No se encontró uno de los servicios activos.');
        return {
          input: item,
          tipo: item.tipo,
          nombre: service.nombre,
          sku: null,
          precio: Number(service.precio),
          servicio: service,
        };
      });

      const totalCents = calculated.reduce(
        (sum, item) => sum + Math.round(item.precio * 100) * item.input.cantidad,
        0,
      );
      if (totalCents > 9999999999)
        throw new BadRequestException('El total de la venta supera el máximo permitido.');
      const ticketCode = this.generarCodigoTicket();
      const ventaRepo = manager.getRepository(VentaEntity);
      const venta = await ventaRepo.save(
        ventaRepo.create({
          codigoTicket: ticketCode,
          cliente,
          cajero: { id: request.identity.user.id } as never,
          total: (totalCents / 100).toFixed(2),
          metodoPago: input.metodoPago,
          estado,
          pagadoEn: estado === 'pagada' ? new Date() : null,
          pagadoPor: estado === 'pagada' ? ({ id: request.identity.user.id } as never) : null,
        }),
      );

      const detalleRepo = manager.getRepository(VentaDetalleEntity);
      const details = calculated.map((item) =>
        detalleRepo.create({
          venta,
          tipo: item.tipo,
          producto: item.producto ?? null,
          servicio: item.servicio ?? null,
          nombreItem: item.nombre,
          skuItem: item.sku,
          cantidad: item.input.cantidad,
          precioUnitario: (Math.round(item.precio * 100) / 100).toFixed(2),
          totalLinea: ((Math.round(item.precio * 100) * item.input.cantidad) / 100).toFixed(2),
        }),
      );
      await detalleRepo.save(details);

      const movementRepo = manager.getRepository(MovimientoInventarioEntity);
      for (const [id, cantidad] of productQuantities) {
        const product = products.get(id)!;
        product.stock -= cantidad;
        await productRepo.save(product);
        await movementRepo.save(
          movementRepo.create({
            producto: product,
            tipo: TipoMovimientoInventario.SALIDA,
            cantidad,
            motivo: `Venta ${ticketCode}`,
            referencia: ticketCode,
            usuario: { id: request.identity.user.id } as never,
          }),
        );
      }

      return { ...venta, detalles: details };
    });
  }

  async crearPedidoCliente(
    input: CrearPedidoTiendaDto,
    request: AuthenticatedRequest,
    idempotencyKey: string,
  ) {
    const clientId = request.identity.user.clientId;
    if (!clientId)
      throw new BadRequestException('La cuenta no tiene un perfil de cliente asociado.');
    const quantities = new Map<string, number>();
    for (const item of input.items)
      quantities.set(item.referenciaId, (quantities.get(item.referenciaId) ?? 0) + item.cantidad);
    const code = `P-${idempotencyKey.replaceAll('-', '').toUpperCase()}`;
    try {
      return await this.dataSource.transaction(async (manager) => {
        const sales = manager.getRepository(VentaEntity);
        const earlier = await this.findIdempotentOrder(sales, code, clientId, quantities);
        if (earlier) return earlier;
        const client = await manager
          .getRepository(ClienteEntity)
          .findOne({ where: { id: clientId, activo: true } });
        if (!client) throw new NotFoundException('No se encontró un perfil de cliente activo.');
        const products = manager.getRepository(ProductoEntity),
          loaded = new Map<string, ProductoEntity>();
        for (const id of [...quantities.keys()].sort()) {
          const product = await products.findOne({
            where: { id, activo: true },
            lock: { mode: 'pessimistic_write' },
          });
          if (!product) throw new NotFoundException('Uno de los productos ya no está disponible.');
          if (product.sku.toUpperCase().startsWith('DEMO-'))
            throw new BadRequestException('Los productos demo no se pueden vender.');
          loaded.set(id, product);
        }
        const retry = await this.findIdempotentOrder(sales, code, clientId, quantities);
        if (retry) return retry;
        const ids = [...quantities.keys()];
        const reservations = (await manager.query(
          'SELECT si.product_id AS productId, SUM(si.quantity) AS reserved FROM sale_items si JOIN sales s ON s.id=si.sale_id WHERE ' +
            ACTIVE_PRODUCT_RESERVATION_PREDICATE +
            ' AND si.product_id IN (' +
            ids.map(() => '?').join(',') +
            ') GROUP BY si.product_id',
          ids,
        )) as Array<{ productId: string; reserved: string | number }>;
        const reservedByProduct = new Map(
          reservations.map((row) => [row.productId, Number(row.reserved)]),
        );
        for (const [id, quantity] of quantities) {
          const product = loaded.get(id)!;
          const available = Math.max(0, product.stock - (reservedByProduct.get(id) ?? 0));
          if (quantity > available)
            throw new BadRequestException(
              `Stock disponible insuficiente para ${product.nombre}. Disponible: ${available}.`,
            );
        }
        const totalCents = [...quantities].reduce(
          (sum, [id, quantity]) =>
            sum + Math.round(Number(loaded.get(id)!.precio) * 100) * quantity,
          0,
        );
        if (totalCents > 9999999999)
          throw new BadRequestException('El total del pedido supera el máximo permitido.');
        const order = await sales.save(
          sales.create({
            codigoTicket: code,
            cliente: client,
            cajero: { id: request.identity.user.id } as never,
            total: (totalCents / 100).toFixed(2),
            metodoPago: null,
            estado: 'pendiente',
          }),
        );
        const lines = [...quantities].map(([id, cantidad]) => {
          const product = loaded.get(id)!;
          const cents = Math.round(Number(product.precio) * 100);
          return manager.getRepository(VentaDetalleEntity).create({
            venta: order,
            tipo: TipoItemVenta.PRODUCTO,
            producto: product,
            servicio: null,
            nombreItem: product.nombre,
            skuItem: product.sku,
            cantidad,
            precioUnitario: (cents / 100).toFixed(2),
            totalLinea: ((cents * cantidad) / 100).toFixed(2),
          });
        });
        order.detalles = await manager.getRepository(VentaDetalleEntity).save(lines);
        return order;
      });
    } catch (error) {
      if ((error as { driverError?: { code?: string } })?.driverError?.code === 'ER_DUP_ENTRY') {
        const earlier = await this.findIdempotentOrder(this.ventas, code, clientId, quantities);
        if (earlier) return earlier;
      }
      throw error;
    }
  }

  private async findIdempotentOrder(
    repo: Repository<VentaEntity>,
    code: string,
    clientId: string,
    requested: Map<string, number>,
  ) {
    const existing = await repo.findOne({
      where: { codigoTicket: code },
      relations: { cliente: true, detalles: { producto: true } },
    });
    if (!existing) return null;
    if (existing.cliente?.id !== clientId)
      throw new ConflictException('La clave idempotente ya pertenece a otro cliente.');
    const prior = new Map<string, number>();
    for (const line of existing.detalles ?? [])
      if (line.producto)
        prior.set(line.producto.id, (prior.get(line.producto.id) ?? 0) + line.cantidad);
    if (
      prior.size !== requested.size ||
      [...requested].some(([id, quantity]) => prior.get(id) !== quantity)
    )
      throw new ConflictException('La clave idempotente ya se usó para otro carrito.');
    return existing;
  }

  actualizarPedido(id: string, input: ActualizarPedidoDto, request: AuthenticatedRequest) {
    void request;
    if (input.estado === 'pagada')
      throw new BadRequestException('Confirma pagos usando la acción de confirmación manual.');
    if (input.estado !== 'cancelada')
      throw new BadRequestException(
        'Solo se puede cancelar un pedido pendiente desde esta acción.',
      );
    return this.dataSource.transaction(async (manager) => {
      const ventas = manager.getRepository(VentaEntity);
      const venta = await ventas.findOne({ where: { id }, lock: { mode: 'pessimistic_write' } });
      if (!venta) throw new NotFoundException('No se encontró el pedido.');
      if (venta.estado !== 'pendiente')
        throw new ConflictException('Este pedido ya fue procesado.');
      // Pending orders hold stock logically; canceling releases that hold without changing physical stock.
      venta.metodoPago = null;
      venta.estado = input.estado;
      return ventas.save(venta);
    });
  }

  async confirmarPago(id: string, input: ConfirmarPagoDto, request: AuthenticatedRequest) {
    this.assertAdmin(request);
    if (input.confirmaRecepcion !== true)
      throw new BadRequestException('Confirma que recibiste el pago.');
    if (input.metodoPago !== MetodoPago.EFECTIVO && input.metodoPago !== MetodoPago.YAPE)
      throw new BadRequestException('El método de pago debe ser efectivo o Yape.');
    const result = await this.dataSource.transaction('READ COMMITTED', async (manager) => {
      const sales = manager.getRepository(VentaEntity);
      const sale = await sales.findOne({ where: { id }, lock: { mode: 'pessimistic_write' } });
      if (!sale) throw new NotFoundException('No se encontró el pedido.');
      if (sale.estado === 'pagada') {
        if (sale.metodoPago !== input.metodoPago)
          throw new ConflictException('El pedido ya se pagó con otro método.');
        return { expired: false };
      }
      if (sale.estado !== 'pendiente')
        throw new ConflictException('Solo se pueden cobrar pedidos pendientes.');
      const expiryRows = (await manager.query(
        'SELECT created_at <= CURRENT_TIMESTAMP(6) - INTERVAL 24 HOUR AS expired FROM sales WHERE id = ?',
        [id],
      )) as Array<{ expired: number | string | boolean }>;
      if (Number(expiryRows[0]?.expired ?? 0) === 1) {
        await sales.update({ id, estado: 'pendiente' }, { estado: 'vencida' });
        return { expired: true };
      }
      const details = await manager
        .getRepository(VentaDetalleEntity)
        .find({ where: { venta: { id } }, relations: { producto: true } });
      const quantities = new Map<string, number>();
      for (const line of details) {
        if (line.tipo !== TipoItemVenta.PRODUCTO || !line.producto)
          throw new ConflictException('El pedido contiene un producto que ya no está disponible.');
        quantities.set(line.producto.id, (quantities.get(line.producto.id) ?? 0) + line.cantidad);
      }
      if (!quantities.size)
        throw new ConflictException('El pedido no contiene productos disponibles para cobrar.');
      const productRepo = manager.getRepository(ProductoEntity),
        loaded = new Map<string, ProductoEntity>();
      for (const productId of [...quantities.keys()].sort()) {
        const product = await productRepo.findOne({
          where: { id: productId, activo: true },
          lock: { mode: 'pessimistic_write' },
        });
        if (!product || product.sku.toUpperCase().startsWith('DEMO-'))
          throw new ConflictException('Uno de los productos del pedido ya no está disponible.');
        loaded.set(productId, product);
      }
      const ids = [...quantities.keys()];
      const reservations = (await manager.query(
        'SELECT si.product_id AS productId, SUM(si.quantity) AS reserved FROM sale_items si JOIN sales s ON s.id=si.sale_id WHERE ' +
          ACTIVE_PRODUCT_RESERVATION_PREDICATE +
          ' AND s.id <> ? AND si.product_id IN (' +
          ids.map(() => '?').join(',') +
          ') GROUP BY si.product_id',
        [id, ...ids],
      )) as Array<{ productId: string; reserved: string | number }>;
      const reservedByProduct = new Map(
        reservations.map((row) => [row.productId, Number(row.reserved)]),
      );
      for (const [productId, quantity] of quantities) {
        const product = loaded.get(productId)!;
        const available = Math.max(0, product.stock - (reservedByProduct.get(productId) ?? 0));
        if (quantity > available)
          throw new ConflictException(
            `Stock disponible insuficiente para confirmar ${product.nombre}. Disponible: ${available}.`,
          );
      }
      const movementRepo = manager.getRepository(MovimientoInventarioEntity);
      for (const [productId, quantity] of quantities) {
        const product = loaded.get(productId)!;
        product.stock -= quantity;
        await productRepo.save(product);
        await movementRepo.save(
          movementRepo.create({
            producto: product,
            tipo: TipoMovimientoInventario.SALIDA,
            cantidad: quantity,
            motivo: `Pago confirmado ${sale.codigoTicket}`,
            referencia: sale.codigoTicket,
            usuario: { id: request.identity.user.id } as never,
          }),
        );
      }
      await manager.query(
        "UPDATE sales SET status = 'pagada', payment_method = ?, paid_at = CURRENT_TIMESTAMP(6), paid_by_user_id = ? WHERE id = ? AND status = 'pendiente'",
        [input.metodoPago, request.identity.user.id, id],
      );
      return { expired: false };
    });
    if (result.expired)
      throw new ConflictException('El pedido venció y su reserva ya no está activa.');
    return this.ticket(id);
  }

  private assertAdmin(request: AuthenticatedRequest): void {
    if (request.identity.user.role !== UserRole.ADMIN)
      throw new ForbiddenException('Solo una cuenta administradora puede confirmar pagos.');
  }

  async listar(query: ConsultaVentasDto) {
    const pagina = query.pagina ?? 1;
    const limite = query.limite ?? 20;
    const qb = this.ventas
      .createQueryBuilder('venta')
      .leftJoinAndSelect('venta.cliente', 'cliente')
      .leftJoinAndSelect('venta.cajero', 'cajero')
      .leftJoinAndSelect('venta.pagadoPor', 'pagadoPor')
      .leftJoinAndSelect('venta.pagadoPor', 'pagadoPor')
      .leftJoinAndSelect('venta.detalles', 'detalle');
    if (query.desde)
      qb.andWhere('venta.created_at >= :desde', { desde: `${query.desde} 00:00:00` });
    if (query.hasta)
      qb.andWhere('venta.created_at <= :hasta', { hasta: `${query.hasta} 23:59:59` });
    if (query.codigoTicket?.trim())
      qb.andWhere('venta.ticket_code LIKE :ticket', { ticket: `%${query.codigoTicket.trim()}%` });
    const [items, total] = await qb
      .orderBy('venta.creadoEn', 'DESC')
      .skip((pagina - 1) * limite)
      .take(limite)
      .getManyAndCount();
    return { items, pagina, limite, total, paginas: Math.ceil(total / limite) };
  }

  async ticket(id: string) {
    const venta = await this.ventas.findOne({
      where: [{ id }, { codigoTicket: id }],
      relations: { cliente: true, cajero: true, pagadoPor: true, detalles: true },
    });
    if (!venta) throw new NotFoundException('No se encontró la venta.');
    return {
      id: venta.id,
      codigoTicket: venta.codigoTicket,
      fecha: venta.creadoEn,
      cliente: venta.cliente
        ? `${venta.cliente.nombres} ${venta.cliente.apellidos}`
        : 'Público general',
      cajero: venta.cajero.fullName,
      metodoPago: venta.metodoPago,
      pagadoEn: venta.pagadoEn,
      confirmadoPor: venta.pagadoPor?.fullName ?? null,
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
    const fecha = new Date()
      .toISOString()
      .replace(/[-:TZ.]/g, '')
      .slice(0, 14);
    return `V-${fecha}-${randomBytes(3).toString('hex').toUpperCase()}`;
  }
}
