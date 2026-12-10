import { ConflictException } from '@nestjs/common';
import { DataSource, Repository } from 'typeorm';
import { ServicioEntity } from '../infrastructure/persistence/servicio.entity';
import { BloqueoProfesionalEntity } from '../infrastructure/persistence/bloqueo-profesional.entity';
import { CitaEntity } from '../infrastructure/persistence/cita.entity';
import { HorarioProfesionalEntity } from '../infrastructure/persistence/horario-profesional.entity';
import { ProfesionalEntity } from '../infrastructure/persistence/profesional.entity';
import { ExcepcionHorarioProfesionalEntity } from '../infrastructure/persistence/excepcion-horario-profesional.entity';
import { ProfesionalesService } from './profesionales.service';

describe('[Component:Profesionales][Core][Fast] ProfesionalesService', () => {
  const profesionales = {
    findOne: jest.fn(),
    find: jest.fn(),
    create: jest.fn((value) => value),
    save: jest.fn((value) => Promise.resolve(value)),
  };
  const servicios = { findBy: jest.fn(), findOne: jest.fn() };
  const horarios = { find: jest.fn() };
  const bloqueos = {
    find: jest.fn(),
    findOne: jest.fn(),
    create: jest.fn((value) => value),
    save: jest.fn(),
    remove: jest.fn(),
  };
  const citas = { find: jest.fn(), count: jest.fn() };
  const excepciones = { find: jest.fn(), findOne: jest.fn() };
  const manager = {
    getRepository: jest.fn((entity) =>
      entity === ExcepcionHorarioProfesionalEntity ? excepciones : horarios,
    ),
  };
  const dataSource = {
    transaction: jest.fn(),
    createQueryBuilder: jest.fn(),
    manager,
  };
  let service: ProfesionalesService;

  beforeEach(() => {
    jest.clearAllMocks();
    profesionales.create.mockImplementation((value) => value);
    profesionales.save.mockImplementation((value) => Promise.resolve(value));
    bloqueos.create.mockImplementation((value) => value);
    excepciones.find.mockResolvedValue([]);
    service = new ProfesionalesService(
      profesionales as unknown as Repository<ProfesionalEntity>,
      servicios as unknown as Repository<ServicioEntity>,
      horarios as unknown as Repository<HorarioProfesionalEntity>,
      bloqueos as unknown as Repository<BloqueoProfesionalEntity>,
      citas as unknown as Repository<CitaEntity>,
      excepciones as unknown as Repository<ExcepcionHorarioProfesionalEntity>,
      dataSource as unknown as DataSource,
    );
  });

  it('crea un perfil profesional sin cuenta de acceso', async () => {
    profesionales.findOne.mockResolvedValue(null);

    const result = await service.crear({
      nombre: 'Camila Ipanaque Lecarnaque',
      especialidad: '  Degradados  ',
      descripcion: '  Perfil demo  ',
    });

    expect(result).toMatchObject({
      usuario: null,
      nombre: 'Camila Ipanaque Lecarnaque',
      especialidad: 'Degradados',
      descripcion: 'Perfil demo',
      activo: true,
      servicios: [],
    });
    expect(profesionales.save).toHaveBeenCalledTimes(1);
  });

  it('rechaza profesionales duplicados por nombre', async () => {
    profesionales.findOne.mockResolvedValue({ id: 'professional-1' });

    await expect(service.crear({ nombre: 'Camila Ipanaque Lecarnaque' })).rejects.toBeInstanceOf(
      ConflictException,
    );
  });

  it('requiere confirmación explícita para desactivar con citas futuras', async () => {
    citas.count.mockResolvedValue(1);
    profesionales.findOne.mockResolvedValue({
      id: 'professional-1',
      nombre: 'Profesional',
      activo: true,
    });

    await expect(service.actualizar('professional-1', { activo: false })).rejects.toThrow(
      'tiene 1 cita(s) futura(s)',
    );
    expect(profesionales.save).not.toHaveBeenCalled();

    profesionales.findOne.mockResolvedValue({
      id: 'professional-1',
      nombre: 'Profesional',
      activo: true,
    });
    await service.actualizar('professional-1', { activo: false, confirmarDesactivacion: true });
    expect(profesionales.save).toHaveBeenCalledWith(expect.objectContaining({ activo: false }));
  });

  it('valida y rechaza horarios de trabajo superpuestos antes de persistir', async () => {
    profesionales.findOne.mockResolvedValue({ id: 'professional-1', activo: true });

    await expect(
      service.previsualizarHorarios('professional-1', {
        horarios: [
          { diaSemana: 1, inicio: '09:00', fin: '13:00' },
          { diaSemana: 1, inicio: '12:30', fin: '17:00' },
        ],
      }),
    ).rejects.toThrow('Los horarios de un mismo día no pueden superponerse.');
    expect(dataSource.transaction).not.toHaveBeenCalled();
  });

  it('mantiene el martes cerrado en el horario habitual', async () => {
    profesionales.findOne.mockResolvedValue({ id: 'professional-1', activo: true });

    await expect(
      service.previsualizarHorarios('professional-1', {
        horarios: [{ diaSemana: 2, inicio: '09:00', fin: '13:00' }],
      }),
    ).rejects.toThrow('Los martes permanecen cerrados');
    expect(dataSource.transaction).not.toHaveBeenCalled();
  });

  it('calcula turnos del servicio después de restar un período no disponible', async () => {
    profesionales.findOne.mockResolvedValue({ id: 'professional-1', activo: true });
    horarios.find.mockResolvedValue([{ inicio: '09:00:00', fin: '12:00:00' }]);
    bloqueos.find.mockResolvedValue([
      {
        inicio: new Date('2026-10-19T10:00:00-05:00'),
        fin: new Date('2026-10-19T10:30:00-05:00'),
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
