import { ValidationPipe } from '@nestjs/common';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { DataSource, In } from 'typeorm';
import { AppModule } from '../../src/app.module';
import { ClienteEntity } from '../../src/modules/clientes/infrastructure/persistence/cliente.entity';
import { UserEntity } from '../../src/modules/identidad/infrastructure/persistence/user.entity';

describe('[Core][Slow][Identity] Identidad REST (system / API E2E)', () => {
  let app: INestApplication;
  let adminToken: string;
  let barberToken: string;
  const createdClientIds: string[] = [];
  const runId = Date.now().toString();
  let originalBarberPhone: string | null | undefined;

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
    originalBarberPhone = (
      await app.get(DataSource).getRepository(UserEntity).findOneByOrFail({
        email: 'barbero.demo@barbers.local',
      })
    ).phone;
  });

  afterAll(async () => {
    if (app) {
      if (originalBarberPhone !== undefined) {
        await app
          .get(DataSource)
          .getRepository(UserEntity)
          .update({ email: 'barbero.demo@barbers.local' }, { phone: originalBarberPhone });
      }
      if (createdClientIds.length > 0) {
        await app
          .get(DataSource)
          .getRepository(ClienteEntity)
          .delete({ id: In(createdClientIds) });
      }
    }
    await app?.close();
  });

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

  it('registra, busca, actualiza y consulta el historial de un cliente por la API', async () => {
    await request(app.getHttpServer()).get('/api/clientes').expect(401);

    const created = await request(app.getHttpServer())
      .post('/api/clientes')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        nombres: 'Cliente E2E',
        apellidos: `Prueba ${runId}`,
        email: `cliente.e2e.${runId}@example.test`,
        telefono: '+51980000001',
      })
      .expect(201);
    createdClientIds.push(created.body.id);
    expect(created.body).toMatchObject({
      nombres: 'Cliente E2E',
      apellidos: `Prueba ${runId}`,
      email: `cliente.e2e.${runId}@example.test`,
      activo: true,
    });

    const page = await request(app.getHttpServer())
      .get('/api/clientes')
      .query({ q: runId, pagina: 1, limite: 10 })
      .set('Authorization', `Bearer ${barberToken}`)
      .expect(200);
    expect(page.body).toMatchObject({ total: 1, pagina: 1, limite: 10 });
    expect(page.body.items[0].id).toBe(created.body.id);

    const updated = await request(app.getHttpServer())
      .patch(`/api/clientes/${created.body.id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ telefono: null, notas: 'Actualizado desde E2E' })
      .expect(200);
    expect(updated.body).toMatchObject({ telefono: null, notas: 'Actualizado desde E2E' });

    const citas = await request(app.getHttpServer())
      .get(`/api/clientes/${created.body.id}/citas`)
      .set('Authorization', `Bearer ${barberToken}`)
      .expect(200);
    expect(citas.body).toEqual([]);

    await request(app.getHttpServer())
      .get(`/api/clientes/${created.body.id}/compras`)
      .set('Authorization', `Bearer ${barberToken}`)
      .expect(403);

    const compras = await request(app.getHttpServer())
      .get(`/api/clientes/${created.body.id}/compras`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(compras.body).toEqual([]);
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
