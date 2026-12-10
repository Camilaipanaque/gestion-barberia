import { DataSource } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import { PedidosVencimientoService } from './pedidos-vencimiento.service';

describe('PedidosVencimientoService', () => {
  const dataSource = { query: jest.fn() };
  const config = { get: jest.fn() };
  let service: PedidosVencimientoService;

  beforeEach(() => {
    jest.clearAllMocks();
    dataSource.query.mockResolvedValue({ affectedRows: 1 });
    config.get.mockReturnValue('false');
    service = new PedidosVencimientoService(
      dataSource as unknown as DataSource,
      config as unknown as ConfigService,
    );
  });

  afterEach(() => {
    service.onApplicationShutdown();
    jest.useRealTimers();
  });

  it('marca vencido al llegar a 24 horas usando el reloj de MySQL', async () => {
    await service.expireOverdueOrders();

    const sql = dataSource.query.mock.calls[0][0] as string;
    expect(sql).toContain("status = 'pendiente'");
    expect(sql).toContain('created_at <= CURRENT_TIMESTAMP(6) - INTERVAL 24 HOUR');
    expect(sql).not.toMatch(/UPDATE\\s+(products|sale_items)/i);
  });

  it('deja pagados y cancelados fuera de la actualizacion', async () => {
    await service.expireOverdueOrders();
    const sql = dataSource.query.mock.calls[0][0] as string;
    expect(sql).toContain("WHERE status = 'pendiente'");
    expect(sql).not.toContain("status = 'pagada'");
    expect(sql).not.toContain("status = 'cancelada'");
  });

  it('es idempotente y libera una reserva logica sin tocar stock ni movimientos', async () => {
    dataSource.query
      .mockResolvedValueOnce({ affectedRows: 2 })
      .mockResolvedValueOnce({ affectedRows: 0 });

    await service.expireOverdueOrders();
    await service.expireOverdueOrders();

    expect(dataSource.query).toHaveBeenCalledTimes(2);
    expect(dataSource.query.mock.calls[0][0]).toBe(dataSource.query.mock.calls[1][0]);
    expect(dataSource.query.mock.calls[0][0]).not.toMatch(
      /UPDATE\\s+(products|sale_items|inventory_movements)/i,
    );
  });

  it('recupera al iniciar y ejecuta ciclos periodicos mientras la API esta activa', async () => {
    jest.useFakeTimers();
    config.get.mockReturnValue('true');

    await service.onApplicationBootstrap();
    expect(dataSource.query).toHaveBeenCalledTimes(1);

    await jest.advanceTimersByTimeAsync(60_000);
    expect(dataSource.query).toHaveBeenCalledTimes(2);
  });

  it('no inicia ni ejecuta el trabajador si no está habilitado explícitamente', async () => {
    jest.useFakeTimers();

    await service.onApplicationBootstrap();
    await jest.advanceTimersByTimeAsync(60_000);

    expect(config.get).toHaveBeenCalledWith('ENABLE_ORDER_EXPIRATION_WORKER');
    expect(dataSource.query).not.toHaveBeenCalled();
    expect(jest.getTimerCount()).toBe(0);
  });
});
