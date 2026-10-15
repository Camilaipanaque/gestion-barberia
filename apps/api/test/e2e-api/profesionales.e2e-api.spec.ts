import { ValidationPipe } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { MySqlContainer, StartedMySqlContainer } from '@testcontainers/mysql';
import { TypeOrmModule } from '@nestjs/typeorm';
import { config } from 'dotenv';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { AgendaModule } from '../../src/modules/agenda/agenda.module';
import { ServicioEntity } from '../../src/modules/agenda/infrastructure/persistence/servicio.entity';
import { BloqueoProfesionalEntity } from '../../src/modules/agenda/infrastructure/persistence/bloqueo-profesional.entity';
import { HorarioProfesionalEntity } from '../../src/modules/agenda/infrastructure/persistence/horario-profesional.entity';
import { ProfesionalEntity } from '../../src/modules/agenda/infrastructure/persistence/profesional.entity';
import { IdentidadService } from '../../src/modules/identidad/application/identidad.service';
import { UserRole } from '../../src/modules/identidad/domain/user-role';
import { SessionEntity } from '../../src/modules/identidad/infrastructure/persistence/session.entity';
import { UserEntity } from '../../src/modules/identidad/infrastructure/persistence/user.entity';
import { IdentidadModule } from '../../src/modules/identidad/identidad.module';

config({ path: '.env.test.local' });

