import { Controller, Get, Param, ParseUUIDPipe, Res } from '@nestjs/common';
import type { Response } from 'express';
import { InventarioService } from '../../application/inventario.service';
import { readProductPhoto } from '../../application/product-photos';

@Controller('publico/productos')
export class CatalogoProductosPublicoController {
  constructor(private readonly inventario: InventarioService) {}

  @Get()
  async listar() {
    const first = await this.inventario.listar({ pagina: 1, limite: 100 }, false);
    const rows = [...first.items];
    for (let page = 2; page <= first.paginas; page++)
      rows.push(...(await this.inventario.listar({ pagina: page, limite: 100 }, false)).items);
    const reservations = await this.inventario.reservasPendientes(rows.map((row) => row.id));
    // Seed/test SKUs stay in the admin inventory but are not merchandise in the public store.
    return rows.flatMap(
      ({ id, sku, nombre, marca, descripcion, categoria, precio, stock, imagen, activo }) => {
        const availableStock = Math.max(0, stock - (reservations.get(id) ?? 0));
        if (!activo || sku.startsWith('DEMO-') || Number(precio) <= 0 || availableStock === 0)
          return [];
        return [
          { id, sku, nombre, marca, descripcion, categoria, precio, stock: availableStock, imagen },
        ];
      },
    );
  }

  @Get(':id/imagen')
  async imagen(@Param('id', ParseUUIDPipe) id: string, @Res() response: Response) {
    try {
      const photo = await readProductPhoto(id);
      response.setHeader('X-Content-Type-Options', 'nosniff');
      response.setHeader('Cache-Control', 'no-store');
      response.type(photo.mime).send(photo.buffer);
    } catch {
      response.status(404).json({ message: 'Fotografía no encontrada.' });
    }
  }
}
