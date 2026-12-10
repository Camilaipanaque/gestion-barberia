import { Module } from '@nestjs/common';
import { IdentidadModule } from '../identidad/identidad.module';
import { ReportesController } from './interface/http/reportes.controller';
import { ReportesService } from './application/reportes.service';

@Module({
  imports: [IdentidadModule],
  controllers: [ReportesController],
  providers: [ReportesService],
})
export class ReportesModule {}
