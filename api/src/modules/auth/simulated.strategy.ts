import { Strategy } from 'passport-strategy';
import type { FastifyRequest } from 'fastify';
import type { VerifiedCallback } from 'passport';

export class RequestScopedStrategy extends Strategy {
  private readonly verify: (req: FastifyRequest, done: VerifiedCallback) => void;

  constructor(name: string, verify: (req: FastifyRequest, done: VerifiedCallback) => void) {
    super();

    if (!verify) {
      throw new TypeError('Strategy verify callback is required');
    }

    this.name = name;
    this.verify = verify;
  }

  authenticate(req: FastifyRequest): void {
    const done: VerifiedCallback = (error, user, info) => {
      if (error) {
        return this.error(error);
      }

      if (!user) {
        return this.fail(info ?? { message: 'Unauthorized' }, 401);
      }

      return this.success(user, info);
    };

    try {
      this.verify(req, done);
    } catch (error) {
      done(error as Error);
    }
  }
}
