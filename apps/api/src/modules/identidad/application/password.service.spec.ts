import { PasswordService } from './password.service';

describe('[Core][Fast][Identity] PasswordService', () => {
  const service = new PasswordService();

  it('hashes a password with a unique salt and verifies it', async () => {
    const firstHash = await service.hash('DemoAdmin2026!');
    const secondHash = await service.hash('DemoAdmin2026!');

    expect(firstHash).not.toBe(secondHash);
    expect(firstHash).toMatch(/^scrypt\$[0-9a-f]{32}\$[0-9a-f]{128}$/);
    await expect(service.verify('DemoAdmin2026!', firstHash)).resolves.toBe(true);
    await expect(service.verify('otra-clave', firstHash)).resolves.toBe(false);
  });

  it.each(['', 'sha256$salt$hash', 'scrypt$$hash', 'scrypt$salt$not-hex', 'scrypt$salt$00'])(
    'rejects malformed hash encodings (%s)',
    async (hash) => {
      await expect(service.verify('DemoAdmin2026!', hash)).resolves.toBe(false);
    },
  );
});
