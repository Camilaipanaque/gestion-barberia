import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, FindOptionsWhere, Like, Repository } from 'typeorm';
import { isHumanName, normalizeHumanName } from '../../../shared-kernel/human-name';
import { ClienteEntity } from '../infrastructure/persistence/cliente.entity';
import { CrearClienteDto } from '../interface/http/dto/crear-cliente.dto';
import { ActualizarClienteDto } from '../interface/http/dto/actualizar-cliente.dto';
import { ConsultaClientesDto } from '../interface/http/dto/consulta-clientes.dto';

@Injectable()
export class ClientesService implements OnModuleInit {
  constructor(
    @InjectRepository(ClienteEntity) private readonly clientes: Repository<ClienteEntity>,
    private readonly dataSource: DataSource,
    private readonly config: ConfigService,
  ) {}

  async onModuleInit(): Promise<void> {
    if (this.config.get<string>('SEED_DEMO_CLIENTS') !== 'true') return;
    if (this.config.get<string>('NODE_ENV') === 'production') {
      throw new Error('SEED_DEMO_CLIENTS no se puede habilitar en producción.');
    }
    if ((await this.clientes.count()) !== 0) return;
    const ejemplos: CrearClienteDto[] = [
      {
        nombres: 'Lucía',
        apellidos: 'Ramos Vega',
        tipoDocumento: undefined,
        telefono: '+51987654321',
        email: 'lucia.ramos@example.test',
        fechaNacimiento: '1996-04-18',
        notas: 'Prefiere atención por la tarde',
      },
      {
        nombres: 'Andrés',
        apellidos: 'Paredes Soto',
        tipoDocumento: undefined,
        telefono: '+51981234567',
        email: 'andres.paredes@example.test',
        fechaNacimiento: '1989-11-02',
      },
      {
        nombres: 'Mariana',
        apellidos: 'Quispe León',
        tipoDocumento: undefined,
        telefono: '+51983456789',
        email: 'mariana.quispe@example.test',
        fechaNacimiento: '2001-07-25',
      },
    ];
    for (const ejemplo of ejemplos) await this.crear(ejemplo);
  }

  async crear(input: CrearClienteDto): Promise<ClienteEntity> {
    const datos = this.normalizar(input);
    await this.validarDocumento(datos.tipoDocumento ?? null, datos.numeroDocumento ?? null);
    return this.clientes.save(this.clientes.create(datos));
  }

  async listar(query: ConsultaClientesDto) {
    const pagina = query.pagina ?? 1;
    const limite = query.limite ?? 20;
    const q = query.q?.trim();
    const where: FindOptionsWhere<ClienteEntity>[] | undefined = q
      ? [
          { nombres: Like(`%${q}%`), activo: true },
          { apellidos: Like(`%${q}%`), activo: true },
          { numeroDocumento: Like(`%${q}%`), activo: true },
          { telefono: Like(`%${q}%`), activo: true },
          { email: Like(`%${q}%`), activo: true },
        ]
      : [{ activo: true }];
    const [items, total] = await this.clientes.findAndCount({
      where,
      order: { apellidos: 'ASC', nombres: 'ASC' },
      skip: (pagina - 1) * limite,
      take: limite,
    });
    return { items, pagina, limite, total, paginas: Math.ceil(total / limite) };
  }

  async obtener(id: string): Promise<ClienteEntity> {
    const cliente = await this.clientes.findOne({ where: { id, activo: true } });
    if (!cliente) throw new NotFoundException('No se encontró el cliente.');
    return cliente;
  }

  async actualizar(id: string, input: ActualizarClienteDto): Promise<ClienteEntity> {
    if (Object.keys(input).length === 0)
      throw new ConflictException('Envía al menos un dato para actualizar.');
    const cliente = await this.obtener(id);
    const datos = this.normalizar(input);
    await this.validarDocumento(
      datos.tipoDocumento === undefined ? cliente.tipoDocumento : datos.tipoDocumento,
      datos.numeroDocumento === undefined ? cliente.numeroDocumento : datos.numeroDocumento,
      id,
    );
    Object.assign(cliente, datos);
    return this.clientes.save(cliente);
  }

  async historialCitas(id: string) {
    await this.obtener(id);
    if (!(await this.tableExists('appointments'))) return [];
    return this.dataSource.query(
      `SELECT id, starts_at AS fecha, status AS estado, service_name AS servicio,
              barber_name AS barbero, price AS precio
       FROM appointments WHERE client_id = ? ORDER BY starts_at DESC`,
      [id],
    );
  }

  async historialCompras(id: string) {
    await this.obtener(id);
    if (!(await this.tableExists('sales'))) return [];
    return this.dataSource.query(
      `SELECT id, created_at AS fecha, total, status AS estado,
              payment_method AS metodoPago
       FROM sales WHERE client_id = ? ORDER BY created_at DESC`,
      [id],
    );
  }

  private normalizar(input: CrearClienteDto | ActualizarClienteDto): Partial<ClienteEntity> {
    const datos: Partial<ClienteEntity> = {};
    if (input.nombres !== undefined) {
      const nombres = normalizeHumanName(input.nombres);
      if (!isHumanName(nombres, 2, 80))
        throw new BadRequestException('Los nombres solo pueden contener letras y separadores.');
      datos.nombres = nombres;
    }
    if (input.apellidos !== undefined) {
      const apellidos = normalizeHumanName(input.apellidos);
      if (!isHumanName(apellidos, 2, 100))
        throw new BadRequestException('Los apellidos solo pueden contener letras y separadores.');
      datos.apellidos = apellidos;
    }
    if (input.tipoDocumento !== undefined) datos.tipoDocumento = input.tipoDocumento || null;
    if (input.numeroDocumento !== undefined)
      datos.numeroDocumento = input.numeroDocumento?.trim() || null;
    if (input.telefono !== undefined) datos.telefono = input.telefono?.trim() || null;
    if (input.email !== undefined) datos.email = input.email?.trim().toLowerCase() || null;
    if (input.fechaNacimiento !== undefined) datos.fechaNacimiento = input.fechaNacimiento || null;
    if (input.notas !== undefined) datos.notas = input.notas?.trim() || null;
    if (datos.tipoDocumento === null || datos.numeroDocumento === null) {
      if (datos.tipoDocumento === null && datos.numeroDocumento === undefined)
        datos.numeroDocumento = null;
      if (datos.numeroDocumento === null && datos.tipoDocumento === undefined)
        datos.tipoDocumento = null;
    }
    return datos;
  }

  private async validarDocumento(
    tipo: ClienteEntity['tipoDocumento'],
    numero: string | null,
    omitirId?: string,
  ) {
    if ((tipo && !numero) || (!tipo && numero)) {
      throw new BadRequestException('El tipo y número de documento deben enviarse juntos.');
    }
    if (!tipo || !numero) return;
    const existente = await this.clientes.findOne({
      where: { tipoDocumento: tipo, numeroDocumento: numero },
    });
    if (existente && existente.id !== omitirId)
      throw new ConflictException('Ya existe un cliente con ese documento.');
  }

  private async tableExists(tableName: string): Promise<boolean> {
    const runner = this.dataSource.createQueryRunner();
    await runner.connect();
    try {
      return await runner.hasTable(tableName);
    } finally {
      await runner.release();
    }
  }
}
