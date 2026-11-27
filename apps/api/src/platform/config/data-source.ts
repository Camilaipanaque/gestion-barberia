import 'reflect-metadata';
import { config } from 'dotenv';
import { DataSource } from 'typeorm';
import { databaseConfigFromEnvironment } from './database.config';

config({ path: '.env' });

const extension = process.env.NODE_ENV === 'production' ? 'js' : 'ts';
const sourceDirectory = process.env.NODE_ENV === 'production' ? 'dist' : 'src';
const migrationDirectory = process.env.NODE_ENV === 'production' ? 'dist/migrations' : 'migrations';

export default new DataSource({
  type: 'mysql',
  ...databaseConfigFromEnvironment(),
  entities: [`${sourceDirectory}/modules/**/*.entity.${extension}`],
  migrations: [`${migrationDirectory}/*.${extension}`],
  synchronize: false,
});
