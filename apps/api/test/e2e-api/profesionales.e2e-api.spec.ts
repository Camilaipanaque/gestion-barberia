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
import { EstadoCita } from '../../src/modules/agenda/domain/estado-cita';
import { ClienteEntity } from '../../src/modules/clientes/infrastructure/persistence/cliente.entity';
import { ClientesModule } from '../../src/modules/clientes/clientes.module';
import { ServicioEntity } from '../../src/modules/agenda/infrastructure/persistence/servicio.entity';
import { BloqueoProfesionalEntity } from '../../src/modules/agenda/infrastructure/persistence/bloqueo-profesional.entity';
import { CitaEntity } from '../../src/modules/agenda/infrastructure/persistence/cita.entity';
import { ExcepcionHorarioProfesionalEntity } from '../../src/modules/agenda/infrastructure/persistence/excepcion-horario-profesional.entity';
import { HorarioProfesionalEntity } from '../../src/modules/agenda/infrastructure/persistence/horario-profesional.entity';
import { ProfesionalEntity } from '../../src/modules/agenda/infrastructure/persistence/profesional.entity';
import { IdentidadService } from '../../src/modules/identidad/application/identidad.service';
import { UserRole } from '../../src/modules/identidad/domain/user-role';
import { SessionEntity } from '../../src/modules/identidad/infrastructure/persistence/session.entity';
import { UserEntity } from '../../src/modules/identidad/infrastructure/persistence/user.entity';
import { IdentidadModule } from '../../src/modules/identidad/identidad.module';

config({ path: '.env.test.local' });

