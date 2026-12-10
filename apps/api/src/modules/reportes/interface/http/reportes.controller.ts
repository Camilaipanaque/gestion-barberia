import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { UserRole } from '../../../identidad/domain/user-role';
import { AuthGuard } from '../../../identidad/interface/http/auth.guard';
import { Roles } from '../../../identidad/interface/http/roles.decorator';
import { RolesGuard } from '../../../identidad/interface/http/roles.guard';
import { ConsultaPeriodoDto } from './dto/consulta-periodo.dto';
import { ReportesService } from '../../application/reportes.service';

@Controller('reportes')
@UseGuards(AuthGuard, RolesGuard)
@Roles(UserRole.ADMIN, UserRole.RECEPTION)
export class ReportesController {
  constructor(private readonly reportes: ReportesService) {}

  @Get('panel') panel() {
    return this.reportes.panel();
  }
  @Get('citas') citas(@Query() query: ConsultaPeriodoDto) {
    return this.reportes.citas(query);
  }
  @Get('ventas') ventas(@Query() query: ConsultaPeriodoDto) {
    return this.reportes.ventas(query);
  }
  @Get('servicios-realizados') servicios(@Query() query: ConsultaPeriodoDto) {
    return this.reportes.serviciosRealizados(query);
  }
  @Get('inventario') inventario() {
    return this.reportes.inventario();
  }
}
