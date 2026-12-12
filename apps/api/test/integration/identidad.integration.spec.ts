import { randomBytes } from 'node:crypto';
import { ConfigModule } from '@nestjs/config';
import { Test, TestingModule } from '@nestjs/testing';
import { MySqlContainer, StartedMySqlContainer } from '@testcontainers/mysql';
import { TypeOrmModule } from '@nestjs/typeorm';
import { config } from 'dotenv';
import { DataSource } from 'typeorm';
import {
  IdentidadService,
  type PublicUser,
} from '../../src/modules/identidad/application/identidad.service';
import { UserRole } from '../../src/modules/identidad/domain/user-role';
import { SessionEntity } from '../../src/modules/identidad/infrastructure/persistence/session.entity';
import { UserEntity } from '../../src/modules/identidad/infrastructure/persistence/user.entity';
import { IdentidadModule } from '../../src/modules/identidad/identidad.module';
import { ClienteEntity } from '../../src/modules/clientes/infrastructure/persistence/cliente.entity';
import { ClientesModule } from '../../src/modules/clientes/clientes.module';
import { ClientesService } from '../../src/modules/clientes/application/clientes.service';
import { TipoDocumento } from '../../src/modules/clientes/domain/tipo-documento';

config({ path: '.env.test.local' });

describe('[Core][Slow][Identity] Identidad y Clientes + MySQL (integration)', () => {
  let container: StartedMySqlContainer | undefined;
  let moduleRef: TestingModule;
  let identidad: IdentidadService;
  let clientes: ClientesService;

  beforeAll(async () => {
    const externalHost = process.env.IDENTIDAD_TEST_DB_HOST;
    const database = process.env.IDENTIDAD_TEST_DB_NAME ?? 'identidad_test';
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
        'El modo MySQL externo requiere host, port, user, password y un nombre de base _test.',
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
              JWT_SECRET: 'integration-secret-with-at-least-32-characters',
              JWT_EXPIRES_IN: '1h',
              SEED_DEMO_USERS: 'false',
              SEED_DEMO_CLIENTS: 'false',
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
          entities: [UserEntity, SessionEntity, ClienteEntity],
          synchronize: true,
          dropSchema: true,
        }),
        IdentidadModule,
        ClientesModule,
      ],
    }).compile();
    await moduleRef.init();
    identidad = moduleRef.get(IdentidadService);
    clientes = moduleRef.get(ClientesService);
  }, 120_000);

  afterAll(async () => {
    if (process.env.IDENTIDAD_TEST_DB_HOST && moduleRef) {
      await moduleRef.get(DataSource).dropDatabase();
    }
    await moduleRef?.close();
    await container?.stop();
  });

  it('persists an admin-created account, logs in, revokes session and rejects reused token', async () => {
    const user = await identidad.createUser({
      fullName: 'Usuario Integración',
      email: 'usuario.integracion@barbers.test',
      password: 'IntegrationPassword2026!',
      role: UserRole.RECEPTION,
    });
    expect(user).toMatchObject({
      email: 'usuario.integracion@barbers.test',
      role: UserRole.RECEPTION,
      active: true,
    });
    expect(user).not.toHaveProperty('passwordHash');

    const login = await identidad.login(user.email, 'IntegrationPassword2026!');
    const authenticated = await identidad.authenticate(login.accessToken);
    expect(authenticated).toMatchObject({
      user: { id: user.id },
      sessionId: expect.any(String),
    });
    const session = await moduleRef
      .get(DataSource)
      .getRepository(SessionEntity)
      .findOneBy({ id: authenticated.sessionId });
    expect(session).toMatchObject({ userId: user.id, revokedAt: null });
    expect(session!.expiresAt.getTime()).toBeGreaterThan(Date.now());

    await identidad.logout((await identidad.authenticate(login.accessToken)).sessionId);
    await expect(identidad.authenticate(login.accessToken)).rejects.toThrow(
      'La sesión ya no está activa.',
    );
  });

  it('rejects duplicate emails and invalid credentials', async () => {
    const sessionsBefore = await moduleRef.get(DataSource).getRepository(SessionEntity).count();
    const input = {
      fullName: 'Cuenta Duplicada',
      email: 'duplicado@barbers.test',
      password: 'IntegrationPassword2026!',
      role: UserRole.BARBER,
    };
    await identidad.createUser(input);
    await expect(identidad.createUser(input)).rejects.toThrow(
      'Ya existe una cuenta con ese correo.',
    );
    await expect(identidad.login(input.email, 'incorrecta')).rejects.toThrow(
      'Correo o contraseña incorrectos.',
    );
    await expect(
      identidad.login('inexistente@barbers.test', 'IntegrationPassword2026!'),
    ).rejects.toThrow('Correo o contraseña incorrectos.');
    expect(await moduleRef.get(DataSource).getRepository(SessionEntity).count()).toBe(sessionsBefore);
  });

  it('rejects login for an inactive account and does not create a session', async () => {
    const sessionsBefore = await moduleRef.get(DataSource).getRepository(SessionEntity).count();
    const user = await identidad.createUser({
      fullName: 'Cuenta Inactiva',
      email: 'inactiva@barbers.test',
      password: 'IntegrationPassword2026!',
      role: UserRole.RECEPTION,
    });
    await moduleRef.get(DataSource).getRepository(UserEntity).update({ id: user.id }, { active: false });

    await expect(identidad.login(user.email, 'IntegrationPassword2026!')).rejects.toThrow(
      'Correo o contraseña incorrectos.',
    );
    expect(await moduleRef.get(DataSource).getRepository(SessionEntity).count()).toBe(sessionsBefore);
  });

  it('accepts composed accented names and rejects digits in client and admin names', async () => {
    const usersBefore = await moduleRef.get(DataSource).getRepository(UserEntity).count();
    const clientsBefore = await moduleRef.get(DataSource).getRepository(ClienteEntity).count();
    const client = await clientes.crear({
      nombres: '  Ana   María ',
      apellidos: 'Peña Ñahui',
    });
    expect(client).toMatchObject({ nombres: 'Ana María', apellidos: 'Peña Ñahui' });

    await expect(clientes.crear({ nombres: 'Ana2', apellidos: 'Peña Ñahui' })).rejects.toThrow(
      'Los nombres solo pueden contener letras y separadores.',
    );
    await expect(clientes.crear({ nombres: 'Ana María', apellidos: 'Peña2' })).rejects.toThrow(
      'Los apellidos solo pueden contener letras y separadores.',
    );
    await expect(
      identidad.registerClient({
        nombres: 'Ana2',
        apellidos: 'Peña Ñahui',
        email: 'nombre.invalido@barbers.test',
        telefono: '+51987650009',
        password: 'IntegrationPassword2026!',
        confirmPassword: 'IntegrationPassword2026!',
        dni: '70000009',
      }),
    ).rejects.toThrow('Los nombres solo pueden contener letras y separadores.');
    await expect(
      identidad.createUser({
        fullName: 'María2 Ñahui',
        email: 'admin.invalido@barbers.test',
        password: 'IntegrationPassword2026!',
        role: UserRole.RECEPTION,
      }),
    ).rejects.toThrow('El nombre completo solo puede contener letras y separadores.');
    expect(await moduleRef.get(DataSource).getRepository(UserEntity).count()).toBe(usersBefore);
    expect(await moduleRef.get(DataSource).getRepository(ClienteEntity).count()).toBe(clientsBefore + 1);
  });

  it('persists, searches, paginates and updates a client in MySQL', async () => {
    const created = await clientes.crear({
      nombres: ' Lucía ',
      apellidos: ' Ramos Integración ',
      tipoDocumento: TipoDocumento.DNI,
      numeroDocumento: '70000001',
      email: ' LUCIA.INTEGRACION@barbers.test ',
      telefono: '+51987650001',
    });

    expect(created).toMatchObject({
      nombres: 'Lucía',
      apellidos: 'Ramos Integración',
      tipoDocumento: TipoDocumento.DNI,
      numeroDocumento: '70000001',
      email: 'lucia.integracion@barbers.test',
    });

    const page = await clientes.listar({ q: 'Lucía', pagina: 1, limite: 5 });
    expect(page).toMatchObject({ total: 1, paginas: 1, pagina: 1, limite: 5 });
    expect(page.items.map((item) => item.id)).toContain(created.id);

    const updated = await clientes.actualizar(created.id, {
      telefono: null,
      notas: 'Cliente frecuente',
    });
    expect(updated).toMatchObject({ telefono: null, notas: 'Cliente frecuente' });
  });

  it('rejects duplicate client documents and requires both document fields', async () => {
    const input = {
      nombres: 'Cliente',
      apellidos: 'Duplicado',
      tipoDocumento: TipoDocumento.DNI,
      numeroDocumento: '70000002',
    };
    await clientes.crear(input);
    await expect(clientes.crear(input)).rejects.toThrow('Ya existe un cliente con ese documento.');
    await expect(
      clientes.crear({ nombres: 'Sin', apellidos: 'Documento', numeroDocumento: '70000003' }),
    ).rejects.toThrow('El tipo y número de documento deben enviarse juntos.');
  });

  it('reads appointment and purchase histories from their MySQL tables', async () => {
    const client = await clientes.crear({ nombres: 'Historial', apellidos: 'Pendiente' });
    const dataSource = moduleRef.get(DataSource);
    await dataSource.query(`CREATE TABLE appointments (
      id CHAR(36) NOT NULL PRIMARY KEY,
      client_id CHAR(36) NOT NULL,
      starts_at DATETIME NOT NULL,
      status VARCHAR(20) NOT NULL,
      service_name VARCHAR(100) NOT NULL,
      barber_name VARCHAR(100) NOT NULL,
      price DECIMAL(10,2) NOT NULL
    ) ENGINE=InnoDB`);
    await dataSource.query(`CREATE TABLE sales (
      id CHAR(36) NOT NULL PRIMARY KEY,
      client_id CHAR(36) NOT NULL,
      created_at DATETIME NOT NULL,
      total DECIMAL(10,2) NOT NULL,
      status VARCHAR(20) NOT NULL,
      payment_method VARCHAR(30) NOT NULL
    ) ENGINE=InnoDB`);
    await dataSource.query(
      `INSERT INTO appointments
       (id, client_id, starts_at, status, service_name, barber_name, price)
       VALUES
       (?, ?, '2026-05-01 10:00:00', 'completed', 'Corte clásico', 'Diego Demo', 35.00),
       (?, ?, '2026-05-02 11:00:00', 'confirmed', 'Barba', 'Diego Demo', 20.00)`,
      [
        '00000000-0000-4000-8000-000000000011',
        client.id,
        '00000000-0000-4000-8000-000000000012',
        client.id,
      ],
    );
    await dataSource.query(
      `INSERT INTO sales (id, client_id, created_at, total, status, payment_method)
       VALUES (?, ?, '2026-05-02 12:00:00', 55.00, 'paid', 'efectivo')`,
      ['00000000-0000-4000-8000-000000000021', client.id],
    );

    const appointments = await clientes.historialCitas(client.id);
    expect(appointments).toHaveLength(2);
    expect(appointments[0]).toMatchObject({
      id: '00000000-0000-4000-8000-000000000012',
      estado: 'confirmed',
      servicio: 'Barba',
      barbero: 'Diego Demo',
    });
    expect(String(appointments[0].precio)).toBe('20.00');

    const purchases = await clientes.historialCompras(client.id);
    expect(purchases).toHaveLength(1);
    expect(purchases[0]).toMatchObject({
      id: '00000000-0000-4000-8000-000000000021',
      estado: 'paid',
      metodoPago: 'efectivo',
    });
    expect(String(purchases[0].total)).toBe('55.00');
  });

  it('creates and authenticates the four academic roles in the disposable MySQL container', async () => {
    const password = () => `Academic-${randomBytes(18).toString('hex')}!`;
    const accounts: Array<{ user: PublicUser; password: string }> = [];
    for (const profile of [
      { fullName: 'Admin Académico', email: 'admin.academico@barbers.test', role: UserRole.ADMIN },
      {
        fullName: 'Supervisor Académico',
        email: 'supervisor.academico@barbers.test',
        role: UserRole.RECEPTION,
      },
      {
        fullName: 'Operador Académico',
        email: 'operador.academico@barbers.test',
        role: UserRole.BARBER,
      },
    ]) {
      const candidate = password();
      accounts.push({
        user: await identidad.createUser({ ...profile, password: candidate }),
        password: candidate,
      });
    }
    const clientPassword = password();
    accounts.push({
      user: await identidad.registerClient({
        nombres: 'Cliente Académico',
        apellidos: 'Aislado',
        email: 'cliente.academico@barbers.test',
        telefono: '+51900000004',
        password: clientPassword,
        confirmPassword: clientPassword,
        dni: '70000004',
      }),
      password: clientPassword,
    });

    expect(accounts.map(({ user }) => user.role)).toEqual([
      UserRole.ADMIN,
      UserRole.RECEPTION,
      UserRole.BARBER,
      UserRole.CLIENT,
    ]);
    for (const { user, password: candidate } of accounts) {
      const login = await identidad.login(user.email, candidate);
      expect(login.user.role).toBe(user.role);
      expect((await identidad.authenticate(login.accessToken)).user.id).toBe(user.id);
    }
    expect(
      await moduleRef
        .get(DataSource)
        .getRepository(UserEntity)
        .count({ where: { role: UserRole.ADMIN } }),
    ).toBe(1);
  });
});
