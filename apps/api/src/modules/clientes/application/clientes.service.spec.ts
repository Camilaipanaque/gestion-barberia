import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { DataSource, Repository } from 'typeorm';
import { ClienteEntity } from '../infrastructure/persistence/cliente.entity';
import { TipoDocumento } from '../domain/tipo-documento';
import { ClientesService } from './clientes.service';

describe('[Component:Clientes][Fast] ClientesService', () => {
  let service: ClientesService;
  let clientes: {
    count: jest.Mock;
    create: jest.Mock;
    save: jest.Mock;
    findOne: jest.Mock;
    findAndCount: jest.Mock;
  };
  let dataSource: { createQueryRunner: jest.Mock; query: jest.Mock };
  let queryRunner: { connect: jest.Mock; hasTable: jest.Mock; release: jest.Mock };

  beforeEach(() => {
    clientes = {
      count: jest.fn().mockResolvedValue(0),
      create: jest.fn((input) => input as ClienteEntity),
      save: jest.fn(
        async (input) =>
          ({
            ...input,
            id: '00000000-0000-4000-8000-000000000001',
          }) as ClienteEntity,
      ),
      findOne: jest.fn().mockResolvedValue(null),
      findAndCount: jest.fn().mockResolvedValue([[], 0]),
    };
    queryRunner = {
      connect: jest.fn(),
      hasTable: jest.fn().mockResolvedValue(false),
      release: jest.fn(),
    };
    dataSource = {
      createQueryRunner: jest.fn(() => queryRunner as never),
      query: jest.fn(),
    };
    service = new ClientesService(
      clientes as unknown as Repository<ClienteEntity>,
      dataSource as unknown as DataSource,
      { get: jest.fn().mockReturnValue('false') } as never,
    );
  });

  it('normaliza y registra una ficha, y permite buscarla con paginación', async () => {
    const creado = await service.crear({
      nombres: '  Lucía ',
      apellidos: ' Ramos Vega  ',
      email: '  LUCIA@example.test ',
      telefono: '  +51987654321  ',
    });

    expect(creado).toMatchObject({
      nombres: 'Lucía',
      apellidos: 'Ramos Vega',
      email: 'lucia@example.test',
      telefono: '+51987654321',
    });

    clientes.findAndCount.mockResolvedValue([[creado], 1]);
    await expect(service.listar({ q: 'lucía', pagina: 1, limite: 10 })).resolves.toMatchObject({
      items: [creado],
      pagina: 1,
      limite: 10,
      total: 1,
      paginas: 1,
    });
  });

  it('rechaza documento sin tipo y documento duplicado', async () => {
    await expect(
      service.crear({ nombres: 'Ana', apellidos: 'Paz', numeroDocumento: '74839215' }),
    ).rejects.toBeInstanceOf(BadRequestException);

    clientes.findOne.mockResolvedValue({ id: 'otro-cliente' } as ClienteEntity);
    await expect(
      service.crear({
        nombres: 'Ana',
        apellidos: 'Paz',
        tipoDocumento: TipoDocumento.DNI,
        numeroDocumento: '74839215',
      }),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('actualiza y limpia campos opcionales, y rechaza clientes inexistentes', async () => {
    clientes.findOne.mockResolvedValue({
      id: '00000000-0000-4000-8000-000000000001',
      nombres: 'Lucía',
      apellidos: 'Ramos',
      tipoDocumento: null,
      numeroDocumento: null,
      telefono: '+51987654321',
      email: 'lucia@example.test',
      fechaNacimiento: null,
      notas: null,
      activo: true,
    } as ClienteEntity);

    const actualizado = await service.actualizar('00000000-0000-4000-8000-000000000001', {
      telefono: null,
      email: null,
    });
    expect(actualizado).toMatchObject({ telefono: null, email: null });

    clientes.findOne.mockResolvedValue(null);
    await expect(service.obtener('00000000-0000-4000-8000-000000000099')).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('devuelve listas vacías si aún no existen tablas de citas y ventas y libera la conexión', async () => {
    clientes.findOne.mockResolvedValue({
      id: '00000000-0000-4000-8000-000000000001',
      activo: true,
    } as ClienteEntity);
    await expect(service.historialCitas('00000000-0000-4000-8000-000000000001')).resolves.toEqual(
      [],
    );
    await expect(service.historialCompras('00000000-0000-4000-8000-000000000001')).resolves.toEqual(
      [],
    );
    expect(queryRunner.release).toHaveBeenCalledTimes(2);
    expect(dataSource.query).not.toHaveBeenCalled();
  });
});
