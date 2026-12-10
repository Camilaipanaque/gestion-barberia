import { BadRequestException, ConflictException } from '@nestjs/common';
import { DataSource, EntityManager, Repository } from 'typeorm';
import { ClienteEntity } from '../../clientes/infrastructure/persistence/cliente.entity';
import { UserRole } from '../../identidad/domain/user-role';
import { EstadoCita } from '../domain/estado-cita';
import { CitaEntity } from '../infrastructure/persistence/cita.entity';
import { BloqueoProfesionalEntity } from '../infrastructure/persistence/bloqueo-profesional.entity';
import { ProfesionalEntity } from '../infrastructure/persistence/profesional.entity';
import { ServicioEntity } from '../infrastructure/persistence/servicio.entity';
import { CitasService } from './citas.service';
import { ProfesionalesService } from './profesionales.service';
import { limaDate, limaDateTime } from './business-time';

describe('[Component:Agenda][Core][Fast] CitasService', () => {
  const citaBuilder = {
    where: jest.fn(),
    andWhere: jest.fn(),
    getOne: jest.fn(),
    leftJoinAndSelect: jest.fn(),
    orderBy: jest.fn(),
    skip: jest.fn(),
    take: jest.fn(),
    getManyAndCount: jest.fn(),
  };
  const asignacionBuilder = {
    select: jest.fn(),
    from: jest.fn(),
    where: jest.fn(),
    getRawOne: jest.fn(),
  };
  const citasRepo = { createQueryBuilder: jest.fn(), findOne: jest.fn(), save: jest.fn() };
  const profesionalRepo = { findOne: jest.fn() };
  const clienteRepo = { findOne: jest.fn() };
  const servicioRepo = { findOne: jest.fn() };
  const horariosService = { obtenerHorariosEfectivos: jest.fn() };
  const bloqueoRepo = { find: jest.fn() };
  const appointmentManagerRepo = {
    create: jest.fn((value) => value),
    save: jest.fn((value) => Promise.resolve({ id: 'appointment-1', ...value })),
    createQueryBuilder: jest.fn(),
  };
  const dataSource = { transaction: jest.fn() };
  const manager = {
    getRepository: jest.fn((entity) => {
      if (entity === ProfesionalEntity) return profesionalRepo;
      if (entity === ClienteEntity) return clienteRepo;
      if (entity === ServicioEntity) return servicioRepo;
      if (entity === BloqueoProfesionalEntity) return bloqueoRepo;
      return appointmentManagerRepo;
    }),
    createQueryBuilder: jest.fn(() => asignacionBuilder),
  };
  let service: CitasService;
  let fechaHora: string;

  beforeEach(() => {
    jest.clearAllMocks();
    const future = new Date();
    future.setDate(future.getDate() + 2);
    future.setHours(10, 0, 0, 0);
    fechaHora = future.toISOString();
    profesionalRepo.findOne.mockResolvedValue({
      id: 'professional-1',
      activo: true,
      usuario: { fullName: 'Diego Prueba' },
    });
    clienteRepo.findOne.mockResolvedValue({ id: 'client-1', nombres: 'Ana', apellidos: 'Prueba' });
    servicioRepo.findOne.mockResolvedValue({
      id: 'service-1',
      nombre: 'Corte clásico',
      precio: '35.00',
      duracionMinutos: 30,
    });
    horariosService.obtenerHorariosEfectivos.mockResolvedValue([{ inicio: '00:00', fin: '23:59' }]);
    bloqueoRepo.find.mockResolvedValue([]);
    asignacionBuilder.select.mockReturnThis();
    asignacionBuilder.from.mockReturnThis();
    asignacionBuilder.where.mockReturnThis();
    asignacionBuilder.getRawOne.mockResolvedValue({ asignado: 1 });
    citaBuilder.where.mockReturnThis();
    citaBuilder.andWhere.mockReturnThis();
    citaBuilder.getOne.mockResolvedValue(null);
    citaBuilder.leftJoinAndSelect.mockReturnThis();
    citaBuilder.orderBy.mockReturnThis();
    citaBuilder.skip.mockReturnThis();
    citaBuilder.take.mockReturnThis();
    citaBuilder.getManyAndCount.mockResolvedValue([[], 0]);
    appointmentManagerRepo.createQueryBuilder.mockReturnValue(citaBuilder);
    citasRepo.createQueryBuilder.mockReturnValue(citaBuilder);
    dataSource.transaction.mockImplementation((callback) => callback(manager));
    service = new CitasService(
      citasRepo as unknown as Repository<CitaEntity>,
      dataSource as unknown as DataSource,
      horariosService as unknown as ProfesionalesService,
    );
  });

  it('registra una cita pendiente con snapshots del servicio y del profesional', async () => {
    const result = await service.crear({
      clienteId: 'client-1',
      profesionalId: 'professional-1',
      servicioId: 'service-1',
      fechaHora,
      notas: '  Referencia de corte  ',
    });

    expect(result).toMatchObject({
      estado: EstadoCita.PENDING,
      nombreServicio: 'Corte clásico',
      nombreProfesional: 'Diego Prueba',
      precio: '35.00',
      duracionMinutos: 30,
      notas: 'Referencia de corte',
      fechaHora: new Date(fechaHora),
    });
    expect(profesionalRepo.findOne).toHaveBeenCalledWith(
      expect.objectContaining({ lock: { mode: 'pessimistic_write' } }),
    );
  });

  it('rechaza una cita cuyo servicio no está asignado al profesional', async () => {
    asignacionBuilder.getRawOne.mockResolvedValue(null);

    await expect(
      service.crear({
        clienteId: 'client-1',
        profesionalId: 'professional-1',
        servicioId: 'service-1',
        fechaHora,
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(appointmentManagerRepo.save).not.toHaveBeenCalled();
  });

  it('rechaza un intervalo que se superpone con otra cita no cancelada', async () => {
    citaBuilder.getOne.mockResolvedValue({ id: 'other-appointment' });

    await expect(
      service.crear({
        clienteId: 'client-1',
        profesionalId: 'professional-1',
        servicioId: 'service-1',
        fechaHora,
      }),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(appointmentManagerRepo.save).not.toHaveBeenCalled();
  });

  it('rechaza citas de martes aunque existiera un turno semanal antiguo', async () => {
    const today = limaDate(new Date());
    const tuesday = new Date(`${today}T00:00:00Z`);
    const daysUntilTuesday = (2 - tuesday.getUTCDay() + 7) % 7 || 7;
    tuesday.setUTCDate(tuesday.getUTCDate() + daysUntilTuesday);
    const date = tuesday.toISOString().slice(0, 10);
    const fechaMartes = limaDateTime(date, '10:00').toISOString();

    await expect(
      service.crear({
        clienteId: 'client-1',
        profesionalId: 'professional-1',
        servicioId: 'service-1',
        fechaHora: fechaMartes,
      }),
    ).rejects.toThrow('Los martes permanecen cerrados');
    expect(appointmentManagerRepo.save).not.toHaveBeenCalled();
  });

  it('filtra las citas actuales por fecha y hora futura sin cambiar el historial por defecto', async () => {
    await service.listar(
      { estado: EstadoCita.PENDING, soloFuturas: 'true', pagina: 1, limite: 20 },
      { user: { id: 'admin-1', role: UserRole.ADMIN } } as never,
    );

    expect(citaBuilder.andWhere).toHaveBeenCalledWith('cita.inicio > :ahora', {
      ahora: expect.any(Date),
    });

    citaBuilder.andWhere.mockClear();
    await service.listar({ estado: EstadoCita.PENDING, pagina: 1, limite: 20 }, {
      user: { id: 'admin-1', role: UserRole.ADMIN },
    } as never);

    expect(citaBuilder.andWhere).not.toHaveBeenCalledWith(
      'cita.inicio > :ahora',
      expect.anything(),
    );
  });
});
