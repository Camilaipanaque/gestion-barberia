import { ConfigService } from '@nestjs/config';
import { UserRole } from '../domain/user-role';
import { TokenService } from './token.service';

function tokenService(
  secret = 'unit-test-secret-with-at-least-32-characters',
  ttl = '1h',
): TokenService {
  const config = {
    get: (key: string) => ({ JWT_SECRET: secret, JWT_EXPIRES_IN: ttl })[key],
  } as ConfigService;
  return new TokenService(config);
}

describe('[Core][Fast][Identity] TokenService', () => {
  it('signs and verifies a session token with the configured expiry', () => {
    const service = tokenService();
    const token = service.sign({ sub: 'user-123', sid: 'session-456', role: UserRole.ADMIN });

    expect(service.verify(token)).toMatchObject({
      sub: 'user-123',
      sid: 'session-456',
      role: UserRole.ADMIN,
    });
    expect(service.expiresInSeconds).toBe(3600);
  });

  it('rejects a modified token and invalid signing configuration', () => {
    const service = tokenService();
    const token = service.sign({ sub: 'user-123', sid: 'session-456', role: UserRole.BARBER });

    expect(() => service.verify(`${token.slice(0, -1)}x`)).toThrow('Token inválido o vencido.');
    expect(() => tokenService('short')).toThrow('JWT_SECRET debe tener al menos 32 caracteres.');
    expect(() => tokenService(undefined, '7d')).toThrow(
      'La duración de sesión debe estar entre 1 minuto y 24 horas.',
    );
  });
});
