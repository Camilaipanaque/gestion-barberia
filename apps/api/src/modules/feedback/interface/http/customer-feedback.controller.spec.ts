import { INestApplication, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { UserRole } from '../../../identidad/domain/user-role';
import { AuthGuard } from '../../../identidad/interface/http/auth.guard';
import { RolesGuard } from '../../../identidad/interface/http/roles.guard';
import { CustomerFeedbackService } from '../../application/customer-feedback.service';
import { CustomerFeedbackController } from './customer-feedback.controller';

describe('[Core][Fast] CustomerFeedbackController permissions', () => {
  let app: INestApplication;
  const service = {
    crear: jest.fn().mockResolvedValue({ id: 'one', estado: 'pending_approval' }),
    listarMios: jest.fn().mockResolvedValue([]),
    listarPublicadas: jest.fn().mockResolvedValue([]),
    listarAdmin: jest.fn().mockResolvedValue([]),
    resumenAdmin: jest.fn().mockResolvedValue({ pendientes: 0 }),
    moderar: jest.fn(),
    actualizarEstado: jest.fn(),
    responder: jest.fn(),
  };

  beforeAll(async () => {
    const authGuard = {
      canActivate: (context: any) => {
        const requestValue = context.switchToHttp().getRequest();
        const auth = requestValue.headers.authorization;
        if (!auth?.startsWith('Bearer ')) throw new UnauthorizedException();
        const role = auth.slice(7) as UserRole;
        if (![UserRole.ADMIN, UserRole.CLIENT].includes(role)) throw new UnauthorizedException();
        requestValue.identity = {
          user: { id: `${role}-id`, role, clientId: role === UserRole.CLIENT ? 'client-1' : null },
          sessionId: 'isolated',
        };
        return true;
      },
    };
    const builder = Test.createTestingModule({
      controllers: [CustomerFeedbackController],
      providers: [{ provide: CustomerFeedbackService, useValue: service }, RolesGuard, Reflector],
    })
      .overrideGuard(AuthGuard)
      .useValue(authGuard);
    const moduleRef = await builder.compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api');
    await app.init();
  });

  afterAll(async () => {
    await app?.close();
  });

  it('blocks anonymous sends, accepts an authenticated client, and restricts admin routes', async () => {
    await request(app.getHttpServer())
      .post('/api/feedback')
      .send({ tipo: 'opinion', calificacion: 5, mensaje: 'Buena atención de prueba.' })
      .expect(401);
    await request(app.getHttpServer())
      .post('/api/feedback')
      .set('Authorization', 'Bearer cliente')
      .send({ tipo: 'opinion', calificacion: 5, mensaje: 'Buena atención de prueba.' })
      .expect(201);
    expect(service.crear).toHaveBeenCalledWith(
      'cliente-id',
      'client-1',
      expect.objectContaining({ tipo: 'opinion' }),
    );
    await request(app.getHttpServer())
      .get('/api/feedback/admin')
      .set('Authorization', 'Bearer cliente')
      .expect(403);
    await request(app.getHttpServer())
      .get('/api/feedback/admin')
      .set('Authorization', 'Bearer admin')
      .expect(200);
  });

  it('publishes opinions without requiring a session', async () => {
    await request(app.getHttpServer()).get('/api/feedback/publicadas').expect(200);
    expect(service.listarPublicadas).toHaveBeenCalled();
  });
});
