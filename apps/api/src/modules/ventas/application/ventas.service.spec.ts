import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { DataSource, Repository } from 'typeorm';
import { ClienteEntity } from '../../clientes/infrastructure/persistence/cliente.entity';
import { ServicioEntity } from '../../agenda/infrastructure/persistence/servicio.entity';
import { ProductoEntity } from '../../inventario/infrastructure/persistence/producto.entity';
import { MovimientoInventarioEntity } from '../../inventario/infrastructure/persistence/movimiento-inventario.entity';
import { AuthenticatedRequest } from '../../identidad/interface/http/auth.guard';
import { UserRole } from '../../identidad/domain/user-role';
import { MetodoPago } from '../domain/metodo-pago';
import { TipoItemVenta } from '../domain/tipo-item-venta';
import { CrearVentaDto } from '../interface/http/dto/crear-venta.dto';
import { VentaEntity } from '../infrastructure/persistence/venta.entity';
import { VentaDetalleEntity } from '../infrastructure/persistence/venta-detalle.entity';
import { VentasService } from './ventas.service';

describe('[Core][Fast][Sales] VentasService', () => {
  const product = {
    id: '00000000-0000-4000-8000-000000000001',
    sku: 'BEL-001',
    nombre: 'Cera',
    precio: '12.50',
    stock: 10,
    stockMinimo: 2,
    activo: true,
  } as ProductoEntity;
  const serviceItem = {
    id: '00000000-0000-4000-8000-000000000002',
    nombre: 'Corte clásico',
    precio: '30.00',
    activo: true,
  } as ServicioEntity;
  const client = {
    id: '00000000-0000-4000-8000-000000000003',
    nombres: 'Ana',
    apellidos: 'Paz',
    activo: true,
  } as ClienteEntity;

  const clientRepo = { findOne: jest.fn() };
  const productRepo = { findOne: jest.fn(), save: jest.fn(async (value) => value) };
  const serviceRepo = { find: jest.fn() };
  const saleRepo = {
    create: jest.fn((value) => value),
    save: jest.fn(async (value) => ({
      id: 'sale-1',
      creadoEn: new Date('2026-10-20T10:00:00Z'),
      ...value,
    })),
    findOne: jest.fn(),
    update: jest.fn(),
  };
  const detailRepo = {
    create: jest.fn((value) => value),
    save: jest.fn(async (value) => value),
    find: jest.fn(),
  };
  const movementRepo = { create: jest.fn((value) => value), save: jest.fn(async (value) => value) };
  const queryBuilder = {
    leftJoinAndSelect: jest.fn(),
    andWhere: jest.fn(),
    orderBy: jest.fn(),
    skip: jest.fn(),
    take: jest.fn(),
    getManyAndCount: jest.fn(),
  };
  const salesRepo = { findOne: jest.fn(), createQueryBuilder: jest.fn(() => queryBuilder) };
  const manager = {
    query: jest.fn(),
    getRepository: jest.fn((entity) => {
      if (entity === ClienteEntity) return clientRepo;
      if (entity === ProductoEntity) return productRepo;
      if (entity === ServicioEntity) return serviceRepo;
      if (entity === VentaEntity) return saleRepo;
      if (entity === VentaDetalleEntity) return detailRepo;
      return movementRepo;
    }),
  };
  const dataSource = {
    transaction: jest.fn((isolationOrCallback, callback) =>
      typeof isolationOrCallback === 'function' ? isolationOrCallback(manager) : callback(manager),
    ),
  };
  const request = {
    identity: { user: { id: 'user-1', role: UserRole.ADMIN } },
  } as AuthenticatedRequest;
  let service: VentasService;

  beforeEach(() => {
    jest.clearAllMocks();
    clientRepo.findOne.mockResolvedValue(client);
    productRepo.findOne.mockImplementation(async () => ({ ...product }));
    manager.query.mockResolvedValue([]);
    detailRepo.find.mockResolvedValue([]);
    serviceRepo.find.mockResolvedValue([serviceItem]);
    saleRepo.save.mockImplementation(async (value) => ({
      id: 'sale-1',
      creadoEn: new Date('2026-10-20T10:00:00Z'),
      ...value,
    }));
    queryBuilder.leftJoinAndSelect.mockReturnValue(queryBuilder);
    queryBuilder.andWhere.mockReturnValue(queryBuilder);
    queryBuilder.orderBy.mockReturnValue(queryBuilder);
    queryBuilder.skip.mockReturnValue(queryBuilder);
    queryBuilder.take.mockReturnValue(queryBuilder);
    queryBuilder.getManyAndCount.mockResolvedValue([[], 0]);
    service = new VentasService(
      salesRepo as unknown as Repository<VentaEntity>,
      dataSource as unknown as DataSource,
    );
  });

  it('cobra productos y servicios, calcula el total desde catálogo y descuenta stock en la misma transacción', async () => {
    const input: CrearVentaDto = {
      metodoPago: MetodoPago.YAPE,
      clienteId: client.id,
      items: [
        { tipo: TipoItemVenta.PRODUCTO, referenciaId: product.id, cantidad: 2 },
        { tipo: TipoItemVenta.SERVICIO, referenciaId: serviceItem.id, cantidad: 1 },
      ],
    };

    const result = await service.crear(input, request);

    expect(result).toMatchObject({ id: 'sale-1', total: '55.00', metodoPago: MetodoPago.YAPE });
    expect(result.codigoTicket).toMatch(/^V-/);
    expect(productRepo.findOne).toHaveBeenCalledWith(
      expect.objectContaining({ lock: { mode: 'pessimistic_write' } }),
    );
    expect(productRepo.save).toHaveBeenCalledWith(expect.objectContaining({ stock: 8 }));
    expect(detailRepo.save).toHaveBeenCalledWith(
      expect.arrayContaining([
        expect.objectContaining({
          tipo: TipoItemVenta.PRODUCTO,
          nombreItem: 'Cera',
          precioUnitario: '12.50',
          cantidad: 2,
          totalLinea: '25.00',
        }),
        expect.objectContaining({
          tipo: TipoItemVenta.SERVICIO,
          nombreItem: 'Corte clásico',
          precioUnitario: '30.00',
          totalLinea: '30.00',
        }),
      ]),
    );
    expect(movementRepo.save).toHaveBeenCalledWith(
      expect.objectContaining({
        tipo: 'salida',
        cantidad: 2,
        motivo: expect.stringContaining(result.codigoTicket),
      }),
    );
  });

  it('combina cantidades duplicadas del mismo producto al validar stock y registrar salida', async () => {
    productRepo.findOne.mockResolvedValue({ ...product, stock: 3 });
    const input: CrearVentaDto = {
      metodoPago: MetodoPago.EFECTIVO,
      items: [
        { tipo: TipoItemVenta.PRODUCTO, referenciaId: product.id, cantidad: 2 },
        { tipo: TipoItemVenta.PRODUCTO, referenciaId: product.id, cantidad: 2 },
      ],
    };

    await expect(service.crear(input, request)).rejects.toBeInstanceOf(BadRequestException);
    expect(saleRepo.save).not.toHaveBeenCalled();
    expect(detailRepo.save).not.toHaveBeenCalled();
    expect(productRepo.save).not.toHaveBeenCalled();
  });

  it('rechaza producto o cliente no disponible sin crear una venta', async () => {
    productRepo.findOne.mockResolvedValue(null);
    await expect(
      service.crear(
        {
          metodoPago: MetodoPago.TARJETA,
          items: [{ tipo: TipoItemVenta.PRODUCTO, referenciaId: product.id, cantidad: 1 }],
        },
        request,
      ),
    ).rejects.toBeInstanceOf(NotFoundException);

    clientRepo.findOne.mockResolvedValue(null);
    await expect(
      service.crear(
        {
          metodoPago: MetodoPago.TARJETA,
          clienteId: client.id,
          items: [{ tipo: TipoItemVenta.SERVICIO, referenciaId: serviceItem.id, cantidad: 1 }],
        },
        request,
      ),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(saleRepo.save).not.toHaveBeenCalled();
  });

  it('no vende productos demo desde el punto de venta conectado', async () => {
    productRepo.findOne.mockResolvedValue({ ...product, sku: 'DEMO-CERA' });
    await expect(
      service.crear(
        {
          metodoPago: MetodoPago.EFECTIVO,
          items: [{ tipo: TipoItemVenta.PRODUCTO, referenciaId: product.id, cantidad: 1 }],
        },
        request,
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(saleRepo.save).not.toHaveBeenCalled();
    expect(productRepo.save).not.toHaveBeenCalled();
  });

  it('no vende el stock reservado por pedidos pendientes', async () => {
    manager.query.mockResolvedValue([{ productId: product.id, reserved: 9 }]);
    await expect(
      service.crear(
        {
          metodoPago: MetodoPago.EFECTIVO,
          items: [{ tipo: TipoItemVenta.PRODUCTO, referenciaId: product.id, cantidad: 2 }],
        },
        request,
      ),
    ).rejects.toThrow('Stock disponible insuficiente');
    expect(saleRepo.save).not.toHaveBeenCalled();
    expect(productRepo.save).not.toHaveBeenCalled();
  });

  it('confirma manualmente pagos pendientes con auditoría y evita descontar stock dos veces', async () => {
    const order = {
      id: 'sale-2',
      codigoTicket: 'P-ORDER',
      estado: 'pendiente',
      metodoPago: null,
    } as VentaEntity;
    const paid = { ...order, estado: 'pagada', metodoPago: MetodoPago.YAPE };
    saleRepo.findOne.mockResolvedValueOnce(order).mockResolvedValueOnce(paid);
    detailRepo.find.mockResolvedValue([
      { tipo: TipoItemVenta.PRODUCTO, producto: product, cantidad: 2 },
    ]);
    manager.query.mockResolvedValueOnce([{ expired: 0 }]).mockResolvedValueOnce([]);
    salesRepo.findOne.mockResolvedValue({
      ...paid,
      creadoEn: new Date('2026-10-20T10:00:00Z'),
      cliente: null,
      cajero: { fullName: 'Camila' },
      pagadoEn: new Date('2026-10-20T11:00:00Z'),
      pagadoPor: { fullName: 'Administradora' },
      total: '25.00',
      detalles: [],
    });

    const result = await service.confirmarPago(
      order.id,
      { metodoPago: MetodoPago.YAPE, confirmaRecepcion: true },
      request,
    );
    expect(result).toMatchObject({
      estado: 'pagada',
      metodoPago: MetodoPago.YAPE,
      confirmadoPor: 'Administradora',
    });
    expect(productRepo.save).toHaveBeenCalledTimes(1);
    expect(productRepo.save).toHaveBeenCalledWith(expect.objectContaining({ stock: 8 }));
    expect(movementRepo.save).toHaveBeenCalledTimes(1);
    expect(movementRepo.save).toHaveBeenCalledWith(
      expect.objectContaining({ tipo: 'salida', cantidad: 2, referencia: order.codigoTicket }),
    );
    expect(manager.query).toHaveBeenCalledWith(expect.stringContaining('paid_by_user_id = ?'), [
      MetodoPago.YAPE,
      'user-1',
      order.id,
    ]);

    saleRepo.findOne.mockResolvedValue(paid);
    expect(() =>
      service.actualizarPedido(
        order.id,
        { estado: 'pagada', metodoPago: MetodoPago.YAPE },
        request,
      ),
    ).toThrow(BadRequestException);
    expect(productRepo.save).toHaveBeenCalledTimes(1);
    expect(movementRepo.save).toHaveBeenCalledTimes(1);
  });

  it('exige confirmación de recepción y restringe el cobro a administración', async () => {
    const reception = {
      identity: { user: { id: 'reception-1', role: UserRole.RECEPTION } },
    } as AuthenticatedRequest;
    await expect(
      service.confirmarPago(
        'sale-2',
        { metodoPago: MetodoPago.EFECTIVO, confirmaRecepcion: true },
        reception,
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
    await expect(
      service.confirmarPago(
        'sale-2',
        { metodoPago: MetodoPago.EFECTIVO, confirmaRecepcion: false },
        request,
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(dataSource.transaction).not.toHaveBeenCalled();
  });

  it('marca vencido y rechaza un cobro cuando el pedido superó las 24 horas', async () => {
    const order = { id: 'sale-3', codigoTicket: 'P-OLD', estado: 'pendiente' } as VentaEntity;
    saleRepo.findOne.mockReset();
    saleRepo.findOne.mockResolvedValue(order);
    manager.query.mockReset();
    manager.query.mockResolvedValue([{ expired: 1 }]);
    await expect(
      service.confirmarPago(
        order.id,
        { metodoPago: MetodoPago.EFECTIVO, confirmaRecepcion: true },
        request,
      ),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(manager.query).toHaveBeenCalledWith(
      'SELECT created_at <= CURRENT_TIMESTAMP(6) - INTERVAL 24 HOUR AS expired FROM sales WHERE id = ?',
      [order.id],
    );
    expect(saleRepo.update).toHaveBeenCalledWith(
      { id: order.id, estado: 'pendiente' },
      { estado: 'vencida' },
    );
    expect(productRepo.save).not.toHaveBeenCalled();
    expect(movementRepo.save).not.toHaveBeenCalled();
  });

  it('filtra y pagina el historial, y devuelve un ticket con datos imprimibles', async () => {
    queryBuilder.getManyAndCount.mockResolvedValue([[{ id: 'sale-1' }], 1]);
    await expect(
      service.listar({
        desde: '2026-10-01',
        hasta: '2026-10-31',
        codigoTicket: 'V-20',
        pagina: 2,
        limite: 10,
      }),
    ).resolves.toMatchObject({
      items: [{ id: 'sale-1' }],
      pagina: 2,
      limite: 10,
      total: 1,
      paginas: 1,
    });
    expect(queryBuilder.andWhere).toHaveBeenCalledTimes(3);
    expect(queryBuilder.skip).toHaveBeenCalledWith(10);

    const venta = {
      id: 'sale-1',
      codigoTicket: 'V-20261020-ABC',
      creadoEn: new Date('2026-10-20T10:00:00Z'),
      cliente: null,
      cajero: { fullName: 'Camila' },
      metodoPago: MetodoPago.EFECTIVO,
      estado: 'pagada',
      total: '25.00',
      detalles: [
        {
          tipo: TipoItemVenta.PRODUCTO,
          nombreItem: 'Cera',
          skuItem: 'BEL-001',
          cantidad: 2,
          precioUnitario: '12.50',
          totalLinea: '25.00',
        },
      ],
    };
    salesRepo.findOne.mockResolvedValue(venta);
    await expect(service.ticket('sale-1')).resolves.toMatchObject({
      codigoTicket: venta.codigoTicket,
      cliente: 'Público general',
      cajero: 'Camila',
      total: '25.00',
      detalles: [{ nombre: 'Cera', cantidad: 2, total: '25.00' }],
    });

    salesRepo.findOne.mockResolvedValue(null);
    await expect(service.ticket('missing')).rejects.toBeInstanceOf(NotFoundException);
  });
});
