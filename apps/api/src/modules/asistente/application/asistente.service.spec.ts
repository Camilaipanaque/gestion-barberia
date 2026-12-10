import { BadRequestException } from '@nestjs/common';
import { AsistenteService, hasSensitiveInformation } from './asistente.service';

describe('AsistenteService', () => {
  const services = {
    listar: jest.fn().mockResolvedValue({
      items: [
        {
          nombre: 'Corte clásico',
          descripcion: 'Corte y acabado',
          precio: '25.00',
          duracionMinutos: 30,
          categoria: 'corte',
        },
      ],
      paginas: 1,
    }),
  };
  const professionals = {
    listar: jest.fn().mockResolvedValue([
      {
        id: 'professional-id',
        nombre: 'Profesional público',
        especialidad: 'Corte',
        descripcion: null,
        servicios: [],
      },
    ]),
    listarHorarios: jest
      .fn()
      .mockResolvedValue([{ diaSemana: 1, inicio: '09:00:00', fin: '17:00:00' }]),
  };
  const inventory = {
    listar: jest.fn().mockResolvedValue({
      items: [
        {
          id: 'product-id',
          sku: 'CERA-FIJADORA',
          nombre: 'Cera fijadora',
          marca: null,
          descripcion: null,
          categoria: 'cabello',
          precio: '20.00',
          stock: 3,
          activo: true,
        },
      ],
      paginas: 1,
    }),
    reservasPendientes: jest.fn().mockResolvedValue(new Map([['product-id', 1]])),
  };
  const config = {
    get: jest.fn((key: string) =>
      key === 'GEMINI_API_KEY'
        ? 'unit-test-key'
        : key === 'GEMINI_MODEL'
          ? 'gemini-3.8-flash'
          : undefined,
    ),
  };

  beforeEach(() => {
    jest.clearAllMocks();
    config.get.mockImplementation((key: string) =>
      key === 'GEMINI_API_KEY'
        ? 'unit-test-key'
        : key === 'GEMINI_MODEL'
          ? 'gemini-3.8-flash'
          : undefined,
    );
  });
  afterEach(() => jest.restoreAllMocks());

  it('detecta datos personales y credenciales antes de llamar al proveedor', async () => {
    const syntheticDni = '0'.repeat(8);
    const syntheticEmail = ['test-user', ['example', 'invalid'].join('.')].join('@');
    const syntheticPassword = 'x'.repeat(12);
    expect(hasSensitiveInformation(`Mi DNI es ${syntheticDni}`)).toBe(true);
    expect(hasSensitiveInformation(`Mi correo es ${syntheticEmail}`)).toBe(true);
    expect(hasSensitiveInformation(`Mi contraseña es ${syntheticPassword}`)).toBe(true);
    expect(
      hasSensitiveInformation(`Me llamo ${['Test', 'Visitor'].join(' ')} y quiero reservar`),
    ).toBe(true);
    expect(hasSensitiveInformation('Mi dirección es calle ficticia 0')).toBe(true);
    expect(hasSensitiveInformation('¿Qué horario tienen los profesionales?')).toBe(false);

    const fetchMock = jest.spyOn(globalThis, 'fetch');
    const assistant = new AsistenteService(
      config as never,
      services as never,
      professionals as never,
      inventory as never,
    );
    await expect(
      assistant.responder(`Mi DNI es ${syntheticDni}`, '127.0.0.1'),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('envía solo la pregunta actual y los datos públicos vigentes de negocio', async () => {
    const fetchMock = jest.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify({
          candidates: [{ content: { parts: [{ text: 'El corte cuesta S/ 25.00.' }] } }],
        }),
        { status: 200 },
      ),
    );
    const assistant = new AsistenteService(
      config as never,
      services as never,
      professionals as never,
      inventory as never,
    );

    await expect(assistant.responder('¿Cuánto cuesta el corte?', '127.0.0.1')).resolves.toEqual({
      respuesta: 'El corte cuesta S/ 25.00.',
    });

    const [url, options] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(
      'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:generateContent',
    );
    expect((options.headers as Record<string, string>)['x-goog-api-key']).toBe('unit-test-key');
    const prompt = JSON.stringify(JSON.parse(String(options.body)));
    expect(prompt).toContain('Corte clásico');
    expect(prompt).toContain('existenciasDisponibles');
    expect(prompt).toContain('¿Cuánto cuesta el corte?');
    expect(prompt).not.toContain('unit-test-key');
    expect(prompt).not.toContain('email');
  });

  it('registra solamente contadores agregados de uso', () => {
    const assistant = new AsistenteService(
      config as never,
      services as never,
      professionals as never,
      inventory as never,
    );
    expect(assistant.resumenUso()).toMatchObject({
      modelo: 'gemini-3.8-flash',
      limiteDiario: 80,
      uso: { accepted: 0, blockedSensitive: 0, limited: 0, providerErrors: 0 },
    });
  });

  it('respeta el límite por visitante y traduce la cuota gratuita agotada', async () => {
    const fetchMock = jest
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(new Response('{}', { status: 429 }));
    const assistant = new AsistenteService(
      config as never,
      services as never,
      professionals as never,
      inventory as never,
    );

    for (let request = 0; request < 8; request++) {
      await expect(
        assistant.responder('¿Qué servicios ofrecen?', 'visitor-test'),
      ).rejects.toMatchObject({ status: 429 });
    }
    await expect(assistant.responder('¿Qué servicios ofrecen?', 'visitor-test')).rejects.toThrow(
      /límite de consultas/,
    );
    expect(fetchMock).toHaveBeenCalledTimes(8);
    expect(assistant.resumenUso().uso).toMatchObject({ accepted: 8, limited: 9 });
  });
});
