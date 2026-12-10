import { BadRequestException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { ReportesService } from './reportes.service';

describe('[Component:Reportes][Minor][Fast] ReportesService', () => {
  const dataSource = { query: jest.fn() };
  let service: ReportesService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new ReportesService(dataSource as unknown as DataSource);
  });

  it('agrupa citas por estado y día en el período consultado', async () => {
    dataSource.query
      .mockResolvedValueOnce([{ estado: 'finalizada', cantidad: 8 }])
      .mockResolvedValueOnce([{ fecha: '2026-10-10', cantidad: 4 }]);
    await expect(
      service.citas({ desde: '2026-10-01', hasta: '2026-10-31' }),
    ).resolves.toMatchObject({
      periodo: { desde: '2026-10-01', hasta: '2026-10-31' },
      porEstado: [{ estado: 'finalizada', cantidad: 8 }],
      porDia: [{ fecha: '2026-10-10', cantidad: 4 }],
    });
  });

  it('resume ventas, importes diarios y métodos de pago', async () => {
    dataSource.query
      .mockResolvedValueOnce([{ cantidad: 3, total: '225.50' }])
      .mockResolvedValueOnce([{ fecha: '2026-10-10', cantidad: 2, total: '150.00' }])
      .mockResolvedValueOnce([{ metodoPago: 'yape', cantidad: 2, total: '150.00' }]);
    await expect(
      service.ventas({ desde: '2026-10-01', hasta: '2026-10-31' }),
    ).resolves.toMatchObject({
      resumen: { cantidad: 3, total: '225.50' },
      porDia: [{ fecha: '2026-10-10', cantidad: 2, total: '150.00' }],
      porMetodoPago: [{ metodoPago: 'yape', cantidad: 2, total: '150.00' }],
    });
  });

  it('reporta servicios finalizados e inventario actual', async () => {
    dataSource.query
      .mockResolvedValueOnce([{ servicio: 'Corte', cantidad: 6, ingresos: '210.00' }])
      .mockResolvedValueOnce([{ productos: 4, unidades: 20, stockBajo: 1, valorEnStock: '800.00' }])
      .mockResolvedValueOnce([{ id: 'product-1', stock: 1, bajoStock: 1 }]);
    await expect(
      service.serviciosRealizados({ desde: '2026-10-01', hasta: '2026-10-31' }),
    ).resolves.toMatchObject({
      items: [{ servicio: 'Corte', cantidad: 6 }],
    });
    await expect(service.inventario()).resolves.toMatchObject({
      resumen: { productos: 4, unidades: 20, stockBajo: 1 },
      items: [{ id: 'product-1', bajoStock: 1 }],
    });
  });

  it('compone los indicadores principales del panel administrativo', async () => {
    dataSource.query
      .mockResolvedValueOnce([{ cantidad: 5 }])
      .mockResolvedValueOnce([{ cantidad: 2, total: '90.00' }])
      .mockResolvedValueOnce([{ cantidad: 12, total: '1200.00' }])
      .mockResolvedValueOnce([{ productos: 8, unidades: 40, stockBajo: 2 }])
      .mockResolvedValueOnce([{ cantidad: 3 }]);
    await expect(service.panel()).resolves.toMatchObject({
      citasHoy: 5,
      ventasHoy: { cantidad: 2, total: 90 },
      ventasMes: { cantidad: 12, total: 1200 },
      inventario: { productos: 8, unidades: 40, stockBajo: 2 },
      clientesFrecuentes: 3,
    });
  });

  it('rechaza un rango de fechas invertido', async () => {
    await expect(
      service.citas({ desde: '2026-10-31', hasta: '2026-10-01' }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(dataSource.query).not.toHaveBeenCalled();
  });
});
