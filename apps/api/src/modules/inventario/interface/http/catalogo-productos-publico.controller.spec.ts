import { CatalogoProductosPublicoController } from './catalogo-productos-publico.controller';
import { InventarioService } from '../../application/inventario.service';

describe('CatalogoProductosPublicoController', () => {
  it('publica solo mercancía real activa con precio y stock disponible positivos', async () => {
    const products = [
      {
        id: 'real',
        sku: 'CAM-SHAM-01',
        nombre: 'Champú',
        marca: null,
        descripcion: null,
        categoria: 'Champú',
        precio: '24.50',
        stock: 4,
        imagen: null,
        activo: true,
      },
      {
        id: 'demo',
        sku: 'DEMO-SHAM-01',
        nombre: 'Champú de prueba',
        marca: null,
        descripcion: null,
        categoria: 'Champú',
        precio: '24.50',
        stock: 4,
        imagen: null,
        activo: true,
      },
      {
        id: 'inactive',
        sku: 'CAM-OLD-01',
        nombre: 'Inactivo',
        marca: null,
        descripcion: null,
        categoria: 'Cuidado',
        precio: '10.00',
        stock: 4,
        imagen: null,
        activo: false,
      },
      {
        id: 'free',
        sku: 'CAM-FREE-01',
        nombre: 'Precio inválido',
        marca: null,
        descripcion: null,
        categoria: 'Cuidado',
        precio: '0.00',
        stock: 4,
        imagen: null,
        activo: true,
      },
      {
        id: 'empty',
        sku: 'CAM-EMPTY-01',
        nombre: 'Agotado',
        marca: null,
        descripcion: null,
        categoria: 'Cuidado',
        precio: '10.00',
        stock: 1,
        imagen: null,
        activo: true,
      },
    ];
    const inventory = {
      listar: jest.fn().mockResolvedValue({ items: products, paginas: 1 }),
      reservasPendientes: jest.fn().mockResolvedValue(
        new Map([
          ['real', 1],
          ['empty', 1],
        ]),
      ),
    } as unknown as InventarioService;
    const controller = new CatalogoProductosPublicoController(inventory);

    await expect(controller.listar()).resolves.toEqual([
      expect.objectContaining({ id: 'real', precio: '24.50', stock: 3 }),
    ]);
    expect(inventory.reservasPendientes).toHaveBeenCalledWith(products.map(({ id }) => id));
  });
});
