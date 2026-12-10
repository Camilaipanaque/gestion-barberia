import { BadRequestException, ConflictException, ForbiddenException } from '@nestjs/common';
import { DataSource, Repository } from 'typeorm';
import { AuditoriaEntity } from '../../auditoria/auditoria.entity';
import { ClienteEntity } from '../../clientes/infrastructure/persistence/cliente.entity';
import { UserRole } from '../../identidad/domain/user-role';
import { UserEntity } from '../../identidad/infrastructure/persistence/user.entity';
import { CustomerFeedbackEntity } from '../infrastructure/persistence/customer-feedback.entity';
import { CustomerFeedbackService } from './customer-feedback.service';

describe('[Core][Fast] CustomerFeedbackService', () => {
  const feedback = {
    count: jest.fn(),
    create: jest.fn((value) => value),
    save: jest.fn(),
    find: jest.fn(),
    findOne: jest.fn(),
    createQueryBuilder: jest.fn(),
  };
  const clients = { findOne: jest.fn() };
  const users = { findOne: jest.fn() };
  const audit = { create: jest.fn((value) => value), save: jest.fn() };
  const dataSource = {};
  let service: CustomerFeedbackService;

  beforeEach(() => {
    jest.clearAllMocks();
    feedback.count.mockResolvedValue(0);
    feedback.save.mockImplementation(async (value) => ({
      id: 'feedback-1',
      creadoEn: new Date(),
      revisadoEn: null,
      respondidoEn: null,
      ...value,
    }));
    users.findOne.mockResolvedValue({
      id: 'client-user',
      role: UserRole.CLIENT,
      clientId: 'client-1',
      active: true,
    });
    clients.findOne.mockResolvedValue({ id: 'client-1', activo: true });
    service = new CustomerFeedbackService(
      feedback as unknown as Repository<CustomerFeedbackEntity>,
      clients as unknown as Repository<ClienteEntity>,
      users as unknown as Repository<UserEntity>,
      audit as unknown as Repository<AuditoriaEntity>,
      dataSource as unknown as DataSource,
    );
  });

  it('saves an opinion as pending approval, bound to the authenticated customer', async () => {
    const result = await service.crear('client-user', 'client-1', {
      tipo: 'opinion',
      calificacion: 5,
      mensaje: 'Una experiencia excelente.',
    });
    expect(users.findOne).toHaveBeenCalledWith({
      where: { id: 'client-user', clientId: 'client-1', role: UserRole.CLIENT, active: true },
    });
    expect(feedback.create).toHaveBeenCalledWith(
      expect.objectContaining({
        tipo: 'opinion',
        estado: 'pending_approval',
        cliente: { id: 'client-1', activo: true },
      }),
    );
    expect(result).toMatchObject({ id: 'feedback-1', estado: 'pending_approval', calificacion: 5 });
  });

  it('keeps suggestions private and requires an asunto without accepting a rating', async () => {
    await expect(
      service.crear('client-user', 'client-1', {
        tipo: 'suggestion',
        mensaje: 'Quisiera sugerir algo útil.',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      service.crear('client-user', 'client-1', {
        tipo: 'suggestion',
        asunto: 'Mejora',
        calificacion: 4,
        mensaje: 'Quisiera sugerir algo útil.',
      } as never),
    ).rejects.toBeInstanceOf(BadRequestException);
    const result = await service.crear('client-user', 'client-1', {
      tipo: 'suggestion',
      asunto: 'Mejora',
      mensaje: 'Quisiera sugerir algo útil.',
    });
    expect(result.estado).toBe('received');
    expect(feedback.create).toHaveBeenLastCalledWith(
      expect.objectContaining({ tipo: 'suggestion', estado: 'received', calificacion: null }),
    );
  });

  it('rejects messages when the authenticated account has no matching client profile', async () => {
    users.findOne.mockResolvedValueOnce(null);
    await expect(
      service.crear('other-user', 'another-client', {
        tipo: 'opinion',
        calificacion: 4,
        mensaje: 'Mensaje para la prueba.',
      }),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(feedback.save).not.toHaveBeenCalled();
  });

  it('limits repeated sends and exposes only approved opinions publicly', async () => {
    feedback.count.mockResolvedValue(5);
    await expect(
      service.crear('client-user', 'client-1', {
        tipo: 'opinion',
        calificacion: 4,
        mensaje: 'Mensaje para la prueba.',
      }),
    ).rejects.toBeInstanceOf(ConflictException);
    feedback.find.mockResolvedValue([
      {
        id: 'approved',
        tipo: 'opinion',
        estado: 'approved',
        calificacion: 4,
        mensaje: 'Público',
        creadoEn: new Date(),
        cliente: { nombres: 'Privado', apellidos: 'Cliente', email: 'private@test.invalid' },
      },
    ]);
    const published = await service.listarPublicadas();
    expect(feedback.find).toHaveBeenCalledWith({
      where: { tipo: 'opinion', estado: 'approved' },
      order: { creadoEn: 'DESC' },
      take: 50,
    });
    expect(published[0]).toEqual(
      expect.objectContaining({ nombrePublico: 'Cliente verificado', mensaje: 'Público' }),
    );
    expect(published[0]).not.toHaveProperty('cliente');
    expect(published[0]).not.toHaveProperty('email');
  });

  it('uses entity property paths when ordering and filtering the admin inbox', async () => {
    const query = {
      leftJoinAndSelect: jest.fn().mockReturnThis(),
      select: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      take: jest.fn().mockReturnThis(),
      getMany: jest.fn().mockResolvedValue([]),
    };
    feedback.createQueryBuilder.mockReturnValue(query);

    await service.listarAdmin(undefined, undefined, '2026-12-01', '2026-12-07');

    expect(query.orderBy).toHaveBeenCalledWith('f.creadoEn', 'DESC');
    expect(query.andWhere).toHaveBeenNthCalledWith(1, 'f.creadoEn >= :desde', {
      desde: '2026-12-01 00:00:00',
    });
    expect(query.andWhere).toHaveBeenNthCalledWith(
      2,
      'f.creadoEn < DATE_ADD(:hasta, INTERVAL 1 DAY)',
      { hasta: '2026-12-07 00:00:00' },
    );
  });

  it('summarizes satisfaction ratings without exposing individual messages', async () => {
    const statusQuery = {
      select: jest.fn().mockReturnThis(),
      addSelect: jest.fn().mockReturnThis(),
      groupBy: jest.fn().mockReturnThis(),
      addGroupBy: jest.fn().mockReturnThis(),
      getRawMany: jest.fn().mockResolvedValue([
        { tipo: 'opinion', estado: 'pending_approval', cantidad: '2' },
        { tipo: 'suggestion', estado: 'received', cantidad: '1' },
      ]),
    };
    const surveyQuery = {
      select: jest.fn().mockReturnThis(),
      addSelect: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      getRawOne: jest.fn().mockResolvedValue({
        respuestas: '4',
        promedio: '4.25',
        unaEstrella: '0',
        dosEstrellas: '1',
        tresEstrellas: '1',
        cuatroEstrellas: '0',
        cincoEstrellas: '2',
      }),
    };
    feedback.createQueryBuilder.mockReturnValueOnce(statusQuery).mockReturnValueOnce(surveyQuery);

    const result = await service.resumenAdmin();

    expect(result).toMatchObject({
      pendientes: 3,
      opinionesPendientes: 2,
      sugerenciasPendientes: 1,
      encuestaSatisfaccion: {
        respuestas: 4,
        promedio: 4.25,
        distribucion: { 1: 0, 2: 1, 3: 1, 4: 0, 5: 2 },
      },
    });
    expect(surveyQuery.where).toHaveBeenCalledWith('f.tipo = :tipo', { tipo: 'opinion' });
    expect(result).not.toHaveProperty('mensajes');
  });
});