describe('Profesionales REST (system / API E2E)', () => {
  let app: INestApplication;
  let container: StartedMySqlContainer | undefined;
  let adminToken: string;
  let barberToken: string;
  let barberUserId: string;
  let serviceId: string;
  let professionalId: string;
  let database: string;
  const runId = Date.now();
  const fecha = '2030-04-01';

  beforeAll(async () => {
    const externalHost = process.env.IDENTIDAD_TEST_DB_HOST;
    database = process.env.IDENTIDAD_TEST_DB_NAME ?? 'profesionales_e2e_test';
    if (externalHost && !database.toLowerCase().endsWith('_test')) {
      throw new Error('La base E2E externa debe ser exclusiva y terminar en _test.');
    }
    if (externalHost && (!process.env.IDENTIDAD_TEST_DB_PORT || !process.env.IDENTIDAD_TEST_DB_USER ||
      process.env.IDENTIDAD_TEST_DB_PASSWORD === undefined || !process.env.IDENTIDAD_TEST_DB_NAME)) {
      throw new Error('El modo MySQL externo requiere host, port, user, password y una base _test.');
    }
    if (!externalHost) {
      container = await new MySqlContainer('mysql:8.4')
        .withDatabase(database)
        .withUsername('test_user')
        .withUserPassword('TestPassword2026!')
        .start();
    }

    const testingModule = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({
          isGlobal: true,
          ignoreEnvFile: true,
          load: [() => ({ NODE_ENV: 'test', JWT_SECRET: 'agenda-e2e-secret-at-least-32-characters-long', JWT_EXPIRES_IN: '1h', SEED_DEMO_USERS: 'false', SEED_DEMO_SERVICES: 'false' })],
        }),
        TypeOrmModule.forRoot({
          type: 'mysql',
          host: externalHost ?? container!.getHost(),
          port: externalHost ? Number(process.env.IDENTIDAD_TEST_DB_PORT) : container!.getPort(),
          username: externalHost ? process.env.IDENTIDAD_TEST_DB_USER! : container!.getUsername(),
          password: externalHost ? process.env.IDENTIDAD_TEST_DB_PASSWORD! : container!.getUserPassword(),
          database,
          entities: [UserEntity, SessionEntity, ServicioEntity, ProfesionalEntity, HorarioProfesionalEntity, BloqueoProfesionalEntity],
          synchronize: true,
          dropSchema: true,
        }),
        IdentidadModule,
        AgendaModule,
      ],
    }).compile();
    app = testingModule.createNestApplication();
    app.setGlobalPrefix('api');
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true, forbidNonWhitelisted: true }));
    await app.init();

    const identidad = app.get(IdentidadService);
    await identidad.createUser({
      fullName: 'Administradora E2E',
      email: `admin.${runId}@barbers.test`,
      password: 'E2EPassword2026!Secure',
      role: UserRole.ADMIN,
    });
    const barber = await identidad.createUser({
      fullName: 'Profesional E2E',
      email: `barbero.${runId}@barbers.test`,
      password: 'E2EPassword2026!Secure',
      role: UserRole.BARBER,
    });
    barberUserId = barber.id;
    adminToken = (await identidad.login(`admin.${runId}@barbers.test`, 'E2EPassword2026!Secure')).accessToken;
    barberToken = (await identidad.login(`barbero.${runId}@barbers.test`, 'E2EPassword2026!Secure')).accessToken;
  }, 120_000);

  afterAll(async () => {
    if (app && process.env.IDENTIDAD_TEST_DB_HOST) await app.get(DataSource).dropDatabase();
    await app?.close();
    await container?.stop();
  });

  it('protege la consulta y permite registrar un servicio y el perfil profesional', async () => {
    await request(app.getHttpServer()).get('/api/profesionales').expect(401);

    const service = await request(app.getHttpServer())
      .post('/api/servicios')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        nombre: `Corte E2E ${runId}`,
        descripcion: 'Servicio de prueba end-to-end',
        precio: 35,
        duracionMinutos: 30,
        categoria: 'corte',
      })
      .expect(201);
    expect(service.body).toMatchObject({ nombre: `Corte E2E ${runId}`, activo: true });
    serviceId = service.body.id;

    const barber = await request(app.getHttpServer())
      .post('/api/profesionales')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        usuarioId: barberUserId,
        especialidad: 'Degradados',
      })
      .expect(201);
    expect(barber.body).toMatchObject({ especialidad: 'Degradados', activo: true });
    professionalId = barber.body.id;

    await request(app.getHttpServer())
      .post('/api/profesionales')
      .set('Authorization', `Bearer ${barberToken}`)
      .send({ usuarioId: barberUserId })
      .expect(403);
  });

  it('asigna servicios, configura horarios y devuelve turnos descontando bloqueos', async () => {
    await request(app.getHttpServer())
      .put(`/api/profesionales/${professionalId}/servicios`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ servicioIds: [serviceId] })
      .expect(200);

    await request(app.getHttpServer())
      .put(`/api/profesionales/${professionalId}/horarios`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ horarios: [{ diaSemana: 1, inicio: '09:00', fin: '12:00' }] })
      .expect(200);

    await request(app.getHttpServer())
      .post(`/api/profesionales/${professionalId}/no-disponibilidades`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        inicio: `${fecha}T10:00:00-05:00`,
        fin: `${fecha}T10:30:00-05:00`,
        motivo: 'Pausa E2E',
      })
      .expect(201);

    const availability = await request(app.getHttpServer())
      .get(`/api/profesionales/${professionalId}/disponibilidad`)
      .query({ fecha, servicioId: serviceId })
      .set('Authorization', `Bearer ${barberToken}`)
      .expect(200);
    expect(availability.body).toMatchObject({
      profesionalId: professionalId,
      servicioId: serviceId,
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

  it('rechaza horarios superpuestos y asignaciones de servicios no válidos', async () => {
    await request(app.getHttpServer())
      .put(`/api/profesionales/${professionalId}/horarios`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        horarios: [
          { diaSemana: 1, inicio: '09:00', fin: '11:00' },
          { diaSemana: 1, inicio: '10:30', fin: '12:00' },
        ],
      })
      .expect(400);

    await request(app.getHttpServer())
      .put(`/api/profesionales/${professionalId}/servicios`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ servicioIds: ['00000000-0000-4000-8000-000000000001'] })
      .expect(400);
  });

});
