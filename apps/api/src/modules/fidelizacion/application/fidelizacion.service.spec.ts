import { BadRequestException, NotFoundException } from '@nestjs/common';
import { DataSource, Repository } from 'typeorm';
import { ClienteEntity } from '../../clientes/infrastructure/persistence/cliente.entity';
import { AuthenticatedRequest } from '../../identidad/interface/http/auth.guard';
import { TipoDescuento } from '../domain/tipo-descuento';
import { PromocionClienteEntity } from '../infrastructure/persistence/promocion-cliente.entity';
import { FidelizacionService } from './fidelizacion.service';

describe('[Component:Fidelizacion][Fast] FidelizacionService', () => {
  const client = { id: 'client-1', activo: true } as ClienteEntity;
  const clientRepo = { findOne: jest.fn() };
  const promotionsRepo = {
    create: jest.fn((value) => value),
    save: jest.fn(async (value) => ({ id: 'promotion-1', ...value })),
    find: jest.fn(),
  };
  const dataSource = { query: jest.fn(), getRepository: jest.fn(() => clientRepo) };
  const request = { identity: { user: { id: 'admin-1' } } } as AuthenticatedRequest;
  let service: FidelizacionService;

  beforeEach(() => {
    jest.clearAllMocks();
    clientRepo.findOne.mockResolvedValue(client);
    service = new FidelizacionService(
      promotionsRepo as unknown as Repository<PromocionClienteEntity>,
      dataSource as unknown as DataSource,
    );
  });

  it('identifica clientes por visitas finalizadas y resume su historial de compras', async () => {
    dataSource.query
      .mockResolvedValueOnce([{ id: 'client-1', visitas: 4, ventas: 2, gastoTotal: '100.00' }])
      .mockResolvedValueOnce([{ total: 1 }]);

    await expect(
      service.clientesFrecuentes({
        minVisitas: 3,
        desde: '2026-01-01',
        hasta: '2026-03-31',
        pagina: 1,
        limite: 20,
      }),
    ).resolves.toMatchObject({
      desde: '2026-01-01',
      hasta: '2026-03-31',
      minVisitas: 3,
      items: [{ id: 'client-1', visitas: 4, ventas: 2, gastoTotal: '100.00' }],
      total: 1,
    });
    expect(dataSource.query).toHaveBeenCalledTimes(2);
    expect(dataSource.query.mock.calls[0][0]).toContain("status = 'finalizada'");
    expect(dataSource.query.mock.calls[0][0]).toContain('c.telefono AS telefono');
    expect(dataSource.query.mock.calls[0][0]).toContain('c.activo = 1');
    expect(dataSource.query.mock.calls[1][0]).toContain('c.activo = 1');
  });

  it('rechaza períodos de historial invertidos', async () => {
    await expect(
      service.clientesFrecuentes({
        desde: '2026-04-01',
        hasta: '2026-03-01',
        minVisitas: 3,
        pagina: 1,
        limite: 20,
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(dataSource.query).not.toHaveBeenCalled();
  });

  it('registra promoción y valida cliente, vigencia y porcentaje máximo', async () => {
    const input = {
      clienteId: 'client-1',
      nombre: 'Cumpleaños',
      tipoDescuento: TipoDescuento.PORCENTAJE,
      valorDescuento: 15,
      validaDesde: '2026-10-01',
      validaHasta: '2026-10-31',
      descripcion: 'Descuento especial',
    };
    await expect(service.crearPromocion(input, request)).resolves.toMatchObject({
      nombre: 'Cumpleaños',
      valorDescuento: '15.00',
      cliente: client,
      estado: 'activa',
    });
    expect(promotionsRepo.save).toHaveBeenCalledWith(
      expect.objectContaining({
        creadaPor: { id: 'admin-1' },
        validaDesde: '2026-10-01',
        validaHasta: '2026-10-31',
      }),
    );

    await expect(
      service.crearPromocion({ ...input, valorDescuento: 101 }, request),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      service.crearPromocion({ ...input, validaDesde: '2026-11-01' }, request),
    ).rejects.toBeInstanceOf(BadRequestException);
    clientRepo.findOne.mockResolvedValue(null);
    await expect(service.crearPromocion(input, request)).rejects.toBeInstanceOf(NotFoundException);
  });

  it('lista promociones por cliente con datos relacionados', async () => {
    promotionsRepo.find.mockResolvedValue([{ id: 'promotion-1' }]);
    await expect(service.listarPromociones('client-1')).resolves.toEqual([{ id: 'promotion-1' }]);
    expect(promotionsRepo.find).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { cliente: { id: 'client-1' } },
        relations: { cliente: true, creadaPor: true },
        take: 100,
      }),
    );
  });
});
