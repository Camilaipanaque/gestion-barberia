import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  OnModuleInit,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { randomUUID } from 'node:crypto';
import { DataSource, IsNull, Repository } from 'typeorm';
import { isHumanName, normalizeHumanName } from '../../../shared-kernel/human-name';
import { ClienteEntity } from '../../clientes/infrastructure/persistence/cliente.entity';
import { TipoDocumento } from '../../clientes/domain/tipo-documento';
import { UserRole } from '../domain/user-role';
import { SessionEntity } from '../infrastructure/persistence/session.entity';
import { UserEntity } from '../infrastructure/persistence/user.entity';
import { PasswordService } from './password.service';
import { TokenService } from './token.service';

export interface CreateUserInput {
  fullName: string;
  email: string;
  password: string;
  phone?: string;
  role: UserRole;
}
export interface UpdateProfileInput {
  fullName?: string;
  email?: string;
  phone?: string | null;
}
export interface RegisterClientInput {
  nombres: string;
  apellidos: string;
  email: string;
  telefono: string;
  password: string;
  confirmPassword: string;
  dni: string;
}
export interface PublicUser {
  id: string;
  fullName: string;
  email: string;
  phone: string | null;
  role: UserRole;
  active: boolean;
  createdAt: Date;
  clientId: string | null;
}

@Injectable()
export class IdentidadService implements OnModuleInit {
  constructor(
    @InjectRepository(UserEntity) private readonly users: Repository<UserEntity>,
    @InjectRepository(SessionEntity) private readonly sessions: Repository<SessionEntity>,
    private readonly passwords: PasswordService,
    private readonly tokens: TokenService,
    private readonly config: ConfigService,
    private readonly dataSource: DataSource,
  ) {}

  async onModuleInit(): Promise<void> {
    const seedDemoUsers = this.config.get<string>('SEED_DEMO_USERS') === 'true';
    if (seedDemoUsers) {
      if (this.config.get<string>('NODE_ENV') === 'production') {
        throw new Error('SEED_DEMO_USERS no se puede habilitar en producción.');
      }
      if ((await this.users.count()) !== 0) return;
      const demoUsers: CreateUserInput[] = [
        {
          fullName: 'Valeria Administradora Demo',
          email: 'admin.demo@barbers.local',
          password: 'DemoAdmin2026!',
          phone: '+51900000001',
          role: UserRole.ADMIN,
        },
        {
          fullName: 'Mateo Recepción Demo',
          email: 'recepcion.demo@barbers.local',
          password: 'DemoRecepcion2026!',
          phone: '+51900000002',
          role: UserRole.RECEPTION,
        },
        {
          fullName: 'Diego Barbero Demo',
          email: 'barbero.demo@barbers.local',
          password: 'DemoBarbero2026!',
          phone: '+51900000003',
          role: UserRole.BARBER,
        },
      ];
      for (const demoUser of demoUsers) await this.createUser(demoUser);
      return;
    }

    const email = this.config.get<string>('BOOTSTRAP_ADMIN_EMAIL')?.trim().toLowerCase();
    const password = this.config.get<string>('BOOTSTRAP_ADMIN_PASSWORD');
    if (!email && !password) return;
    if (!email || !password || password.length < 12)
      throw new Error(
        'Configure BOOTSTRAP_ADMIN_EMAIL y BOOTSTRAP_ADMIN_PASSWORD (mínimo 12 caracteres), o quite ambas variables.',
      );
    if ((await this.users.count()) !== 0) return;
    await this.users.save(
      this.users.create({
        fullName: this.config.get<string>('BOOTSTRAP_ADMIN_NAME', 'Administrador'),
        email,
        phone: null,
        passwordHash: await this.passwords.hash(password),
        role: UserRole.ADMIN,
        roleId: roleIdFor(UserRole.ADMIN),
        active: true,
      }),
    );
  }

