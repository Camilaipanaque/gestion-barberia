import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { AuthenticatedRequest } from '../../identidad/interface/http/auth.guard';
import { ProductoEntity } from '../infrastructure/persistence/producto.entity';
import { MovimientoInventarioEntity } from '../infrastructure/persistence/movimiento-inventario.entity';
import { CrearProductoDto } from '../interface/http/dto/crear-producto.dto';
import { ActualizarProductoDto } from '../interface/http/dto/actualizar-producto.dto';
import { ConsultaInventarioDto } from '../interface/http/dto/consulta-inventario.dto';
import { MovimientoInventarioDto } from '../interface/http/dto/movimiento-inventario.dto';
import { TipoMovimientoInventario } from '../domain/tipo-movimiento';
import { ACTIVE_PRODUCT_RESERVATION_PREDICATE } from '../domain/reservas-productos';

@Injectable()
export class InventarioService {
  constructor(
    @InjectRepository(ProductoEntity) private readonly productos: Repository<ProductoEntity>,
    @InjectRepository(MovimientoInventarioEntity)
    private readonly movimientos: Repository<MovimientoInventarioEntity>,
    private readonly dataSource: DataSource,
  ) {}

  async crear(input: CrearProductoDto) {
    const sku = input.sku.trim();
    if (await this.productos.findOne({ where: { sku } }))
      throw new ConflictException('Ya existe un producto con ese SKU.');
    const producto = this.productos.create({
      sku,
      nombre: input.nombre.trim(),
      marca: input.marca?.trim() || null,
      descripcion: input.descripcion?.trim() || null,
      imagen: null,
      categoria: input.categoria?.trim() || 'general',
      precio: input.precio.toFixed(2),
      stockMinimo: input.stockMinimo ?? 0,
      activo: input.activo ?? true,
    });
    return this.productos.save(producto);
  }

  async listar(query: ConsultaInventarioDto, puedeVerInactivos: boolean) {
    const qb = this.productos.createQueryBuilder('p');
    if (!puedeVerInactivos || !query.incluirInactivos) qb.andWhere('p.activo = true');
    if (query.q?.trim())
      qb.andWhere('(p.nombre LIKE :q OR p.sku LIKE :q)', { q: `%${query.q.trim()}%` });
    if (query.bajoStock) qb.andWhere('p.stock <= p.stockMinimo');
    const [items, total] = await qb
      .orderBy('p.nombre', 'ASC')
      .skip(((query.pagina ?? 1) - 1) * (query.limite ?? 20))
      .take(query.limite ?? 20)
      .getManyAndCount();
    return {
      items,
      pagina: query.pagina ?? 1,
      limite: query.limite ?? 20,
      total,
      paginas: Math.ceil(total / (query.limite ?? 20)),
    };
  }

  async reservasPendientes(ids: string[]) {
    if (!ids.length) return new Map<string, number>();
    const placeholders = ids.map(() => '?').join(',');
    const rows = (await this.dataSource.query(
      'SELECT si.product_id AS productId, SUM(si.quantity) AS reserved FROM sale_items si JOIN sales s ON s.id=si.sale_id WHERE ' +
        ACTIVE_PRODUCT_RESERVATION_PREDICATE +
        ' AND si.product_id IN (' +
        placeholders +
        ') GROUP BY si.product_id',
      ids,
    )) as Array<{ productId: string; reserved: string | number }>;
    return new Map(rows.map((row) => [row.productId, Number(row.reserved)]));
  }

  async obtener(id: string) {
    const producto = await this.productos.findOne({ where: { id } });
    if (!producto) throw new NotFoundException('No se encontró el producto.');
    return producto;
  }

  async actualizar(id: string, input: ActualizarProductoDto) {
    if (Object.keys(input).length === 0)
      throw new BadRequestException('Envía al menos un dato para actualizar.');
    const producto = await this.obtener(id);
    if (input.sku !== undefined) {
      const sku = input.sku.trim();
      const existente = await this.productos.findOne({ where: { sku } });
      if (existente && existente.id !== id)
        throw new ConflictException('Ya existe un producto con ese SKU.');
      producto.sku = sku;
    }
    if (input.nombre !== undefined) producto.nombre = input.nombre.trim();
    if (input.marca !== undefined) producto.marca = input.marca?.trim() || null;
    if (input.descripcion !== undefined) producto.descripcion = input.descripcion?.trim() || null;
    if (input.imagen !== undefined) {
      const expected = `/api/publico/productos/${id}/imagen`;
      if (input.imagen !== null && input.imagen !== expected)
        throw new BadRequestException('La imagen debe pertenecer a este producto.');
      producto.imagen = input.imagen;
    }
    if (input.categoria !== undefined) producto.categoria = input.categoria.trim();
    if (input.precio !== undefined) producto.precio = input.precio.toFixed(2);
    if (input.stockMinimo !== undefined) producto.stockMinimo = input.stockMinimo;
    if (input.activo !== undefined) producto.activo = input.activo;
    return this.productos.save(producto);
  }

  registrarEntrada(id: string, input: MovimientoInventarioDto, request: AuthenticatedRequest) {
    return this.registrarMovimiento(id, input, request, TipoMovimientoInventario.ENTRADA);
  }

  registrarSalida(id: string, input: MovimientoInventarioDto, request: AuthenticatedRequest) {
    if (!input.motivo?.trim()) throw new BadRequestException('La salida requiere un motivo.');
    return this.registrarMovimiento(id, input, request, TipoMovimientoInventario.SALIDA);
  }

  private async registrarMovimiento(
    id: string,
    input: MovimientoInventarioDto,
    request: AuthenticatedRequest,
    tipo: TipoMovimientoInventario,
  ) {
    return this.dataSource.transaction(async (manager) => {
      const repo = manager.getRepository(ProductoEntity);
      const producto = await repo.findOne({ where: { id }, lock: { mode: 'pessimistic_write' } });
      if (!producto) throw new NotFoundException('No se encontró el producto.');
      if (tipo === TipoMovimientoInventario.SALIDA && producto.stock < input.cantidad)
        throw new BadRequestException('La salida supera el stock disponible.');
      producto.stock +=
        tipo === TipoMovimientoInventario.ENTRADA ? input.cantidad : -input.cantidad;
      await repo.save(producto);
      const movimientoRepo = manager.getRepository(MovimientoInventarioEntity);
      const motivo = input.motivo.trim();
      const movimiento = movimientoRepo.create({
        producto,
        tipo,
        cantidad: input.cantidad,
        motivo,
        referencia: motivo.slice(0, 120),
        usuario: { id: request.identity!.user.id } as never,
      });
      await movimientoRepo.save(movimiento);
      return { producto, movimiento };
    });
  }

  async stockBajo() {
    return this.productos
      .createQueryBuilder('p')
      .where('p.activo = true')
      .andWhere('p.stock <= p.stockMinimo')
      .orderBy('p.stock', 'ASC')
      .addOrderBy('p.nombre', 'ASC')
      .getMany();
  }

  async historial(id: string) {
    await this.obtener(id);
    return this.movimientos.find({
      where: { producto: { id } },
      relations: { usuario: true },
      order: { creadoEn: 'DESC' },
      take: 100,
    });
  }
}
