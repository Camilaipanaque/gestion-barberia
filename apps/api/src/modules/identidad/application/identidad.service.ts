import {
  ConflictException,
  Injectable,
  NotFoundException,
  OnModuleInit,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { randomUUID } from 'node:crypto';
import { IsNull, Repository } from 'typeorm';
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
export interface PublicUser {
  id: string;
  fullName: string;
  email: string;
  phone: string | null;
  role: UserRole;
  active: boolean;
  createdAt: Date;
}

@Injectable()
export class IdentidadService implements OnModuleInit {
  constructor(
    @InjectRepository(UserEntity) private readonly users: Repository<UserEntity>,
    @InjectRepository(SessionEntity) private readonly sessions: Repository<SessionEntity>,
    private readonly passwords: PasswordService,
    private readonly tokens: TokenService,
    private readonly config: ConfigService,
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
    const email = input.email.trim().toLowerCase();
    if (await this.users.findOne({ where: { email } }))
      throw new ConflictException('Ya existe una cuenta con ese correo.');
    const user = await this.users.save(
      this.users.create({
        fullName: input.fullName.trim(),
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
    if (input.fullName !== undefined) user.fullName = input.fullName.trim();
    if (input.email !== undefined) {
      const email = input.email.trim().toLowerCase();
      const existing = await this.users.findOne({ where: { email } });
      if (existing && existing.id !== user.id)
        throw new ConflictException('Ese correo ya está asociado a otra cuenta.');
      user.email = email;
    }
    if (input.phone !== undefined) user.phone = input.phone?.trim() || null;
    return this.toPublic(await this.users.save(user));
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
    };
  }
}

function roleIdFor(role: UserRole): string {
  switch (role) {
    case UserRole.ADMIN: return '00000000-0000-4000-8000-000000000001';
    case UserRole.RECEPTION: return '00000000-0000-4000-8000-000000000002';
    case UserRole.BARBER: return '00000000-0000-4000-8000-000000000003';
  }
}