  async createUser(input: CreateUserInput): Promise<PublicUser> {
    const fullName = normalizeHumanName(input.fullName);
    if (!isHumanName(fullName, 2, 120))
      throw new BadRequestException('El nombre completo solo puede contener letras y separadores.');
    if (input.role === UserRole.CLIENT) {
      throw new BadRequestException('Las cuentas de cliente se crean desde el registro público.');
    }
    if (
      input.role === UserRole.ADMIN &&
      (await this.users.count({ where: { role: UserRole.ADMIN } })) > 0
    ) {
      throw new ConflictException('Ya existe la cuenta administradora única del negocio.');
    }
    const email = input.email.trim().toLowerCase();
    if (await this.users.findOne({ where: { email } }))
      throw new ConflictException('Ya existe una cuenta con ese correo.');
    const user = await this.users.save(
      this.users.create({
        fullName,
        email,
        phone: input.phone?.trim() || null,
        passwordHash: await this.passwords.hash(input.password),
        role: input.role,
        roleId: roleIdFor(input.role),
        active: true,
      }),
    );
    return this.toPublic(user);
  }

  async registerClient(input: RegisterClientInput): Promise<PublicUser> {
    const nombres = normalizeHumanName(input.nombres);
    const apellidos = normalizeHumanName(input.apellidos);
    if (!isHumanName(nombres, 2, 80))
      throw new BadRequestException('Los nombres solo pueden contener letras y separadores.');
    if (!isHumanName(apellidos, 2, 100))
      throw new BadRequestException('Los apellidos solo pueden contener letras y separadores.');
    const email = input.email.trim().toLowerCase();
    const fullName = `${nombres} ${apellidos}`;
    if (fullName.length > 120)
      throw new BadRequestException('El nombre completo no puede superar los 120 caracteres.');
    if (typeof input.dni !== 'string' || !/^[0-9]{8}$/.test(input.dni.trim()))
      throw new BadRequestException(
        'El DNI debe contener exactamente 8 dígitos y enviarse como texto.',
      );
    if (
      typeof input.password !== 'string' ||
      input.password.length < 8 ||
      input.password.length > 128
    )
      throw new BadRequestException('La contraseña debe tener entre 8 y 128 caracteres.');
    if (input.password !== input.confirmPassword)
      throw new BadRequestException('Las contraseñas no coinciden.');
    if (input.password === input.dni.trim())
      throw new BadRequestException('Por tu seguridad, no uses tu DNI como contraseña.');
    const duplicateMessage =
      'No se pudo crear la cuenta: el DNI o correo ya están registrados. Si ya tienes cuenta, inicia sesión o solicita ayuda al salón.';
    try {
      return await this.dataSource.transaction(async (manager) => {
        const users = manager.getRepository(UserEntity);
        const clients = manager.getRepository(ClienteEntity);
        if (await users.findOne({ where: { email } }))
          throw new ConflictException(duplicateMessage);
        if (
          await clients.findOne({
            where: { tipoDocumento: TipoDocumento.DNI, numeroDocumento: input.dni.trim() },
          })
        )
          throw new ConflictException(duplicateMessage);
        const client = await clients.save(
          clients.create({
            nombres,
            apellidos,
            email,
            telefono: input.telefono.trim(),
            tipoDocumento: TipoDocumento.DNI,
            numeroDocumento: input.dni.trim(),
            fechaNacimiento: null,
            notas: null,
            activo: true,
          }),
        );
        const user = await users.save(
          users.create({
            fullName,
            email,
            phone: input.telefono.trim(),
            passwordHash: await this.passwords.hash(input.password),
            role: UserRole.CLIENT,
            roleId: roleIdFor(UserRole.CLIENT),
            clientId: client.id,
            active: true,
          }),
        );
        return this.toPublic(user);
      });
    } catch (error) {
      // The unique indexes remain authoritative if simultaneous requests pass the prechecks.
      if (
        typeof error === 'object' &&
        error !== null &&
        'driverError' in error &&
        (error.driverError as { code?: string })?.code === 'ER_DUP_ENTRY'
      )
        throw new ConflictException(duplicateMessage);
      throw error;
    }
  }

