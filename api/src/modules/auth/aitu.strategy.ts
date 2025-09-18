import { Injectable } from '@nestjs/common';

import { UsersService } from '../users/users.service';
import { BaseSimulatedStrategy } from './base-simulated.strategy';

@Injectable()
export class AituStrategy extends BaseSimulatedStrategy {
  constructor(usersService: UsersService) {
    super('aitu', usersService);
  }
}
