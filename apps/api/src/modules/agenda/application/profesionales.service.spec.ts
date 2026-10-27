import { BadRequestException, ConflictException } from '@nestjs/common';
import { DataSource, Repository } from 'typeorm';
import { UserRole } from '../../identidad/domain/user-role';
import { UserEntity } from '../../identidad/infrastructure/persistence/user.entity';
import { ServicioEntity } from '../infrastructure/persistence/servicio.entity';
import { BloqueoProfesionalEntity } from '../infrastructure/persistence/bloqueo-profesional.entity';
import { CitaEntity } from '../infrastructure/persistence/cita.entity';
import { HorarioProfesionalEntity } from '../infrastructure/persistence/horario-profesional.entity';
import { ProfesionalEntity } from '../infrastructure/persistence/profesional.entity';
import { ProfesionalesService } from './profesionales.service';

describe('[Component:Profesionales][Core][Fast] ProfesionalesService', () => {
  const profesionales = {
    findOne: jest.fn(),
    find: jest.fn(),
    create: jest.fn((value) => value),
    save: jest.fn((value) => Promise.resolve(value)),
  };
  const usuarios = { findOne: jest.fn() };
  const servicios = { findBy: jest.fn(), findOne: jest.fn() };
  const horarios = { find: jest.fn() };
  const bloqueos = { find: jest.fn(), create: jest.fn((value) => value), save: jest.fn() };
  const citas = { find: jest.fn() };
  const dataSource = {
    transaction: jest.fn(),
    createQueryBuilder: jest.fn(),
  };
  let service: ProfesionalesService;

  beforeEach(() => {
    jest.clearAllMocks();
    profesionales.create.mockImplementation((value) => value);
    profesionales.save.mockImplementation((value) => Promise.resolve(value));
    bloqueos.create.mockImplementation((value) => value);
    service = new ProfesionalesService(
      profesionales as unknown as Repository<ProfesionalEntity>,
      usuarios as unknown as Repository<UserEntity>,
      servicios as unknown as Repository<ServicioEntity>,
      horarios as unknown as Repository<HorarioProfesionalEntity>,
      bloqueos as unknown as Repository<BloqueoProfesionalEntity>,
      citas as unknown as Repository<CitaEntity>,
      dataSource as unknown as DataSource,
    );
  });

  it('crea perfil para una cuenta activa con rol barbero', async () => {
    const usuario = { id: 'user-1', role: UserRole.BARBER, active: true };
    usuarios.findOne.mockResolvedValue(usuario);
    profesionales.findOne.mockResolvedValue(null);

    const result = await service.crear({
      usuarioId: 'user-1',
      especialidad: '  Degradados  ',
      descripcion: '  Perfil demo  ',
    });

    expect(result).toMatchObject({
      usuario,
      especialidad: 'Degradados',
      descripcion: 'Perfil demo',
      activo: true,
      servicios: [],
    });
    expect(profesionales.save).toHaveBeenCalledTimes(1);
  });

  it('rechaza usuarios que no sean barberos activos', async () => {
    usuarios.findOne.mockResolvedValue({ id: 'user-2', role: UserRole.RECEPTION, active: true });

    await expect(service.crear({ usuarioId: 'user-2' })).rejects.toBeInstanceOf(
      BadRequestException,
    );
    expect(profesionales.save).not.toHaveBeenCalled();
  });

  it('rechaza un segundo perfil para la misma cuenta', async () => {
    usuarios.findOne.mockResolvedValue({ id: 'user-1', role: UserRole.BARBER, active: true });
    profesionales.findOne.mockResolvedValue({ id: 'professional-1' });

    await expect(service.crear({ usuarioId: 'user-1' })).rejects.toBeInstanceOf(
      ConflictException,
    );
  });

  it('valida y rechaza horarios de trabajo superpuestos antes de persistir', async () => {
    profesionales.findOne.mockResolvedValue({ id: 'professional-1', activo: true });

    await expect(
      service.configurarHorarios('professional-1', {
        horarios: [
          { diaSemana: 1, inicio: '09:00', fin: '13:00' },
          { diaSemana: 1, inicio: '12:30', fin: '17:00' },
        ],
      }),
    ).rejects.toThrow('Los horarios de un mismo día no pueden superponerse.');
    expect(dataSource.transaction).not.toHaveBeenCalled();
  });

  it('reemplaza horarios de forma transaccional', async () => {
    const profesional = { id: 'professional-1', activo: true };
    profesionales.findOne.mockResolvedValue(profesional);
    const repository = {
      delete: jest.fn().mockResolvedValue(undefined),
      create: jest.fn((value) => value),
      save: jest.fn((value) => Promise.resolve(value)),
    };
    dataSource.transaction.mockImplementation((callback) =>
      callback({ getRepository: () => repository }),
    );

    await service.configurarHorarios('professional-1', {
      horarios: [{ diaSemana: 1, inicio: '09:00', fin: '13:00' }],
    });

    expect(repository.delete).toHaveBeenCalledWith({ profesional: { id: 'professional-1' } });
    expect(repository.save).toHaveBeenCalledWith([
      { profesional, diaSemana: 1, inicio: '09:00', fin: '13:00' },
    ]);
  });

  it('calcula turnos del servicio después de restar un período no disponible', async () => {
    profesionales.findOne.mockResolvedValue({ id: 'professional-1', activo: true });
    horarios.find.mockResolvedValue([{ inicio: '09:00:00', fin: '12:00:00' }]);
    bloqueos.find.mockResolvedValue([
      {
        inicio: new Date(2026, 9, 19, 10, 0),
        fin: new Date(2026, 9, 19, 10, 30),
      },
    ]);
    citas.find.mockResolvedValue([]);
    servicios.findOne.mockResolvedValue({ id: 'service-1', duracionMinutos: 30, activo: true });
    const queryBuilder = {
      select: jest.fn().mockReturnThis(),
      from: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      getRawOne: jest.fn().mockResolvedValue({ 1: 1 }),
    };
    dataSource.createQueryBuilder.mockReturnValue(queryBuilder);

    const result = await service.consultarDisponibilidad('professional-1', {
      fecha: '2026-10-19',
      servicioId: 'service-1',
    });

    expect(result).toMatchObject({
      duracionMinutos: 30,
      slots: [
        { inicio: '09:00', fin: '09:30' },
        { inicio: '09:30', fin: '10:00' },
        { inicio: '10:30', fin: '11:00' },
        { inicio: '11:00', fin: '11:30' },
        { inicio: '11:30', fin: '12:00' },
      ],
    });
  });
});
