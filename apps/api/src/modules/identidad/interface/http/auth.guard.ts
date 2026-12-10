import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { Request } from 'express';
import { IdentidadService, PublicUser } from '../../application/identidad.service';

export interface AuthenticatedRequest extends Request {
  identity: { user: PublicUser; sessionId: string };
}

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(private readonly identidad: IdentidadService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const authorization = request.headers.authorization;
    if (!authorization?.startsWith('Bearer '))
      throw new UnauthorizedException('Se requiere autenticación.');
    request.identity = await this.identidad.authenticate(authorization.slice(7));
    return true;
  }
}
