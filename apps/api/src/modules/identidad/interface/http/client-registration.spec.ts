import { INestApplication, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { DataSource, QueryFailedError } from 'typeorm';
import { IdentidadService } from '../../application/identidad.service';
import { PasswordService } from '../../application/password.service';
import { TokenService } from '../../application/token.service';
import { UserEntity } from '../../infrastructure/persistence/user.entity';
import { IdentidadController } from './identidad.controller';

// HTTP + real DTOs, password hashing and token signing, using memory-only repositories.
// This suite never imports AppModule or connects to a database.
describe('Registro público e ingreso de clientes (sin base de datos)', () => {
  let app: INestApplication;
  let storedUsers: Array<Record<string, any>>;
  let storedClients: Array<Record<string, any>>;
  let simulateUniqueRace: boolean;
  const passwords = new PasswordService();
  const input = {
    nombres: 'Cliente',
    apellidos: 'De prueba',
    dni: '01234567',
    telefono: '+51 900 000 000',
    email: 'client@example.test',
    password: 'Test123!',
    confirmPassword: 'Test123!',
  };

  beforeEach(async () => {
    storedUsers = [];
    storedClients = [];
    simulateUniqueRace = false;
    const clients = {
      findOne: async ({ where }: { where: { tipoDocumento: string; numeroDocumento: string } }) =>
        storedClients.find(
          (row) =>
            row.tipoDocumento === where.tipoDocumento &&
            row.numeroDocumento === where.numeroDocumento,
        ) ?? null,
      create: (data: object) => data,
      save: async (data: object) => {
        const row = { ...data, id: randomUUID() };
        storedClients.push(row);
        return row;
      },
    };
    const users = {
      create: (data: object) => data,
      findOne: async ({ where }: { where: { email: string } }) =>
        storedUsers.find((row) => row.email === where.email) ?? null,
      save: async (data: object) => {
        const row = { ...data, id: randomUUID(), createdAt: new Date() };
        storedUsers.push(row);
        return row;
      },
      createQueryBuilder: () => {
        let email: string;
        const builder = {
          addSelect: () => builder,
          where: (_sql: string, parameters: { email: string }) => {
            email = parameters.email;
            return builder;
          },
          getOne: async () => storedUsers.find((row) => row.email === email) ?? null,
        };
        return builder;
      },
    };
    const sessions = { create: (data: object) => data, save: async (data: object) => data };
    const dataSource = {
      transaction: async (callback: (manager: unknown) => unknown) => {
        if (simulateUniqueRace)
          throw new QueryFailedError(
            'private SQL',
            [],
            Object.assign(new Error('private database detail'), { code: 'ER_DUP_ENTRY' }),
          );
        return callback({
          getRepository: (entity: unknown) => (entity === UserEntity ? users : clients),
        });
      },
    };
    const config = new ConfigService({
      JWT_SECRET: 'memory-test-secret-at-least-32-characters',
      JWT_EXPIRES_IN: '1h',
    });
    const service = new IdentidadService(
      users as never,
      sessions as never,
      passwords,
      new TokenService(config),
      config,
      dataSource as unknown as DataSource,
    );
    const module = await Test.createTestingModule({
      controllers: [IdentidadController],
      providers: [{ provide: IdentidadService, useValue: service }],
    }).compile();
    app = module.createNestApplication();
    app.setGlobalPrefix('api');
    app.useGlobalPipes(
      new ValidationPipe({ whitelist: true, transform: true, forbidNonWhitelisted: true }),
    );
    await app.init();
  });
  afterEach(async () => {
    await app?.close();
  });

  it('registra sin token previo, guarda un hash scrypt y permite iniciar sesión', async () => {
    const registration = await request(app.getHttpServer())
      .post('/api/identidad/clientes/registro')
      .send({ ...input, nombres: '  Cliente  ', email: ' CLIENT@example.test ' })
      .expect(201);
    expect(registration.body).toMatchObject({
      role: 'cliente',
      email: 'client@example.test',
      fullName: 'Cliente De prueba',
      clientId: storedClients[0]!.id,
    });
    expect(registration.body).not.toHaveProperty('passwordHash');
    expect(registration.body).not.toHaveProperty('password');
    expect(registration.body).not.toHaveProperty('dni');
    expect(registration.body).not.toHaveProperty('numeroDocumento');
    expect(registration.body).not.toHaveProperty('confirmPassword');
    expect(storedClients[0]).toMatchObject({ tipoDocumento: 'dni', numeroDocumento: '01234567' });
    expect(storedClients[0]!.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(storedUsers[0]).not.toHaveProperty('confirmPassword');
    expect(storedUsers[0]!.passwordHash).toMatch(/^scrypt\$/);
    expect(await passwords.verify(input.password, storedUsers[0]!.passwordHash)).toBe(true);
    const login = await request(app.getHttpServer())
      .post('/api/identidad/sesiones')
      .send({ email: input.email, password: input.password })
      .expect(200);
    expect(login.body.accessToken).toEqual(expect.any(String));
    expect(login.body.user).toMatchObject({ role: 'cliente', clientId: storedClients[0]!.id });
    expect(login.body.user).not.toHaveProperty('passwordHash');
    expect(login.body.user).not.toHaveProperty('password');
  });

  it('rechaza un correo duplicado sin crear otro cliente', async () => {
    await request(app.getHttpServer())
      .post('/api/identidad/clientes/registro')
      .send(input)
      .expect(201);
    await request(app.getHttpServer())
      .post('/api/identidad/clientes/registro')
      .send(input)
      .expect(409);
    expect(storedClients).toHaveLength(1);
  });

  it('rechaza el nombre completo que excede el VARCHAR(120) antes de escribir', async () => {
    await request(app.getHttpServer())
      .post('/api/identidad/clientes/registro')
      .send({ ...input, nombres: 'A'.repeat(80), apellidos: 'B'.repeat(50) })
      .expect(400);
    expect(storedClients).toHaveLength(0);
    expect(storedUsers).toHaveLength(0);
  });

  it('acepta nombres compuestos con tildes y ñ y normaliza los espacios', async () => {
    const response = await request(app.getHttpServer())
      .post('/api/identidad/clientes/registro')
      .send({ ...input, nombres: '  Ana   María ', apellidos: ' Peña Ñahui  ' })
      .expect(201);

    expect(response.body.fullName).toBe('Ana María Peña Ñahui');
    expect(storedClients[0]).toMatchObject({ nombres: 'Ana María', apellidos: 'Peña Ñahui' });
  });

  it('rechaza números en nombres y apellidos antes de guardar', async () => {
    await request(app.getHttpServer())
      .post('/api/identidad/clientes/registro')
      .send({ ...input, nombres: 'Ana2 María' })
      .expect(400);
    await request(app.getHttpServer())
      .post('/api/identidad/clientes/registro')
      .send({ ...input, apellidos: 'Peña3 Ñahui' })
      .expect(400);

    expect(storedClients).toHaveLength(0);
    expect(storedUsers).toHaveLength(0);
  });

  it('rechaza un DNI duplicado aunque el correo sea diferente, sin devolver el documento', async () => {
    await request(app.getHttpServer())
      .post('/api/identidad/clientes/registro')
      .send(input)
      .expect(201);
    const response = await request(app.getHttpServer())
      .post('/api/identidad/clientes/registro')
      .send({ ...input, email: 'other@example.test' })
      .expect(409);
    expect(storedClients).toHaveLength(1);
    expect(storedUsers).toHaveLength(1);
    expect(JSON.stringify(response.body)).not.toContain(input.dni);
  });

  it('valida DNI como texto de 8 dígitos sin convertir números', async () => {
    for (const dni of ['1234567', '123456789', '1234abcd', 12345678, null]) {
      await request(app.getHttpServer())
        .post('/api/identidad/clientes/registro')
        .send({ ...input, dni })
        .expect(400);
    }
    expect(storedClients).toHaveLength(0);
  });

  it('rechaza la confirmación distinta o ausente y no admite el DNI como contraseña', async () => {
    await request(app.getHttpServer())
      .post('/api/identidad/clientes/registro')
      .send({ ...input, confirmPassword: 'Different!' })
      .expect(400);
    await request(app.getHttpServer())
      .post('/api/identidad/clientes/registro')
      .send({ ...input, confirmPassword: undefined })
      .expect(400);
    await request(app.getHttpServer())
      .post('/api/identidad/clientes/registro')
      .send({ ...input, password: input.dni, confirmPassword: input.dni })
      .expect(400);
    expect(storedClients).toHaveLength(0);
  });

  it('traduce una colisión del índice único a un error claro sin divulgar SQL ni DNI', async () => {
    simulateUniqueRace = true;
    const response = await request(app.getHttpServer())
      .post('/api/identidad/clientes/registro')
      .send(input)
      .expect(409);
    expect(response.body.message).toContain('DNI o correo ya están registrados');
    expect(JSON.stringify(response.body)).not.toContain('private');
    expect(JSON.stringify(response.body)).not.toContain(input.dni);
  });

  it('respeta el teléfono VARCHAR(30) y el mínimo de contraseña', async () => {
    await request(app.getHttpServer())
      .post('/api/identidad/clientes/registro')
      .send({ ...input, telefono: `+${'1'.repeat(30)}` })
      .expect(400);
    await request(app.getHttpServer())
      .post('/api/identidad/clientes/registro')
      .send({ ...input, password: 'short' })
      .expect(400);
    expect(storedClients).toHaveLength(0);
  });

  it('rechaza una contraseña equivocada sin exponer el hash', async () => {
    await request(app.getHttpServer())
      .post('/api/identidad/clientes/registro')
      .send(input)
      .expect(201);
    const response = await request(app.getHttpServer())
      .post('/api/identidad/sesiones')
      .send({ email: input.email, password: 'incorrecta' })
      .expect(401);
    expect(response.body.message).toBe('Correo o contraseña incorrectos.');
    expect(JSON.stringify(response.body)).not.toContain('scrypt$');
  });
});
