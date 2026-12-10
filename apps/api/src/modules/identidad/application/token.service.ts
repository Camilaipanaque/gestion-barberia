import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { UserRole } from '../domain/user-role';

export interface AccessClaims {
  sub: string;
  sid: string;
  role: UserRole;
  iat: number;
  exp: number;
}

@Injectable()
export class TokenService {
  private readonly secret: string;
  private readonly ttlSeconds: number;

  constructor(config: ConfigService) {
    this.secret = config.get<string>('JWT_SECRET', '');
    if (this.secret.length < 32) throw new Error('JWT_SECRET debe tener al menos 32 caracteres.');
    this.ttlSeconds = this.parseDuration(config.get<string>('JWT_EXPIRES_IN', '1h'));
  }

  get expiresInSeconds(): number {
    return this.ttlSeconds;
  }

  sign(claims: Omit<AccessClaims, 'iat' | 'exp'>): string {
    const now = Math.floor(Date.now() / 1000);
    const header = this.encode({ alg: 'HS256', typ: 'JWT' });
    const payload = this.encode({ ...claims, iat: now, exp: now + this.ttlSeconds });
    const content = `${header}.${payload}`;
    return `${content}.${this.signature(content)}`;
  }

  verify(token: string): AccessClaims {
    try {
      const parts = token.split('.');
      if (parts.length !== 3 || !parts[0] || !parts[1] || !parts[2]) throw new Error();
      const content = `${parts[0]}.${parts[1]}`;
      const expected = Buffer.from(this.signature(content));
      const actual = Buffer.from(parts[2]);
      if (expected.length !== actual.length || !timingSafeEqual(expected, actual))
        throw new Error();
      const header = JSON.parse(Buffer.from(parts[0], 'base64url').toString()) as { alg?: string };
      const claims = JSON.parse(Buffer.from(parts[1], 'base64url').toString()) as AccessClaims;
      if (
        header.alg !== 'HS256' ||
        !claims.sub ||
        !claims.sid ||
        !Object.values(UserRole).includes(claims.role) ||
        claims.exp <= Math.floor(Date.now() / 1000)
      )
        throw new Error();
      return claims;
    } catch {
      throw new UnauthorizedException('Token inválido o vencido.');
    }
  }

  private signature(input: string): string {
    return createHmac('sha256', this.secret).update(input).digest('base64url');
  }
  private encode(value: object): string {
    return Buffer.from(JSON.stringify(value)).toString('base64url');
  }

  private parseDuration(value: string): number {
    const match = /^(\d+)(s|m|h|d)$/.exec(value);
    if (!match)
      throw new Error('JWT_EXPIRES_IN debe usar segundos, minutos, horas o días (ej. 1h).');
    const amount = Number(match[1]);
    const factor = { s: 1, m: 60, h: 3600, d: 86400 }[match[2] as 's' | 'm' | 'h' | 'd'];
    const seconds = amount * factor;
    if (seconds < 60 || seconds > 86400)
      throw new Error('La duración de sesión debe estar entre 1 minuto y 24 horas.');
    return seconds;
  }
}