  async login(
    emailInput: string,
    password: string,
  ): Promise<{ accessToken: string; tokenType: 'Bearer'; expiresIn: number; user: PublicUser }> {
    const email = emailInput.trim().toLowerCase();
    const user = await this.users
      .createQueryBuilder('user')
      .addSelect('user.passwordHash')
      .where('user.email = :email', { email })
      .getOne();
    if (!user || !user.active || !(await this.passwords.verify(password, user.passwordHash))) {
      throw new UnauthorizedException('Correo o contraseña incorrectos.');
    }
    const sessionId = randomUUID();
    const expiresAt = new Date(Date.now() + this.tokens.expiresInSeconds * 1000);
    await this.sessions.save(
      this.sessions.create({ id: sessionId, userId: user.id, expiresAt, revokedAt: null }),
    );
    return {
      accessToken: this.tokens.sign({ sub: user.id, sid: sessionId, role: user.role }),
      tokenType: 'Bearer',
      expiresIn: this.tokens.expiresInSeconds,
      user: this.toPublic(user),
    };
  }

  async logout(sessionId: string): Promise<void> {
    await this.sessions.update({ id: sessionId, revokedAt: IsNull() }, { revokedAt: new Date() });
  }

  async authenticate(token: string): Promise<{ user: PublicUser; sessionId: string }> {
    const claims = this.tokens.verify(token);
    const session = await this.sessions.findOne({ where: { id: claims.sid, userId: claims.sub } });
    if (!session || session.revokedAt || session.expiresAt.getTime() <= Date.now())
      throw new UnauthorizedException('La sesión ya no está activa.');
    const user = await this.users.findOne({ where: { id: claims.sub, active: true } });
    if (!user) throw new UnauthorizedException('La cuenta no está activa.');
    return { user: this.toPublic(user), sessionId: session.id };
  }

  async updateProfile(userId: string, input: UpdateProfileInput): Promise<PublicUser> {
    const user = await this.users.findOne({ where: { id: userId, active: true } });
    if (!user) throw new NotFoundException('No se encontró el usuario.');
    if (input.fullName !== undefined) {
      const fullName = normalizeHumanName(input.fullName);
      if (!isHumanName(fullName, 2, 120))
        throw new BadRequestException(
          'El nombre completo solo puede contener letras y separadores.',
        );
      user.fullName = fullName;
    }
    if (input.email !== undefined) {
      const email = input.email.trim().toLowerCase();
      const existing = await this.users.findOne({ where: { email } });
      if (existing && existing.id !== user.id)
        throw new ConflictException('Ese correo ya está asociado a otra cuenta.');
      user.email = email;
    }
    if (input.phone !== undefined) user.phone = input.phone?.trim() || null;
    const saved = await this.users.save(user);
    if (saved.role === UserRole.CLIENT && saved.clientId) {
      const [nombres, ...rest] = saved.fullName.trim().split(/\s+/);
      await this.dataSource.getRepository(ClienteEntity).update(
        { id: saved.clientId },
        {
          nombres: nombres || saved.fullName,
          ...(rest.length ? { apellidos: rest.join(' ') } : {}),
          email: saved.email,
          telefono: saved.phone,
        },
      );
    }
    return this.toPublic(saved);
  }

  private toPublic(user: UserEntity): PublicUser {
    return {
      id: user.id,
      fullName: user.fullName,
      email: user.email,
      phone: user.phone,
      role: user.role,
      active: user.active,
      createdAt: user.createdAt,
      clientId: user.clientId ?? null,
    };
  }
}

function roleIdFor(role: UserRole): string {
  switch (role) {
    case UserRole.ADMIN:
      return '00000000-0000-4000-8000-000000000001';
    case UserRole.RECEPTION:
      return '00000000-0000-4000-8000-000000000002';
    case UserRole.BARBER:
      return '00000000-0000-4000-8000-000000000003';
    case UserRole.CLIENT:
      return '00000000-0000-4000-8000-000000000004';
  }
}