describe('[Component:Profesionales][Core][Slow] Agenda REST (system / API E2E)', () => {
  let app: INestApplication;
  let container: StartedMySqlContainer | undefined;
  let adminToken: string;
  let barberToken: string;
  let barberUserId: string;
  let serviceId: string;
  let professionalId: string;
  let clientId: string;
  let appointmentId: string;
  let database: string;
  const runId = Date.now();
  const fecha = '2030-04-01';

  beforeAll(async () => {
    const externalHost = process.env.IDENTIDAD_TEST_DB_HOST;
    database = process.env.IDENTIDAD_TEST_DB_NAME ?? 'profesionales_e2e_test';
    if (
      process.env.BOOKING_FLOW_TEST_DB === 'true' &&
      database !== 'barbers_camila_booking_flow_20261029_test'
    ) {
      throw new Error(
        'La prueba de flujo exige barbers_camila_booking_flow_20261029_test y se detiene antes de conectar.',
      );
    }
    if (externalHost && !database.toLowerCase().endsWith('_test')) {
      throw new Error('La base E2E externa debe ser exclusiva y terminar en _test.');
    }
    if (
      externalHost &&
      (!process.env.IDENTIDAD_TEST_DB_PORT ||
        !process.env.IDENTIDAD_TEST_DB_USER ||
        process.env.IDENTIDAD_TEST_DB_PASSWORD === undefined ||
        !process.env.IDENTIDAD_TEST_DB_NAME)
    ) {
      throw new Error(
        'El modo MySQL externo requiere host, port, user, password y una base _test.',
      );
    }
    if (!externalHost) {
      container = await new MySqlContainer('mysql:8.4')
        .withDatabase(database)
        .withUsername('test_user')
        .withUserPassword('TestPassword2026!')
        .start();
    }

    const previousSeedDemoUsers = process.env.SEED_DEMO_USERS;
    process.env.SEED_DEMO_USERS = 'false';
    try {
      const testingModule = await Test.createTestingModule({
        imports: [
          ConfigModule.forRoot({
            isGlobal: true,
            ignoreEnvFile: true,
            load: [
              () => ({
                NODE_ENV: 'test',
                JWT_SECRET: 'agenda-e2e-secret-at-least-32-characters-long',
                JWT_EXPIRES_IN: '1h',
                SEED_DEMO_USERS: 'false',
                SEED_DEMO_SERVICES: 'false',
              }),
            ],
          }),
          TypeOrmModule.forRoot({
            type: 'mysql',
            host: externalHost ?? container!.getHost(),
            port: externalHost ? Number(process.env.IDENTIDAD_TEST_DB_PORT) : container!.getPort(),
            username: externalHost ? process.env.IDENTIDAD_TEST_DB_USER! : container!.getUsername(),
            password: externalHost
              ? process.env.IDENTIDAD_TEST_DB_PASSWORD!
              : container!.getUserPassword(),
            database,
            entities: [
              UserEntity,
              SessionEntity,
              ClienteEntity,
              ServicioEntity,
              ProfesionalEntity,
              HorarioProfesionalEntity,
              ExcepcionHorarioProfesionalEntity,
              BloqueoProfesionalEntity,
              CitaEntity,
            ],
            synchronize: true,
            dropSchema: true,
          }),
          IdentidadModule,
          ClientesModule,
          AgendaModule,
        ],
      }).compile();
      app = testingModule.createNestApplication();
      app.setGlobalPrefix('api');
      app.useGlobalPipes(
        new ValidationPipe({ whitelist: true, transform: true, forbidNonWhitelisted: true }),
      );
      await app.init();
    } finally {
      if (previousSeedDemoUsers === undefined) delete process.env.SEED_DEMO_USERS;
      else process.env.SEED_DEMO_USERS = previousSeedDemoUsers;
    }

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
    adminToken = (await identidad.login(`admin.${runId}@barbers.test`, 'E2EPassword2026!Secure'))
      .accessToken;
    barberToken = (await identidad.login(`barbero.${runId}@barbers.test`, 'E2EPassword2026!Secure'))
      .accessToken;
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
        publico: 'caballeros',
      })
      .expect(201);
    expect(service.body).toMatchObject({ nombre: `Corte E2E ${runId}`, activo: true });
    serviceId = service.body.id;

    const barber = await request(app.getHttpServer())
      .post('/api/profesionales')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        nombre: 'Profesional E2E',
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

    const preview = await request(app.getHttpServer())
      .post(`/api/profesionales/${professionalId}/horarios/previsualizar`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ horarios: [{ diaSemana: 1, inicio: '09:00', fin: '12:00' }] })
      .expect(201);

    await request(app.getHttpServer())
      .put(`/api/profesionales/${professionalId}/horarios`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        horarios: [{ diaSemana: 1, inicio: '09:00', fin: '12:00' }],
        tokenConfirmacion: preview.body.tokenConfirmacion,
      })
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

    const client = await request(app.getHttpServer())
      .post('/api/clientes')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ nombres: 'Cliente', apellidos: `Citas E2E ${runId}` })
      .expect(201);
    clientId = client.body.id;

    const appointment = await request(app.getHttpServer())
      .post('/api/citas')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        clienteId: clientId,
        profesionalId: professionalId,
        servicioId: serviceId,
        fechaHora: `${fecha}T09:00:00-05:00`,
        notas: 'Cita inicial E2E',
      })
      .expect(201);
    appointmentId = appointment.body.id;
    expect(appointment.body).toMatchObject({
      estado: EstadoCita.PENDING,
      precio: '35.00',
      duracionMinutos: 30,
      nombreServicio: `Corte E2E ${runId}`,
      nombreProfesional: 'Profesional E2E',
    });

    const remaining = await request(app.getHttpServer())
      .get(`/api/profesionales/${professionalId}/disponibilidad`)
      .query({ fecha, servicioId: serviceId })
      .set('Authorization', `Bearer ${barberToken}`)
      .expect(200);
    expect(remaining.body.slots).not.toContainEqual({ inicio: '09:00', fin: '09:30' });
  });

  it('rechaza horarios superpuestos y asignaciones de servicios no válidos', async () => {
    await request(app.getHttpServer())
      .post(`/api/profesionales/${professionalId}/horarios/previsualizar`)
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

  it('rechaza solapamientos, reprograma, confirma y finaliza una cita', async () => {
    await request(app.getHttpServer())
      .post('/api/citas')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        clienteId: clientId,
        profesionalId: professionalId,
        servicioId: serviceId,
        fechaHora: `${fecha}T09:00:00-05:00`,
      })
      .expect(409);

    const moved = await request(app.getHttpServer())
      .patch(`/api/citas/${appointmentId}/reprogramar`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ fechaHora: `${fecha}T11:30:00-05:00` })
      .expect(200);
    expect(moved.body.estado).toBe(EstadoCita.PENDING);

    const confirmed = await request(app.getHttpServer())
      .patch(`/api/citas/${appointmentId}/confirmar`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(confirmed.body.estado).toBe(EstadoCita.CONFIRMED);

    const completed = await request(app.getHttpServer())
      .patch(`/api/citas/${appointmentId}/finalizar`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(completed.body.estado).toBe(EstadoCita.COMPLETED);

    const history = await request(app.getHttpServer())
      .get(`/api/clientes/${clientId}/citas`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(history.body[0]).toMatchObject({
      estado: EstadoCita.COMPLETED,
      servicio: `Corte E2E ${runId}`,
    });
  });

  it('cancela una cita, consulta agenda con filtros y libera el intervalo', async () => {
    const appointment = await request(app.getHttpServer())
      .post('/api/citas')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        clienteId: clientId,
        profesionalId: professionalId,
        servicioId: serviceId,
        fechaHora: `${fecha}T09:00:00-05:00`,
      })
      .expect(201);

    const cancelled = await request(app.getHttpServer())
      .patch(`/api/citas/${appointment.body.id}/cancelar`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ motivo: 'Cancelación E2E' })
      .expect(200);
    expect(cancelled.body).toMatchObject({
      estado: EstadoCita.CANCELLED,
      motivoCancelacion: 'Cancelación E2E',
    });

    const agenda = await request(app.getHttpServer())
      .get('/api/citas')
      .query({ fecha, clienteId: clientId, profesionalId: professionalId })
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(agenda.body.total).toBe(2);
    expect(agenda.body.items.map((item: { estado: EstadoCita }) => item.estado)).toEqual(
      expect.arrayContaining([EstadoCita.COMPLETED, EstadoCita.CANCELLED]),
    );

    const availabilityAfterCancel = await request(app.getHttpServer())
      .get(`/api/profesionales/${professionalId}/disponibilidad`)
      .query({ fecha, servicioId: serviceId })
      .set('Authorization', `Bearer ${barberToken}`)
      .expect(200);
    expect(availabilityAfterCancel.body.slots).toContainEqual({ inicio: '09:00', fin: '09:30' });
    expect(availabilityAfterCancel.body.slots).not.toContainEqual({
      inicio: '11:30',
      fin: '12:00',
    });
  });

  it('registra y autentica a un cliente, persiste su cita, la confirma administración y rechaza el solapamiento', async () => {
    const configuredDatabase = process.env.IDENTIDAD_TEST_DB_NAME;
    expect(configuredDatabase).toBe('barbers_camila_booking_flow_20261029_test');
    expect(configuredDatabase).not.toBe('barbers_camila');
    const selectedDatabase = await app.get(DataSource).query('SELECT DATABASE() AS name');
    expect(selectedDatabase[0].name).toBe(configuredDatabase);

    const clientEmail = `cliente.reserva.${runId}@example.test`;
    const clientPassword = 'ClienteE2E2026!Seguro';
    const registration = await request(app.getHttpServer())
      .post('/api/identidad/clientes/registro')
      .send({
        nombres: 'Cliente',
        apellidos: 'Reserva E2E',
        dni: String(runId).slice(-8),
        email: clientEmail,
        telefono: '+51987654321',
        password: clientPassword,
        confirmPassword: clientPassword,
      })
      .expect(201);

    const session = await request(app.getHttpServer())
      .post('/api/identidad/sesiones')
      .send({ email: clientEmail, password: clientPassword })
      .expect(200);
    const clientToken = session.body.accessToken as string;
    expect(session.body.user).toMatchObject({ role: UserRole.CLIENT, email: clientEmail });

    const profile = await request(app.getHttpServer())
      .get('/api/identidad/perfil')
      .set('Authorization', `Bearer ${clientToken}`)
      .expect(200);
    expect(profile.body.clientId).toBe(registration.body.clientId);

    const publicServices = await request(app.getHttpServer())
      .get('/api/publico/servicios')
      .expect(200);
    expect(publicServices.body.some((item: { id: string }) => item.id === serviceId)).toBe(true);
    const publicProfessionals = await request(app.getHttpServer())
      .get('/api/publico/profesionales')
      .expect(200);
    expect(
      publicProfessionals.body.some((item: { id: string }) => item.id === professionalId),
    ).toBe(true);

    const availability = await request(app.getHttpServer())
      .get(`/api/publico/profesionales/${professionalId}/disponibilidad`)
      .query({ fecha, servicioId: serviceId })
      .expect(200);
    expect(availability.body.slots).toContainEqual({ inicio: '09:00', fin: '09:30' });

    const booking = await request(app.getHttpServer())
      .post('/api/citas/mias')
      .set('Authorization', `Bearer ${clientToken}`)
      .send({
        profesionalId: professionalId,
        servicioId: serviceId,
        fechaHora: `${fecha}T09:00:00-05:00`,
      })
      .expect(201);
    expect(booking.body.estado).toBe(EstadoCita.PENDING);

    const stored = await app
      .get(DataSource)
      .getRepository(CitaEntity)
      .findOneByOrFail({ id: booking.body.id });
    expect(stored).toMatchObject({
      estado: EstadoCita.PENDING,
      nombreServicio: `Corte E2E ${runId}`,
    });

    const requests = await request(app.getHttpServer())
      .get('/api/citas')
      .query({ estado: EstadoCita.PENDING, soloFuturas: 'true', limite: 100 })
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(requests.body.items.some((item: { id: string }) => item.id === booking.body.id)).toBe(
      true,
    );
    await request(app.getHttpServer())
      .get('/api/citas')
      .set('Authorization', `Bearer ${clientToken}`)
      .expect(403);

    await request(app.getHttpServer())
      .patch(`/api/citas/${booking.body.id}/confirmar`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    const clientAppointments = await request(app.getHttpServer())
      .get('/api/citas/mias')
      .set('Authorization', `Bearer ${clientToken}`)
      .expect(200);
    expect(clientAppointments.body.items).toContainEqual(
      expect.objectContaining({
        id: booking.body.id,
        estado: EstadoCita.CONFIRMED,
      }),
    );

    await request(app.getHttpServer())
      .post('/api/citas/mias')
      .set('Authorization', `Bearer ${clientToken}`)
      .send({
        profesionalId: professionalId,
        servicioId: serviceId,
        fechaHora: `${fecha}T09:00:00-05:00`,
      })
      .expect(409);
  });
});
