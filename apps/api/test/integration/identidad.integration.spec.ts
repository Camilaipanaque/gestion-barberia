import { ConfigModule } from '@nestjs/config';
import { Test, TestingModule } from '@nestjs/testing';
import { MySqlContainer, StartedMySqlContainer } from '@testcontainers/mysql';
import { TypeOrmModule } from '@nestjs/typeorm';
import { config } from 'dotenv';
import { DataSource } from 'typeorm';
import { IdentidadService } from '../../src/modules/identidad/application/identidad.service';
import { UserRole } from '../../src/modules/identidad/domain/user-role';
import { SessionEntity } from '../../src/modules/identidad/infrastructure/persistence/session.entity';
import { UserEntity } from '../../src/modules/identidad/infrastructure/persistence/user.entity';
import { IdentidadModule } from '../../src/modules/identidad/identidad.module';

config({ path: '.env.test.local' });

describe('IdentidadService + MySQL (integration)', () => {
  let container: StartedMySqlContainer | undefined;
  let moduleRef: TestingModule;
  let identidad: IdentidadService;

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
          entities: [UserEntity, SessionEntity],
          synchronize: true,
          dropSchema: true,
        }),
        IdentidadModule,
      ],
    }).compile();
    await moduleRef.init();
    identidad = moduleRef.get(IdentidadService);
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
    expect(await identidad.authenticate(login.accessToken)).toMatchObject({
      user: { id: user.id },
      sessionId: expect.any(String),
    });

    await identidad.logout((await identidad.authenticate(login.accessToken)).sessionId);
    await expect(identidad.authenticate(login.accessToken)).rejects.toThrow(
      'La sesión ya no está activa.',
    );
  });

  it('rejects duplicate emails and invalid credentials', async () => {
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
  });
});
