import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { CategoriaServicio } from '../domain/categoria-servicio';
import { ServicioEntity } from '../infrastructure/persistence/servicio.entity';
import { ActualizarServicioDto } from '../interface/http/dto/actualizar-servicio.dto';
import { ConsultaServiciosDto } from '../interface/http/dto/consulta-servicios.dto';
import { CrearServicioDto } from '../interface/http/dto/crear-servicio.dto';

@Injectable()
export class ServiciosService implements OnModuleInit {
  constructor(
    @InjectRepository(ServicioEntity) private readonly servicios: Repository<ServicioEntity>,
    private readonly config: ConfigService,
  ) {}

  async onModuleInit(): Promise<void> {
    if (this.config.get<string>('SEED_DEMO_SERVICES') !== 'true') return;
    if (this.config.get<string>('NODE_ENV') === 'production') {
      throw new Error('SEED_DEMO_SERVICES no se puede habilitar en producción.');
    }
    if ((await this.servicios.count()) > 0) return;
    const ejemplos: CrearServicioDto[] = [
      {
        nombre: 'Corte clásico',
        descripcion: 'Corte tradicional con acabado y peinado.',
        precio: 25,
        duracionMinutos: 30,
        categoria: CategoriaServicio.CORTE,
      },
      {
        nombre: 'Perfilado de barba',
        descripcion: 'Perfilado con navaja y toalla caliente.',
        precio: 18,
        duracionMinutos: 25,
        categoria: CategoriaServicio.BARBA,
      },
      {
        nombre: 'Corte y barba',
        descripcion: 'Servicio combinado de corte y perfilado de barba.',
        precio: 38,
        duracionMinutos: 55,
        categoria: CategoriaServicio.PAQUETE,
      },
    ];
    for (const ejemplo of ejemplos) await this.crear(ejemplo);
  }

  async crear(input: CrearServicioDto): Promise<ServicioEntity> {
    const nombre = input.nombre.trim();
    if (await this.servicios.findOne({ where: { nombre } })) {
      throw new ConflictException('Ya existe un servicio con ese nombre.');
    }
    return this.servicios.save(
      this.servicios.create({
        nombre,
        descripcion: input.descripcion?.trim() || null,
        precio: this.precioDecimal(input.precio),
        duracionMinutos: input.duracionMinutos,
        categoria: input.categoria,
        activo: true,
        publico: input.publico ?? null,
        imagen: input.imagen ?? null,
        imagenAlt: input.imagenAlt?.trim() || null,
      }),
    );
  }

  async listar(query: ConsultaServiciosDto, puedeVerInactivos: boolean) {
    const pagina = query.pagina ?? 1;
    const limite = query.limite ?? 20;
    const builder = this.servicios.createQueryBuilder('servicio');
    const incluirInactivos = puedeVerInactivos && query.incluirInactivos === true;

    if (!incluirInactivos) builder.andWhere('servicio.activo = :activoBase', { activoBase: true });
    if (query.activo !== undefined && incluirInactivos) {
      builder.andWhere('servicio.activo = :activoFiltro', { activoFiltro: query.activo });
    }
    if (query.categoria) {
      builder.andWhere('servicio.categoria = :categoria', { categoria: query.categoria });
    }
    if (query.q?.trim()) {
      builder.andWhere('(servicio.nombre LIKE :consulta OR servicio.descripcion LIKE :consulta)', {
        consulta: `%${query.q.trim()}%`,
      });
    }

    const [items, total] = await builder
      .orderBy('servicio.nombre', 'ASC')
      .skip((pagina - 1) * limite)
      .take(limite)
      .getManyAndCount();

    return { items, pagina, limite, total, paginas: Math.ceil(total / limite) };
  }

  async obtener(id: string, incluirInactivo = false): Promise<ServicioEntity> {
    const servicio = await this.servicios.findOne({
      where: incluirInactivo ? { id } : { id, activo: true },
    });
    if (!servicio) throw new NotFoundException('No se encontró el servicio disponible.');
    return servicio;
  }

  async actualizar(id: string, input: ActualizarServicioDto): Promise<ServicioEntity> {
    if (Object.keys(input).length === 0) {
      throw new BadRequestException('Envía al menos un dato para actualizar.');
    }
    const servicio = await this.obtener(id, true);
    if (input.nombre !== undefined) {
      const nombre = input.nombre.trim();
      const existente = await this.servicios.findOne({ where: { nombre } });
      if (existente && existente.id !== id) {
        throw new ConflictException('Ya existe un servicio con ese nombre.');
      }
      servicio.nombre = nombre;
    }
    if (input.descripcion !== undefined) servicio.descripcion = input.descripcion?.trim() || null;
    if (input.precio !== undefined) servicio.precio = this.precioDecimal(input.precio);
    if (input.duracionMinutos !== undefined) servicio.duracionMinutos = input.duracionMinutos;
    if (input.categoria !== undefined) servicio.categoria = input.categoria;
    if (input.publico !== undefined) servicio.publico = input.publico;
    if (input.imagen !== undefined) servicio.imagen = input.imagen;
    if (input.imagenAlt !== undefined) servicio.imagenAlt = input.imagenAlt?.trim() || null;
    if (input.activo !== undefined) servicio.activo = input.activo;
    return this.servicios.save(servicio);
  }

  async eliminar(id: string): Promise<{ eliminado: true }> {
    // Lock and inspect history inside the same transaction; preserve existing relations.
    return this.servicios.manager.transaction(async (manager) => {
      const repo = manager.getRepository(ServicioEntity);
      const servicio = await repo.findOne({ where: { id }, lock: { mode: 'pessimistic_write' } });
      if (!servicio) throw new NotFoundException('No se encontró el servicio.');
      const appointments = await manager.query(
        'SELECT id FROM appointments WHERE service_id = ? LIMIT 1',
        [id],
      );
      const sales = await manager.query('SELECT id FROM sale_items WHERE service_id = ? LIMIT 1', [
        id,
      ]);
      if (appointments.length || sales.length) {
        throw new ConflictException(
          'Este servicio tiene citas o ventas asociadas. Desactívalo para conservar su historial.',
        );
      }
      try {
        await repo.delete(id);
      } catch (error) {
        const code = (error as { driverError?: { code?: string } }).driverError?.code;
        if (code === 'ER_ROW_IS_REFERENCED_2')
          throw new ConflictException(
            'Este servicio tiene registros asociados. Desactívalo en lugar de eliminarlo.',
          );
        throw error;
      }
      return { eliminado: true as const };
    });
  }

  private precioDecimal(precio: number): string {
    if (!Number.isFinite(precio) || precio < 0.01) {
      throw new BadRequestException('El precio debe ser mayor que cero.');
    }
    return precio.toFixed(2);
  }
}
