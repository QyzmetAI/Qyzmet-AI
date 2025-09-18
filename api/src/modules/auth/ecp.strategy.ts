import { Injectable } from '@nestjs/common';

import { UsersService } from '../users/users.service';
import { BaseSimulatedStrategy } from './base-simulated.strategy';

@Injectable()
export class EcpStrategy extends BaseSimulatedStrategy {
  constructor(usersService: UsersService) {
    super('ecp', usersService);
  }
}
