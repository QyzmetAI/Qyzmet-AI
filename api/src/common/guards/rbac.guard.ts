import { ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AuthGuard } from '@nestjs/passport';

import { ROLES_KEY, Role } from '../decorators/roles.decorator';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator';
import type { AuthenticatedUser } from '../../modules/auth/jwt.strategy';

const DIRECT_ROLES: readonly Role[] = ['employee', 'supervisor', 'admin'];
const ENUM_MAP: Record<string, Role> = {
  EMPLOYEE: 'employee',
  SUPERVISOR: 'supervisor',
  ADMIN: 'admin',
};

@Injectable()
export class RbacGuard extends AuthGuard('jwt') {
  constructor(private readonly reflector: Reflector) {
    super();
  }

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    if (isPublic) {
      return true;
    }

    const activated = await super.canActivate(context);

    if (!activated) {
      return false;
    }

    const requiredRoles = this.reflector.getAllAndOverride<Role[]>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    if (!requiredRoles || requiredRoles.length === 0) {
      return true;
    }

    const request = context.switchToHttp().getRequest<{ user?: AuthenticatedUser }>();
    const normalizedRole = request.user ? this.normalizeRole(request.user.role) : null;

    if (!normalizedRole) {
      throw new ForbiddenException({
        messageRu: 'Недостаточно прав',
        messageKk: 'Құқық жеткіліксіз',
        errorCode: 'role_required',
      });
    }

    const allowed = requiredRoles.some((role) => role === normalizedRole);

    if (!allowed) {
      throw new ForbiddenException({
        messageRu: 'Нет доступа к ресурсу',
        messageKk: 'Ресурсқа кіруге тыйым салынған',
        errorCode: 'role_forbidden',
      });
    }

    return true;
  }

  private normalizeRole(raw: string | undefined | null): Role | null {
    if (!raw) {
      return null;
    }

    const directMatch = DIRECT_ROLES.find((role) => role === raw);
    if (directMatch) {
      return directMatch;
    }

    const normalized = raw.toUpperCase();

    return ENUM_MAP[normalized] ?? null;
  }
}
