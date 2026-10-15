import 'reflect-metadata';
import { config } from 'dotenv';
import { DataSource } from 'typeorm';

config({ path: '.env' });

export default new DataSource({
  type: 'mysql',
  host: process.env.DB_HOST ?? 'localhost',
  port: Number(process.env.DB_PORT ?? 3306),
  username: process.env.DB_USER ?? 'barbers',
  password: process.env.DB_PASSWORD ?? 'barbers',
  database: process.env.DB_NAME ?? 'barbers_camila',
  entities: ['src/modules/**/*.entity.ts', 'dist/modules/**/*.entity.js'],
  migrations: ['migrations/*{.ts,.js}', 'dist/migrations/*{.ts,.js}'],
  synchronize: false,
});
