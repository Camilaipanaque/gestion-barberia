import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { IdentidadModule } from './modules/identidad/identidad.module';
import { UserEntity } from './modules/identidad/infrastructure/persistence/user.entity';
import { SessionEntity } from './modules/identidad/infrastructure/persistence/session.entity';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    TypeOrmModule.forRoot({
      type: 'mysql',
      host: process.env.DB_HOST ?? 'localhost',
      port: Number(process.env.DB_PORT ?? 3306),
      username: process.env.DB_USER ?? 'barbers',
      password: process.env.DB_PASSWORD ?? 'barbers',
      database: process.env.DB_NAME ?? 'barbers_camila',
      entities: [UserEntity, SessionEntity],
      synchronize: false,
    }),
    IdentidadModule,
  ],
})
export class AppModule {}
