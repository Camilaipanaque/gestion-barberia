const PRODUCTION_DATABASE_VARIABLES = ['DB_HOST', 'DB_USER', 'DB_PASSWORD', 'DB_NAME'] as const;

export function databaseConfigFromEnvironment(environment: NodeJS.ProcessEnv = process.env) {
  const production = environment.NODE_ENV === 'production';
  if (production) {
    const missing = PRODUCTION_DATABASE_VARIABLES.filter((name) => !environment[name]?.trim());
    if (missing.length) {
      throw new Error(`Faltan variables de base de datos para producción: ${missing.join(', ')}`);
    }
  }

  return {
    host: environment.DB_HOST ?? 'localhost',
    port: Number(environment.DB_PORT ?? 3306),
    username: environment.DB_USER ?? (production ? undefined : 'barbers'),
    password: environment.DB_PASSWORD ?? (production ? undefined : 'barbers'),
    database: environment.DB_NAME ?? (production ? undefined : 'barbers_camila'),
  };
}
