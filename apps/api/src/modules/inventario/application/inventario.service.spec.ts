import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { DataSource, Repository } from 'typeorm';
import { AuthenticatedRequest } from '../../identidad/interface/http/auth.guard';
import { ProductoEntity } from '../infrastructure/persistence/producto.entity';
import { MovimientoInventarioEntity } from '../infrastructure/persistence/movimiento-inventario.entity';
import { TipoMovimientoInventario } from '../domain/tipo-movimiento';
import { InventarioService } from './inventario.service';

describe('[Core][Fast][Inventory] InventarioService', () => {
  const product = {
    id: '00000000-0000-4000-8000-000000000001',
    sku: 'BEL-001',
    nombre: 'Cera modeladora',
    descripcion: null,
    precio: '35.90',
    stock: 3,
    stockMinimo: 5,
    activo: true,
  } as ProductoEntity;
  const productosRepo = {
    create: jest.fn((value) => value),
    findOne: jest.fn(),
    save: jest.fn(async (value) => value),
    createQueryBuilder: jest.fn(),
  };
  const movimientosRepo = {
    create: jest.fn((value) => value),
    save: jest.fn(async (value) => value),
    find: jest.fn(),
  };
  const managerProductoRepo = { findOne: jest.fn(), save: jest.fn(async (value) => value) };
  const managerMovimientoRepo = {
    create: jest.fn((value) => value),
    save: jest.fn(async (value) => value),
  };
  const manager = {
    getRepository: jest.fn((entity) =>
      entity === ProductoEntity ? managerProductoRepo : managerMovimientoRepo,
    ),
  };
  const dataSource = { transaction: jest.fn((callback) => callback(manager)) };
  let service: InventarioService;

  beforeEach(() => {
    jest.clearAllMocks();
    productosRepo.findOne.mockResolvedValue(null);
    const builder = {
      andWhere: jest.fn(),
      where: jest.fn(),
      orderBy: jest.fn(),
      addOrderBy: jest.fn(),
      skip: jest.fn(),
      take: jest.fn(),
      getManyAndCount: jest.fn().mockResolvedValue([[], 0]),
      getMany: jest.fn().mockResolvedValue([]),
    };
    builder.andWhere.mockReturnValue(builder);
    builder.where.mockReturnValue(builder);
    builder.orderBy.mockReturnValue(builder);
    builder.addOrderBy.mockReturnValue(builder);
    builder.skip.mockReturnValue(builder);
    builder.take.mockReturnValue(builder);
    productosRepo.createQueryBuilder.mockReturnValue(builder);
    managerProductoRepo.findOne.mockResolvedValue({ ...product });
    service = new InventarioService(
      productosRepo as unknown as Repository<ProductoEntity>,
      movimientosRepo as unknown as Repository<MovimientoInventarioEntity>,
      dataSource as unknown as DataSource,
    );
  });

  it('registra un producto normalizado con stock cero y rechaza SKU duplicado', async () => {
    await service.crear({
      sku: ' BEL-001 ',
      nombre: ' Cera modeladora ',
      categoria: 'Cosmética natural',
      precio: 35.9,
    });
    expect(productosRepo.create).toHaveBeenCalledWith(
      expect.objectContaining({
        sku: 'BEL-001',
        nombre: 'Cera modeladora',
        categoria: 'Cosmética natural',
        precio: '35.90',
        stockMinimo: 0,
        activo: true,
      }),
    );
    expect(productosRepo.save).toHaveBeenCalledTimes(1);

    productosRepo.findOne.mockResolvedValue(null);
    await service.crear({
      sku: 'BEL-002',
      nombre: 'Producto fuera de publicación',
      precio: 10,
      activo: false,
    });
    expect(productosRepo.create).toHaveBeenLastCalledWith(
      expect.objectContaining({ sku: 'BEL-002', activo: false }),
    );

    productosRepo.findOne.mockResolvedValue({ id: 'existing' });
    await expect(
      service.crear({ sku: 'BEL-001', nombre: 'Otro producto', precio: 10 }),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('lista productos activos, filtra stock bajo y pagina los resultados', async () => {
    const builder = productosRepo.createQueryBuilder();
    builder.getManyAndCount.mockResolvedValue([[product], 1]);
    await expect(
      service.listar({ bajoStock: true, pagina: 2, limite: 10 }, false),
    ).resolves.toMatchObject({
      items: [product],
      pagina: 2,
      limite: 10,
      total: 1,
      paginas: 1,
    });
    expect(builder.andWhere).toHaveBeenCalledWith('p.activo = true');
    expect(builder.andWhere).toHaveBeenCalledWith('p.stock <= p.stockMinimo');
    expect(builder.skip).toHaveBeenCalledWith(10);
  });

  it('actualiza precio y rechaza SKU usado por otro producto', async () => {
    productosRepo.findOne.mockResolvedValue({ ...product });
    await service.actualizar(product.id, { precio: 42.5, stockMinimo: 2 });
    expect(productosRepo.save).toHaveBeenCalledWith(
      expect.objectContaining({ precio: '42.50', stockMinimo: 2 }),
    );

    productosRepo.findOne.mockImplementation(async ({ where }) =>
      where.id ? { ...product } : { id: 'otro-producto', sku: 'BEL-002' },
    );
    await expect(service.actualizar(product.id, { sku: 'BEL-002' })).rejects.toBeInstanceOf(
      ConflictException,
    );
  });

  it('registra entrada y salida en transacción, bloqueando el producto y guardando autor y motivo', async () => {
    const actual = { ...product, stock: 3 };
    managerProductoRepo.findOne.mockResolvedValue(actual);
    const request = { identity: { user: { id: 'user-1' } } } as AuthenticatedRequest;

    await service.registrarEntrada(
      product.id,
      { cantidad: 4, motivo: 'Compra proveedor' },
      request,
    );
    expect(managerProductoRepo.findOne).toHaveBeenCalledWith(
      expect.objectContaining({
        lock: { mode: 'pessimistic_write' },
      }),
    );
    expect(actual.stock).toBe(7);
    expect(managerMovimientoRepo.save).toHaveBeenCalledWith(
      expect.objectContaining({
        tipo: TipoMovimientoInventario.ENTRADA,
        cantidad: 4,
        motivo: 'Compra proveedor',
      }),
    );

    await service.registrarSalida(product.id, { cantidad: 2, motivo: 'Producto dañado' }, request);
    expect(actual.stock).toBe(5);
    expect(managerMovimientoRepo.save).toHaveBeenLastCalledWith(
      expect.objectContaining({
        tipo: TipoMovimientoInventario.SALIDA,
        cantidad: 2,
        motivo: 'Producto dañado',
      }),
    );
  });

  it('exige motivo para salida, evita stock negativo y permite ajustar inventario inactivo', async () => {
    const request = { identity: { user: { id: 'user-1' } } } as AuthenticatedRequest;
    expect(() =>
      service.registrarSalida(product.id, { cantidad: 1, motivo: '  ' }, request),
    ).toThrow(BadRequestException);
    expect(dataSource.transaction).not.toHaveBeenCalled();

    managerProductoRepo.findOne.mockResolvedValue({ ...product, stock: 1 });
    await expect(
      service.registrarSalida(product.id, { cantidad: 2, motivo: 'Uso interno' }, request),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(managerProductoRepo.save).not.toHaveBeenCalled();
    expect(managerMovimientoRepo.save).not.toHaveBeenCalled();

    const stockCompleto = { ...product, stock: 2 };
    managerProductoRepo.findOne.mockResolvedValue(stockCompleto);
    await service.registrarSalida(
      product.id,
      { cantidad: 2, motivo: 'Venta de últimas unidades' },
      request,
    );
    expect(stockCompleto.stock).toBe(0);
    expect(managerProductoRepo.save).toHaveBeenCalledWith(stockCompleto);
    expect(managerMovimientoRepo.save).toHaveBeenCalledWith(
      expect.objectContaining({
        tipo: TipoMovimientoInventario.SALIDA,
        cantidad: 2,
        motivo: 'Venta de últimas unidades',
      }),
    );

    const inactivo = { ...product, activo: false, stock: 0 };
    managerProductoRepo.findOne.mockResolvedValue(inactivo);
    await service.registrarEntrada(
      product.id,
      { cantidad: 5, motivo: 'Ingreso previo a publicación' },
      request,
    );
    expect(inactivo.stock).toBe(5);
    expect(managerMovimientoRepo.save).toHaveBeenLastCalledWith(
      expect.objectContaining({ tipo: TipoMovimientoInventario.ENTRADA, cantidad: 5 }),
    );

    managerProductoRepo.findOne.mockResolvedValue(null);
    await expect(
      service.registrarEntrada(product.id, { cantidad: 1, motivo: 'Compra' }, request),
    ).rejects.toBeInstanceOf(NotFoundException);
  });
});
