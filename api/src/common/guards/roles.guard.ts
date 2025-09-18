import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';

import { ROLES_KEY, Role } from '../decorators/roles.decorator';

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const requiredRoles = this.reflector.getAllAndOverride<Role[]>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    if (!requiredRoles || requiredRoles.length === 0) {
      return true;
    }

    const request = context.switchToHttp().getRequest<{ user?: { role?: Role; roles?: Role[] } }>();
    const user = request.user;

    const userRoles = new Set<Role>(
      Array.isArray(user?.roles)
        ? (user?.roles as Role[])
        : user?.role
        ? [user.role as Role]
        : [],
    );

    const hasRole = requiredRoles.some((role) => userRoles.has(role));

    if (!hasRole) {
      throw new ForbiddenException({
        messageRu: 'Недостаточно прав',
        messageKk: '???ы? жеткіліксіз',
        errorCode: 'role_mismatch',
      });
    }

    return true;
  }
}
