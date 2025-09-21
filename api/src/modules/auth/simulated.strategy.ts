import { Strategy } from 'passport-strategy';
import type { FastifyRequest } from 'fastify';

type VerifyCallback = (error: unknown, user?: unknown, info?: unknown) => void;
type VerifyFunction = (req: FastifyRequest, done: VerifyCallback) => void;

export class RequestScopedStrategy extends Strategy {
  public name: string;
  private readonly verify: VerifyFunction;

  constructor(name: string, verify: VerifyFunction) {
    super();

    if (!verify) {
      throw new TypeError('Strategy verify callback is required');
    }

    this.name = name;
    this.verify = verify;
  }

  override authenticate(req: any): void {
    const fastifyRequest = req as FastifyRequest;
    const done: VerifyCallback = (error, user, info) => {
      if (error) {
        return this.error(error as Error);
      }

      if (!user) {
        return this.fail(info ?? { message: 'Unauthorized' }, 401);
      }

      return this.success(user, info);
    };

    try {
      this.verify(fastifyRequest, done);
    } catch (error) {
      done(error);
    }
  }
}
