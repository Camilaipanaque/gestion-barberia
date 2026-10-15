import { ConfigModule } from '@nestjs/config';
import { Test, TestingModule } from '@nestjs/testing';
import { MySqlContainer, StartedMySqlContainer } from '@testcontainers/mysql';
import { TypeOrmModule } from '@nestjs/typeorm';
import { config } from 'dotenv';
import { DataSource } from 'typeorm';
import { AgendaModule } from '../../src/modules/agenda/agenda.module';
import { ProfesionalesService } from '../../src/modules/agenda/application/profesionales.service';
import { ServiciosService } from '../../src/modules/agenda/application/servicios.service';
import { CategoriaServicio } from '../../src/modules/agenda/domain/categoria-servicio';
import { BloqueoProfesionalEntity } from '../../src/modules/agenda/infrastructure/persistence/bloqueo-profesional.entity';
import { HorarioProfesionalEntity } from '../../src/modules/agenda/infrastructure/persistence/horario-profesional.entity';
import { ProfesionalEntity } from '../../src/modules/agenda/infrastructure/persistence/profesional.entity';
import { ServicioEntity } from '../../src/modules/agenda/infrastructure/persistence/servicio.entity';
import { IdentidadService } from '../../src/modules/identidad/application/identidad.service';
import { UserRole } from '../../src/modules/identidad/domain/user-role';
import { SessionEntity } from '../../src/modules/identidad/infrastructure/persistence/session.entity';
import { UserEntity } from '../../src/modules/identidad/infrastructure/persistence/user.entity';
import { IdentidadModule } from '../../src/modules/identidad/identidad.module';

config({ path: '.env.test.local' });

describe('Profesionales + MySQL (integration)', () => {
  let container: StartedMySqlContainer | undefined;
  let moduleRef: TestingModule;
  let identidad: IdentidadService;
  let profesionales: ProfesionalesService;
  let servicios: ServiciosService;
  let userId: string;
  let profesionalId: string;
  let servicioId: string;
  const fecha = '2030-04-01'; // Lunes

  beforeAll(async () => {
    const externalHost = process.env.IDENTIDAD_TEST_DB_HOST;
    const database = process.env.IDENTIDAD_TEST_DB_NAME ?? 'profesionales_test';
    if (externalHost && !database.toLowerCase().endsWith('_test')) {
      throw new Error('IDENTIDAD_TEST_DB_NAME debe ser una base exclusiva cuyo nombre termine en _test.');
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

    moduleRef = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({
          isGlobal: true,
          ignoreEnvFile: true,
          load: [() => ({ NODE_ENV: 'test', JWT_SECRET: 'agenda-integration-secret-at-least-32-characters', JWT_EXPIRES_IN: '1h', SEED_DEMO_USERS: 'false', SEED_DEMO_SERVICES: 'false' })],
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
    await moduleRef.init();
    identidad = moduleRef.get(IdentidadService);
    profesionales = moduleRef.get(ProfesionalesService);
    servicios = moduleRef.get(ServiciosService);
  }, 120_000);

  afterAll(async () => {
    if (process.env.IDENTIDAD_TEST_DB_HOST && moduleRef) await moduleRef.get(DataSource).dropDatabase();
    await moduleRef?.close();
    await container?.stop();
  });

  it('persists a professional, service assignments, weekly hours and computes free service slots', async () => {
    const runId = Date.now();
    const user = await identidad.createUser({
      fullName: 'Diego Profesional Integración',
      email: `profesional.${runId}@barbers.test`,
      password: 'IntegrationPassword2026!',
      role: UserRole.BARBER,
    });
    userId = user.id;
    const service = await servicios.crear({
      nombre: `Corte Integration ${runId}`,
      descripcion: 'Servicio de prueba',
      precio: 30,
      duracionMinutos: 30,
      categoria: CategoriaServicio.CORTE,
    });
    servicioId = service.id;

    const profesional = await profesionales.crear({ usuarioId: userId, especialidad: 'Degradados' });
    profesionalId = profesional.id;
    expect(profesional).toMatchObject({ activo: true, especialidad: 'Degradados' });
    await expect(profesionales.crear({ usuarioId: userId })).rejects.toThrow(
      'Este usuario ya tiene un perfil profesional.',
    );

    const asignado = await profesionales.asignarServicios(profesionalId, { servicioIds: [servicioId] });
    expect(asignado.servicios.map((item) => item.id)).toContain(servicioId);

    await profesionales.configurarHorarios(profesionalId, {
      horarios: [{ diaSemana: 1, inicio: '09:00', fin: '12:00' }],
    });
    await expect(profesionales.configurarHorarios(profesionalId, {
      horarios: [
        { diaSemana: 1, inicio: '09:00', fin: '11:00' },
        { diaSemana: 1, inicio: '10:30', fin: '12:00' },
      ],
    })).rejects.toThrow('Los horarios de un mismo día no pueden superponerse.');

    await profesionales.registrarNoDisponibilidad(profesionalId, {
      inicio: `${fecha}T10:00:00-05:00`,
      fin: `${fecha}T10:30:00-05:00`,
      motivo: 'Pausa de prueba',
    });
    const availability = await profesionales.consultarDisponibilidad(profesionalId, {
      fecha,
      servicioId,
    });
    expect(availability).toMatchObject({
      duracionMinutos: 30,
      slots: [
        { inicio: '09:00', fin: '09:30' },
        { inicio: '09:30', fin: '10:00' },
        { inicio: '10:30', fin: '11:00' },
        { inicio: '11:00', fin: '11:30' },
        { inicio: '11:30', fin: '12:00' },
      ],
    });

    const persisted = await moduleRef.get(DataSource).getRepository(ProfesionalEntity).findOne({
      where: { id: profesionalId },
      relations: { servicios: true },
    });
    expect(persisted?.servicios.map((item) => item.id)).toContain(servicioId);
  });
});
