import { ValidationPipe } from '@nestjs/common';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../../src/app.module';

describe('Identidad REST (system / API E2E)', () => {
  let app: INestApplication;
  let adminToken: string;
  let barberToken: string;

  beforeAll(async () => {
    const testingModule = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = testingModule.createNestApplication();
    app.setGlobalPrefix(process.env.API_PREFIX ?? 'api');
    app.useGlobalPipes(
      new ValidationPipe({ whitelist: true, transform: true, forbidNonWhitelisted: true }),
    );
    await app.init();

    adminToken = (
      await request(app.getHttpServer())
        .post('/api/identidad/sesiones')
        .send({
          email: 'admin.demo@barbers.local',
          password: 'DemoAdmin2026!',
        })
        .expect(200)
    ).body.accessToken;
    barberToken = (
      await request(app.getHttpServer())
        .post('/api/identidad/sesiones')
        .send({
          email: 'barbero.demo@barbers.local',
          password: 'DemoBarbero2026!',
        })
        .expect(200)
    ).body.accessToken;
  });

  afterAll(async () => app?.close());

  it('inicia sesión y devuelve solo datos públicos de la cuenta', async () => {
    const response = await request(app.getHttpServer())
      .post('/api/identidad/sesiones')
      .send({
        email: 'admin.demo@barbers.local',
        password: 'DemoAdmin2026!',
      })
      .expect(200);

    expect(response.body).toMatchObject({
      tokenType: 'Bearer',
      user: { role: 'admin', active: true },
    });
    expect(response.body.accessToken).toEqual(expect.any(String));
    expect(response.body.user).not.toHaveProperty('passwordHash');
  });

  it('no revela si una cuenta existe cuando la contraseña es incorrecta', async () => {
    await request(app.getHttpServer())
      .post('/api/identidad/sesiones')
      .send({
        email: 'admin.demo@barbers.local',
        password: 'incorrecta',
      })
      .expect(401, {
        message: 'Correo o contraseña incorrectos.',
        error: 'Unauthorized',
        statusCode: 401,
      });
  });

  it('deniega la creación de cuentas a un barbero', async () => {
    await request(app.getHttpServer())
      .post('/api/identidad/usuarios')
      .set('Authorization', `Bearer ${barberToken}`)
      .send({
        fullName: 'No autorizado',
        email: 'no-autorizado@barbers.test',
        password: 'SomeLongPassword2026!',
        role: 'recepcion',
      })
      .expect(403);
  });

  it('permite editar el perfil autenticado y revoca la sesión al cerrar', async () => {
    const profile = await request(app.getHttpServer())
      .patch('/api/identidad/perfil')
      .set('Authorization', `Bearer ${barberToken}`)
      .send({ phone: '+51900000003' })
      .expect(200);
    expect(profile.body).toMatchObject({
      email: 'barbero.demo@barbers.local',
      phone: '+51900000003',
      role: 'barbero',
    });

    await request(app.getHttpServer())
      .post('/api/identidad/sesiones/cerrar')
      .set('Authorization', `Bearer ${barberToken}`)
      .expect(204);
    await request(app.getHttpServer())
      .get('/api/identidad/perfil')
      .set('Authorization', `Bearer ${barberToken}`)
      .expect(401);
  });

  it('requiere autenticación para consultar el perfil', async () => {
    await request(app.getHttpServer()).get('/api/identidad/perfil').expect(401);
  });
});
