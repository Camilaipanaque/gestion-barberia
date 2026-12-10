import { ConflictException } from '@nestjs/common';
import { DataSource, Repository } from 'typeorm';
import { EstadoCita } from '../domain/estado-cita';
import { BloqueoProfesionalEntity } from '../infrastructure/persistence/bloqueo-profesional.entity';
import { CitaEntity } from '../infrastructure/persistence/cita.entity';
import { ExcepcionHorarioProfesionalEntity } from '../infrastructure/persistence/excepcion-horario-profesional.entity';
import { HorarioProfesionalEntity } from '../infrastructure/persistence/horario-profesional.entity';
import { ProfesionalEntity } from '../infrastructure/persistence/profesional.entity';
import { ServicioEntity } from '../infrastructure/persistence/servicio.entity';
import {
  AplicarExcepcionHorarioDto,
  ExcepcionHorarioDto,
} from '../interface/http/dto/excepcion-horario.dto';
import { limaDateTime } from './business-time';
import { ProfesionalesService } from './profesionales.service';

describe('[Component:Professionals][Core][Fast] Professional schedule exceptions', () => {
  const professional = { id: 'professional-1', activo: true };
  const weeklyHours = [{ inicio: '15:00:00', fin: '21:00:00' }];
  const professionalsRepo = { findOne: jest.fn() };
  const servicesRepo = { findOne: jest.fn() };
  const hoursRepo = { find: jest.fn() };
  const blocksRepo = { find: jest.fn() };
  const appointmentsRepo = { find: jest.fn(), save: jest.fn(), createQueryBuilder: jest.fn() };
  const exceptionRepo = {
    find: jest.fn(),
    findOne: jest.fn(),
    create: jest.fn((value) => value),
    save: jest.fn((value) => Promise.resolve(value)),
  };
  const appointmentBuilder = {
    where: jest.fn().mockReturnThis(),
    andWhere: jest.fn().mockReturnThis(),
    orderBy: jest.fn().mockReturnThis(),
    getMany: jest.fn(),
  };
  const manager = {
    getRepository: jest.fn((entity) => {
      if (entity === ProfesionalEntity) return professionalsRepo;
      if (entity === ServicioEntity) return servicesRepo;
      if (entity === HorarioProfesionalEntity) return hoursRepo;
      if (entity === BloqueoProfesionalEntity) return blocksRepo;
      if (entity === ExcepcionHorarioProfesionalEntity) return exceptionRepo;
      return appointmentsRepo;
    }),
  };
  const dataSource = {
    manager,
    transaction: jest.fn((callback) => callback(manager)),
    createQueryBuilder: jest.fn(),
  };
  let service: ProfesionalesService;

  beforeEach(() => {
    jest.clearAllMocks();
    professionalsRepo.findOne.mockResolvedValue(professional);
    servicesRepo.findOne.mockResolvedValue({ id: 'service-1', activo: true, duracionMinutos: 20 });
    hoursRepo.find.mockResolvedValue(weeklyHours);
    blocksRepo.find.mockResolvedValue([]);
    appointmentsRepo.find.mockResolvedValue([]);
    appointmentsRepo.createQueryBuilder.mockReturnValue(appointmentBuilder);
    appointmentBuilder.getMany.mockResolvedValue([]);
    exceptionRepo.find.mockResolvedValue([]);
    exceptionRepo.findOne.mockResolvedValue(null);
    const assignmentBuilder = {
      select: jest.fn().mockReturnThis(),
      from: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      getRawOne: jest.fn().mockResolvedValue({ 1: 1 }),
    };
    dataSource.createQueryBuilder.mockReturnValue(assignmentBuilder);
    service = new ProfesionalesService(
      professionalsRepo as unknown as Repository<ProfesionalEntity>,
      servicesRepo as unknown as Repository<ServicioEntity>,
      hoursRepo as unknown as Repository<HorarioProfesionalEntity>,
      blocksRepo as unknown as Repository<BloqueoProfesionalEntity>,
      appointmentsRepo as unknown as Repository<CitaEntity>,
      exceptionRepo as unknown as Repository<ExcepcionHorarioProfesionalEntity>,
      dataSource as unknown as DataSource,
    );
  });

  const oneDayChange = (turno = { inicio: '16:00', fin: '21:00' }): ExcepcionHorarioDto => ({
    desde: '2026-11-11',
    hasta: '2026-11-11',
    motivo: 'Temporada de lluvias',
    horarios: [{ diaSemana: 3, cerrado: false, turnos: [turno] }],
  });

  it('returns only slots from the effective one-day override and respects the service duration', async () => {
    exceptionRepo.find.mockResolvedValue([
      {
        id: 'exception-1',
        desde: '2026-11-11',
        hasta: '2026-11-11',
        activo: true,
        horarios: [{ diaSemana: 3, cerrado: false, turnos: [{ inicio: '16:00', fin: '17:00' }] }],
      },
    ]);

    const result = await service.consultarDisponibilidad('professional-1', {
      fecha: '2026-11-11',
      servicioId: 'service-1',
    });

    expect(result.slots).toEqual([
      { inicio: '16:00', fin: '16:20' },
      { inicio: '16:20', fin: '16:40' },
      { inicio: '16:40', fin: '17:00' },
    ]);
  });

  it('keeps Tuesday closed even if an old weekly row or exception tries to open it', async () => {
    exceptionRepo.find.mockResolvedValue([
      {
        id: 'exception-1',
        desde: '2026-11-10',
        hasta: '2026-11-10',
        activo: true,
        horarios: [{ diaSemana: 2, cerrado: false, turnos: [{ inicio: '09:00', fin: '13:00' }] }],
      },
    ]);
    hoursRepo.find.mockResolvedValue([{ diaSemana: 2, inicio: '09:00:00', fin: '13:00:00' }]);

    const result = await service.consultarDisponibilidad('professional-1', {
      fecha: '2026-11-10',
      servicioId: 'service-1',
    });

    expect(result.slots).toEqual([]);
    expect(hoursRepo.find).not.toHaveBeenCalled();
  });

  it('uses a date-range schedule for a season without changing the habitual weekly rows', async () => {
    const rainySeason = {
      id: 'season-1',
      desde: '2027-01-01',
      hasta: '2027-02-28',
      activo: true,
      horarios: [{ diaSemana: 1, cerrado: false, turnos: [{ inicio: '09:00', fin: '13:00' }] }],
    } as ExcepcionHorarioProfesionalEntity;
    exceptionRepo.find.mockResolvedValue([rainySeason]);

    const effective = await service.obtenerHorariosEfectivos('professional-1', '2027-01-04');

    expect(effective).toEqual([{ inicio: '09:00', fin: '13:00' }]);
    expect(hoursRepo.find).not.toHaveBeenCalled();
  });

  it('previews appointments outside a seasonal change and protects the confirmation snapshot', async () => {
    const appointment = {
      id: 'appointment-1',
      inicio: limaDateTime('2026-11-11', '15:00'),
      fin: limaDateTime('2026-11-11', '15:20'),
      nombreServicio: 'Corte',
      estado: EstadoCita.PENDING,
    };
    appointmentBuilder.getMany.mockResolvedValue([appointment]);
    const change = oneDayChange();
    const preview = await service.previsualizarExcepcionHorario('professional-1', change);
    expect(preview.citasAfectadas).toHaveLength(1);
    expect(preview.citasAfectadas[0]).toMatchObject({
      id: 'appointment-1',
      servicio: 'Corte',
      estado: EstadoCita.PENDING,
    });

    const changedAgenda = { ...appointment, inicio: limaDateTime('2026-11-11', '15:30') };
    appointmentBuilder.getMany.mockResolvedValue([changedAgenda]);
    await expect(
      service.crearExcepcionHorario(
        'professional-1',
        {
          ...change,
          tokenConfirmacion: preview.tokenConfirmacion,
        } as AplicarExcepcionHorarioDto,
        'admin-1',
      ),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(exceptionRepo.save).not.toHaveBeenCalled();
  });

  it('applies a previewed override without modifying existing appointments', async () => {
    const change = oneDayChange();
    const preview = await service.previsualizarExcepcionHorario('professional-1', change);
    await service.crearExcepcionHorario(
      'professional-1',
      {
        ...change,
        tokenConfirmacion: preview.tokenConfirmacion,
      } as AplicarExcepcionHorarioDto,
      'admin-1',
    );

    expect(exceptionRepo.save).toHaveBeenCalledWith(
      expect.objectContaining({ activo: true, motivo: change.motivo, creadoPorId: 'admin-1' }),
    );
    expect(appointmentsRepo.save).not.toHaveBeenCalled();
  });

  it('restores the habitual hours after an exception is previewed', async () => {
    const exception = {
      id: 'exception-1',
      profesional: professional,
      desde: '2026-11-11',
      hasta: '2026-11-11',
      motivo: 'Temporal',
      horarios: [{ diaSemana: 3, cerrado: false, turnos: [{ inicio: '16:00', fin: '21:00' }] }],
      activo: true,
    } as ExcepcionHorarioProfesionalEntity;
    exceptionRepo.findOne.mockResolvedValue(exception);
    exceptionRepo.find.mockResolvedValue([exception]);
    const preview = await service.previsualizarRestauracionHorario('professional-1', 'exception-1');
    await service.restaurarHorarioHabitual(
      'professional-1',
      'exception-1',
      preview.tokenConfirmacion,
    );

    expect(exceptionRepo.save).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'exception-1', activo: false }),
    );
    expect(
      await service.obtenerHorariosEfectivos(
        'professional-1',
        '2026-11-11',
        manager as never,
        [],
        'exception-1',
      ),
    ).toEqual([{ inicio: '15:00', fin: '21:00' }]);
  });
});
