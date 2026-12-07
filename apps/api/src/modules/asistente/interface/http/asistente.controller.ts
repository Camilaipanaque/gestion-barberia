import { Body, Controller, Get, Post, Req } from '@nestjs/common';
import type { Request } from 'express';
import { AsistenteService } from '../../application/asistente.service';
import { ConsultaAsistenteDto } from './dto/consulta-asistente.dto';

@Controller('asistente')
export class AsistenteController {
  constructor(private readonly asistente: AsistenteService) {}

  @Post('chat')
  responder(@Body() body: ConsultaAsistenteDto, @Req() request: Request) {
    return this.asistente.responder(body.mensaje, request.ip || 'unknown');
  }

  @Get('uso')
  uso() {
    return this.asistente.resumenUso();
  }
}
