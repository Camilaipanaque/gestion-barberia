import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { IdentidadService } from './application/identidad.service';
import { PasswordService } from './application/password.service';
import { TokenService } from './application/token.service';
import { SessionEntity } from './infrastructure/persistence/session.entity';
import { UserEntity } from './infrastructure/persistence/user.entity';
import { ClienteEntity } from '../clientes/infrastructure/persistence/cliente.entity';
import { AuthGuard } from './interface/http/auth.guard';
import { IdentidadController } from './interface/http/identidad.controller';
import { RolesGuard } from './interface/http/roles.guard';

@Module({
  imports: [TypeOrmModule.forFeature([UserEntity, SessionEntity, ClienteEntity])],
  controllers: [IdentidadController],
  providers: [IdentidadService, PasswordService, TokenService, AuthGuard, RolesGuard],
  exports: [IdentidadService, AuthGuard, RolesGuard],
})
export class IdentidadModule {}
