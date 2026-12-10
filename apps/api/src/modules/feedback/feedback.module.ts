import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditoriaEntity } from '../auditoria/auditoria.entity';
import { ClienteEntity } from '../clientes/infrastructure/persistence/cliente.entity';
import { IdentidadModule } from '../identidad/identidad.module';
import { UserEntity } from '../identidad/infrastructure/persistence/user.entity';
import { CustomerFeedbackService } from './application/customer-feedback.service';
import { CustomerFeedbackEntity } from './infrastructure/persistence/customer-feedback.entity';
import { CustomerFeedbackController } from './interface/http/customer-feedback.controller';

@Module({
  imports: [
    TypeOrmModule.forFeature([CustomerFeedbackEntity, ClienteEntity, UserEntity, AuditoriaEntity]),
    IdentidadModule,
  ],
  controllers: [CustomerFeedbackController],
  providers: [CustomerFeedbackService],
})
export class FeedbackModule {}
