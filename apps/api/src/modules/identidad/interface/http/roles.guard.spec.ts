import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { RolesGuard } from './roles.guard';
import { Roles } from './roles.decorator';
import { UserRole } from '../../domain/user-role';

class AcademicRoleRoutes {
  @Roles(UserRole.ADMIN, UserRole.RECEPTION)
  manageBusiness() {}

  @Roles(UserRole.BARBER)
  accessOperatorWorkspace() {}

  @Roles(UserRole.CLIENT)
  accessOwnCustomerArea() {}
}

describe('RolesGuard academic role boundaries', () => {
  const guard = new RolesGuard(new Reflector());
  const routes = new AcademicRoleRoutes();

  function context(handler: (...args: never[]) => void, role: UserRole): ExecutionContext {
    return {
      getHandler: () => handler,
      getClass: () => AcademicRoleRoutes,
      switchToHttp: () => ({ getRequest: () => ({ identity: { user: { role } } }) }),
    } as unknown as ExecutionContext;
  }

  it('allows administrator and supervisor roles on business management routes only', () => {
    expect(guard.canActivate(context(routes.manageBusiness, UserRole.ADMIN))).toBe(true);
    expect(guard.canActivate(context(routes.manageBusiness, UserRole.RECEPTION))).toBe(true);
    expect(() => guard.canActivate(context(routes.manageBusiness, UserRole.BARBER))).toThrow(
      ForbiddenException,
    );
    expect(() => guard.canActivate(context(routes.manageBusiness, UserRole.CLIENT))).toThrow(
      ForbiddenException,
    );
  });

  it('keeps operator and customer areas scoped to their matching roles', () => {
    expect(guard.canActivate(context(routes.accessOperatorWorkspace, UserRole.BARBER))).toBe(true);
    expect(() =>
      guard.canActivate(context(routes.accessOperatorWorkspace, UserRole.CLIENT)),
    ).toThrow(ForbiddenException);
    expect(guard.canActivate(context(routes.accessOwnCustomerArea, UserRole.CLIENT))).toBe(true);
    expect(() => guard.canActivate(context(routes.accessOwnCustomerArea, UserRole.BARBER))).toThrow(
      ForbiddenException,
    );
  });
});
