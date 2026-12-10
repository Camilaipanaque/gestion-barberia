import { ConfigModule } from '@nestjs/config';
import { Test, TestingModule } from '@nestjs/testing';
import { MySqlContainer, StartedMySqlContainer } from '@testcontainers/mysql';
import { TypeOrmModule } from '@nestjs/typeorm';
import { config } from 'dotenv';
import { DataSource } from 'typeorm';
import { AgendaModule } from '../../src/modules/agenda/agenda.module';
import { CitasService } from '../../src/modules/agenda/application/citas.service';
import { ProfesionalesService } from '../../src/modules/agenda/application/profesionales.service';
import { ServiciosService } from '../../src/modules/agenda/application/servicios.service';
import { CategoriaServicio } from '../../src/modules/agenda/domain/categoria-servicio';
import { EstadoCita } from '../../src/modules/agenda/domain/estado-cita';
import { BloqueoProfesionalEntity } from '../../src/modules/agenda/infrastructure/persistence/bloqueo-profesional.entity';
import { CitaEntity } from '../../src/modules/agenda/infrastructure/persistence/cita.entity';
import { ExcepcionHorarioProfesionalEntity } from '../../src/modules/agenda/infrastructure/persistence/excepcion-horario-profesional.entity';
import { ClienteEntity } from '../../src/modules/clientes/infrastructure/persistence/cliente.entity';
import { ClientesModule } from '../../src/modules/clientes/clientes.module';
import { ClientesService } from '../../src/modules/clientes/application/clientes.service';
import { HorarioProfesionalEntity } from '../../src/modules/agenda/infrastructure/persistence/horario-profesional.entity';
import { ProfesionalEntity } from '../../src/modules/agenda/infrastructure/persistence/profesional.entity';
import { ServicioEntity } from '../../src/modules/agenda/infrastructure/persistence/servicio.entity';
import { IdentidadService } from '../../src/modules/identidad/application/identidad.service';
import { UserRole } from '../../src/modules/identidad/domain/user-role';
import { SessionEntity } from '../../src/modules/identidad/infrastructure/persistence/session.entity';
import { UserEntity } from '../../src/modules/identidad/infrastructure/persistence/user.entity';
import { IdentidadModule } from '../../src/modules/identidad/identidad.module';

config({ path: '.env.test.local' });

