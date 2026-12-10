import { ConflictException } from '@nestjs/common';
import { DataSource, Repository } from 'typeorm';
import { EstadoCita } from '../domain/estado-cita';
import { BloqueoProfesionalEntity } from '../infrastructure/persistence/bloqueo-profesional.entity';
import { CitaEntity } from '../infrastructure/persistence/cita.entity';
import { ServicioEntity } from '../infrastructure/persistence/servicio.entity';
import { ExcepcionHorarioProfesionalEntity } from '../infrastructure/persistence/excepcion-horario-profesional.entity';
import { HorarioProfesionalEntity } from '../infrastructure/persistence/horario-profesional.entity';
import { ProfesionalEntity } from '../infrastructure/persistence/profesional.entity';
import {
  ConfigurarHorariosDto,
  PrevisualizarHorariosDto,
} from '../interface/http/dto/configurar-horarios.dto';
import { limaDateTime } from './business-time';
import { ProfesionalesService } from './profesionales.service';

describe('[Component:Professionals][Core][Fast] Weekly schedule safety preview', () => {
  const weeklyDay = 3;
  const appointmentDate = '2099-01-07';
  const appointments: CitaEntity[] = [];
  const professional = { id: 'professional-1', activo: true };
  const professionalsRepo = { findOne: jest.fn() };
  const hoursRepo = {
    find: jest.fn(),
    delete: jest.fn().mockResolvedValue(undefined),
    create: jest.fn((value) => value),
    save: jest.fn((rows) => Promise.resolve(rows)),
  };
  const exceptionsRepo = { find: jest.fn() };
  const appointmentBuilder = {
    where: jest.fn().mockReturnThis(),
    andWhere: jest.fn().mockReturnThis(),
    orderBy: jest.fn().mockReturnThis(),
    setLock: jest.fn().mockReturnThis(),
    getMany: jest.fn(() => Promise.resolve(appointments)),
  };
  const appointmentsRepo = {
    createQueryBuilder: jest.fn(() => appointmentBuilder),
    save: jest.fn(),
  };
  const manager = {
    getRepository: jest.fn((entity) => {
      if (entity === ProfesionalEntity) return professionalsRepo;
      if (entity === ExcepcionHorarioProfesionalEntity) return exceptionsRepo;
      if (entity === HorarioProfesionalEntity) return hoursRepo;
      if (entity === CitaEntity) return appointmentsRepo;
      return {};
    }),
  };
  const dataSource = {
    manager,
    transaction: jest.fn((callback) => callback(manager)),
  };
  let service: ProfesionalesService;

  const appointment = (id: string, time: string, estado: EstadoCita) => {
    const inicio = limaDateTime(appointmentDate, time);
    return {
      id,
      inicio,
      fin: new Date(inicio.getTime() + 30 * 60_000),
      nombreServicio: 'Corte',
      estado,
    } as CitaEntity;
  };
  const proposedMorning: PrevisualizarHorariosDto = {
    horarios: [{ diaSemana: weeklyDay, inicio: '09:00', fin: '12:00' }],
  };

  beforeEach(() => {
    jest.clearAllMocks();
    appointments.splice(0);
    professionalsRepo.findOne.mockResolvedValue(professional);
    exceptionsRepo.find.mockResolvedValue([]);
    hoursRepo.find.mockResolvedValue([]);
    appointmentBuilder.getMany.mockImplementation(() => Promise.resolve([...appointments]));
    dataSource.transaction.mockImplementation((callback) => callback(manager));
    service = new ProfesionalesService(
      professionalsRepo as unknown as Repository<ProfesionalEntity>,
      {} as Repository<ServicioEntity>,
      hoursRepo as unknown as Repository<HorarioProfesionalEntity>,
      {} as Repository<BloqueoProfesionalEntity>,
      appointmentsRepo as unknown as Repository<CitaEntity>,
      exceptionsRepo as unknown as Repository<ExcepcionHorarioProfesionalEntity>,
      dataSource as unknown as DataSource,
    );
  });

  it('lists future pending and confirmed appointments outside the proposed weekly hours', async () => {
    appointments.push(
      appointment('pending-outside', '13:00', EstadoCita.PENDING),
      appointment('confirmed-outside', '14:00', EstadoCita.CONFIRMED),
    );

    const preview = await service.previsualizarHorarios('professional-1', proposedMorning);

    expect(preview.citasAfectadas.map((item) => item.id)).toEqual([
      'pending-outside',
      'confirmed-outside',
    ]);
    expect(appointmentBuilder.andWhere).toHaveBeenCalledWith('cita.status IN (:...estados)', {
      estados: [EstadoCita.PENDING, EstadoCita.CONFIRMED],
    });
    expect(hoursRepo.delete).not.toHaveBeenCalled();
    expect(appointmentsRepo.save).not.toHaveBeenCalled();
  });

  it('uses active date exceptions instead of the proposed weekly base hours', async () => {
    appointments.push(appointment('appointment-in-exception', '10:00', EstadoCita.CONFIRMED));
    exceptionsRepo.find.mockResolvedValue([
      {
        id: 'active-exception',
        desde: appointmentDate,
        hasta: appointmentDate,
        activo: true,
        horarios: [
          { diaSemana: weeklyDay, cerrado: false, turnos: [{ inicio: '09:00', fin: '12:00' }] },
        ],
      } as ExcepcionHorarioProfesionalEntity,
    ]);

    const preview = await service.previsualizarHorarios('professional-1', { horarios: [] });

    expect(preview.citasAfectadas).toEqual([]);
    expect(preview.tokenConfirmacion).toHaveLength(64);
  });

  it('rejects a stale preview when a future appointment changes before confirmation', async () => {
    appointments.push(appointment('appointment-that-still-fits', '10:00', EstadoCita.PENDING));
    const preview = await service.previsualizarHorarios('professional-1', proposedMorning);
    appointments.push(appointment('new-confirmed-appointment', '13:00', EstadoCita.CONFIRMED));

    await expect(
      service.configurarHorarios('professional-1', {
        ...proposedMorning,
        tokenConfirmacion: preview.tokenConfirmacion,
      } as ConfigurarHorariosDto),
    ).rejects.toBeInstanceOf(ConflictException);

    expect(appointmentBuilder.setLock).toHaveBeenCalledWith('pessimistic_write');
    expect(hoursRepo.delete).not.toHaveBeenCalled();
    expect(hoursRepo.save).not.toHaveBeenCalled();
    expect(appointmentsRepo.save).not.toHaveBeenCalled();
  });

  it('rejects a stale preview when an active temporary exception changes', async () => {
    const exception = {
      id: 'active-exception',
      desde: appointmentDate,
      hasta: appointmentDate,
      activo: true,
      horarios: [
        { diaSemana: weeklyDay, cerrado: false, turnos: [{ inicio: '09:00', fin: '12:00' }] },
      ],
    } as ExcepcionHorarioProfesionalEntity;
    exceptionsRepo.find.mockResolvedValue([exception]);
    const preview = await service.previsualizarHorarios('professional-1', proposedMorning);
    exception.horarios = [{ diaSemana: weeklyDay, cerrado: true, turnos: [] }];

    await expect(
      service.configurarHorarios('professional-1', {
        ...proposedMorning,
        tokenConfirmacion: preview.tokenConfirmacion,
      } as ConfigurarHorariosDto),
    ).rejects.toBeInstanceOf(ConflictException);

    expect(hoursRepo.delete).not.toHaveBeenCalled();
    expect(appointmentsRepo.save).not.toHaveBeenCalled();
  });

  it('rejects a stale preview when another admin changes the weekly base hours', async () => {
    const existingHours = [{ diaSemana: weeklyDay, inicio: '08:00', fin: '17:00' }];
    hoursRepo.find.mockResolvedValue(existingHours);
    const preview = await service.previsualizarHorarios('professional-1', proposedMorning);
    existingHours[0]!.fin = '16:00';

    await expect(
      service.configurarHorarios('professional-1', {
        ...proposedMorning,
        tokenConfirmacion: preview.tokenConfirmacion,
      } as ConfigurarHorariosDto),
    ).rejects.toBeInstanceOf(ConflictException);

    expect(hoursRepo.delete).not.toHaveBeenCalled();
    expect(appointmentsRepo.save).not.toHaveBeenCalled();
  });

  it('confirms the new hours without changing affected appointments', async () => {
    appointments.push(appointment('confirmed-preserved', '13:00', EstadoCita.CONFIRMED));
    const preview = await service.previsualizarHorarios('professional-1', proposedMorning);

    await service.configurarHorarios('professional-1', {
      ...proposedMorning,
      tokenConfirmacion: preview.tokenConfirmacion,
    } as ConfigurarHorariosDto);

    expect(hoursRepo.delete).toHaveBeenCalledWith({ profesional: { id: 'professional-1' } });
    expect(hoursRepo.save).toHaveBeenCalledWith([
      { profesional: professional, diaSemana: weeklyDay, inicio: '09:00', fin: '12:00' },
    ]);
    expect(appointmentsRepo.save).not.toHaveBeenCalled();
  });

  it('keeps Tuesday closed when previewing or saving weekly hours', async () => {
    const tuesday = { horarios: [{ diaSemana: 2, inicio: '09:00', fin: '13:00' }] };

    await expect(service.previsualizarHorarios('professional-1', tuesday)).rejects.toThrow(
      'Los martes permanecen cerrados',
    );
    await expect(
      service.configurarHorarios('professional-1', {
        ...tuesday,
        tokenConfirmacion: '0'.repeat(64),
      } as ConfigurarHorariosDto),
    ).rejects.toThrow('Los martes permanecen cerrados');
    expect(hoursRepo.delete).not.toHaveBeenCalled();
  });
});
