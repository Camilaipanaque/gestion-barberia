import 'reflect-metadata';
import { config } from 'dotenv';
import { DataSource } from 'typeorm';

config({ path: '.env' });

const extension = process.env.NODE_ENV === 'production' ? 'js' : 'ts';
const sourceDirectory = process.env.NODE_ENV === 'production' ? 'dist' : 'src';
const migrationDirectory = process.env.NODE_ENV === 'production' ? 'dist/migrations' : 'migrations';

export default new DataSource({
  type: 'mysql',
  host: process.env.DB_HOST ?? 'localhost',
  port: Number(process.env.DB_PORT ?? 3306),
  username: process.env.DB_USER ?? 'barbers',
  password: process.env.DB_PASSWORD ?? 'barbers',
  database: process.env.DB_NAME ?? 'barbers_camila',
  entities: [`${sourceDirectory}/modules/**/*.entity.${extension}`],
  migrations: [`${migrationDirectory}/*.${extension}`],
  synchronize: false,
});