describe('[Component:Profesionales][Core][Slow] Profesionales + MySQL (integration)', () => {
  let container: StartedMySqlContainer | undefined;
  let moduleRef: TestingModule;
  let identidad: IdentidadService;
  let profesionales: ProfesionalesService;
  let servicios: ServiciosService;
  let citas: CitasService;
  let clientes: ClientesService;
  let profesionalId: string;
  let servicioId: string;
  const fecha = '2030-04-01'; // Lunes

  beforeAll(async () => {
    const externalHost = process.env.IDENTIDAD_TEST_DB_HOST;
    const database = process.env.IDENTIDAD_TEST_DB_NAME ?? 'profesionales_test';
    if (externalHost && !database.toLowerCase().endsWith('_test')) {
      throw new Error(
        'IDENTIDAD_TEST_DB_NAME debe ser una base exclusiva cuyo nombre termine en _test.',
      );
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

    moduleRef = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({
          isGlobal: true,
          ignoreEnvFile: true,
          load: [
            () => ({
              NODE_ENV: 'test',
              JWT_SECRET: 'agenda-integration-secret-at-least-32-characters',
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
    await moduleRef.init();
    identidad = moduleRef.get(IdentidadService);
    profesionales = moduleRef.get(ProfesionalesService);
    servicios = moduleRef.get(ServiciosService);
    citas = moduleRef.get(CitasService);
    clientes = moduleRef.get(ClientesService);
  }, 120_000);

  afterAll(async () => {
    if (process.env.IDENTIDAD_TEST_DB_HOST && moduleRef)
      await moduleRef.get(DataSource).dropDatabase();
    await moduleRef?.close();
    await container?.stop();
  });

  it('persists a professional, service assignments, weekly hours and computes free service slots', async () => {
    const runId = Date.now();
    const service = await servicios.crear({
      nombre: `Corte Integration ${runId}`,
      descripcion: 'Servicio de prueba',
      precio: 30,
      duracionMinutos: 30,
      categoria: CategoriaServicio.CORTE,
    });
    servicioId = service.id;

    const profesional = await profesionales.crear({
      nombre: `Profesional Integración ${runId}`,
      especialidad: 'Degradados',
    });
    profesionalId = profesional.id;
    expect(profesional).toMatchObject({ activo: true, especialidad: 'Degradados' });
    await expect(
      profesionales.crear({ nombre: `Profesional Integración ${runId}` }),
    ).rejects.toThrow('Ya existe un profesional con ese nombre.');

    const asignado = await profesionales.asignarServicios(profesionalId, {
      servicioIds: [servicioId],
    });
    expect(asignado.servicios.map((item) => item.id)).toContain(servicioId);

    const preview = await profesionales.previsualizarHorarios(profesionalId, {
      horarios: [{ diaSemana: 1, inicio: '09:00', fin: '12:00' }],
    });
    await profesionales.configurarHorarios(profesionalId, {
      horarios: [{ diaSemana: 1, inicio: '09:00', fin: '12:00' }],
      tokenConfirmacion: preview.tokenConfirmacion,
    });
    await expect(
      profesionales.previsualizarHorarios(profesionalId, {
        horarios: [
          { diaSemana: 1, inicio: '09:00', fin: '11:00' },
          { diaSemana: 1, inicio: '10:30', fin: '12:00' },
        ],
      }),
    ).rejects.toThrow('Los horarios de un mismo día no pueden superponerse.');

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

    const persisted = await moduleRef
      .get(DataSource)
      .getRepository(ProfesionalEntity)
      .findOne({
        where: { id: profesionalId },
        relations: { servicios: true },
      });
    expect(persisted?.servicios.map((item) => item.id)).toContain(servicioId);

    const cliente = await clientes.crear({ nombres: 'Ana', apellidos: `Cita ${runId}` });
    const cita = await citas.crear({
      clienteId: cliente.id,
      profesionalId,
      servicioId,
      fechaHora: `${fecha}T09:00:00-05:00`,
      notas: 'Primera cita de integración',
    });
    expect(cita).toMatchObject({
      estado: EstadoCita.PENDING,
      precio: '30.00',
      duracionMinutos: 30,
      nombreServicio: `Corte Integration ${runId}`,
    });

    await expect(
      citas.crear({
        clienteId: cliente.id,
        profesionalId,
        servicioId,
        fechaHora: `${fecha}T09:00:00-05:00`,
      }),
    ).rejects.toThrow('Ya existe una cita que se superpone con ese horario.');

    await citas.reprogramar(cita.id, { fechaHora: `${fecha}T11:30:00-05:00` });
    await citas.confirmar(cita.id);
    const identity = {
      user: { id: 'integration-admin', role: UserRole.ADMIN },
      sessionId: 'integration',
    } as never;
    const finalizada = await citas.finalizar(cita.id, identity);
    expect(finalizada.estado).toBe(EstadoCita.COMPLETED);

    const segunda = await citas.crear({
      clienteId: cliente.id,
      profesionalId,
      servicioId,
      fechaHora: `${fecha}T09:00:00-05:00`,
    });
    const cancelada = await citas.cancelar(segunda.id, { motivo: 'Cancelación de integración' });
    expect(cancelada.estado).toBe(EstadoCita.CANCELLED);
    expect(cancelada.motivoCancelacion).toBe('Cancelación de integración');

    const historial = await clientes.historialCitas(cliente.id);
    expect(historial).toHaveLength(2);
    expect(historial.map((item: { estado: string }) => item.estado)).toEqual(
      expect.arrayContaining([EstadoCita.COMPLETED, EstadoCita.CANCELLED]),
    );
  });
});
