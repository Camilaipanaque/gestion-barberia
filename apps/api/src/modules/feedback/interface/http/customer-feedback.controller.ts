import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { UserRole } from '../../../identidad/domain/user-role';
import { AuthenticatedRequest, AuthGuard } from '../../../identidad/interface/http/auth.guard';
import { Roles } from '../../../identidad/interface/http/roles.decorator';
import { RolesGuard } from '../../../identidad/interface/http/roles.guard';
import { CustomerFeedbackService } from '../../application/customer-feedback.service';
import { CreateFeedbackDto } from './dto/create-feedback.dto';
import { ModerateFeedbackDto } from './dto/moderate-feedback.dto';
import { RespondFeedbackDto } from './dto/respond-feedback.dto';
import { UpdateFeedbackStatusDto } from './dto/update-feedback-status.dto';

@Controller('feedback')
export class CustomerFeedbackController {
  constructor(private readonly feedback: CustomerFeedbackService) {}

  @Get('publicadas')
  opinionesPublicadas() {
    return this.feedback.listarPublicadas();
  }

  @Post()
  @UseGuards(AuthGuard, RolesGuard)
  @Roles(UserRole.CLIENT)
  crear(@Req() request: AuthenticatedRequest, @Body() body: CreateFeedbackDto) {
    return this.feedback.crear(request.identity.user.id, request.identity.user.clientId, body);
  }

  @Get('mias')
  @UseGuards(AuthGuard, RolesGuard)
  @Roles(UserRole.CLIENT)
  listarMios(@Req() request: AuthenticatedRequest) {
    return this.feedback.listarMios(request.identity.user.clientId);
  }

  @Get('admin/resumen')
  @UseGuards(AuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  resumenAdmin() {
    return this.feedback.resumenAdmin();
  }

  @Get('admin')
  @UseGuards(AuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  listarAdmin(
    @Query('tipo') tipo?: string,
    @Query('estado') estado?: string,
    @Query('desde') desde?: string,
    @Query('hasta') hasta?: string,
  ) {
    return this.feedback.listarAdmin(tipo, estado, desde, hasta);
  }

  @Patch('admin/:id/moderacion')
  @UseGuards(AuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  moderar(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() request: AuthenticatedRequest,
    @Body() body: ModerateFeedbackDto,
  ) {
    return this.feedback.moderar(id, body.decision, request.identity.user.id);
  }

  @Patch('admin/:id/estado')
  @UseGuards(AuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  actualizarEstado(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() request: AuthenticatedRequest,
    @Body() body: UpdateFeedbackStatusDto,
  ) {
    return this.feedback.actualizarEstado(id, body.estado, request.identity.user.id);
  }

  @Post('admin/:id/respuesta')
  @UseGuards(AuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  responder(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() request: AuthenticatedRequest,
    @Body() body: RespondFeedbackDto,
  ) {
    return this.feedback.responder(id, body.respuesta, request.identity.user.id);
  }
}
