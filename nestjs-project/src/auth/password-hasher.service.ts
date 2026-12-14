import { Injectable, OnModuleInit } from '@nestjs/common';
import * as argon2 from 'argon2';
import { randomBytes } from 'node:crypto';
import { ARGON2_OPTIONS } from './auth.constants';

@Injectable()
export class PasswordHasherService implements OnModuleInit {
  private dummyHash: string;

  async onModuleInit(): Promise<void> {
    this.dummyHash = await this.hash(randomBytes(32).toString('hex'));
  }

  hash(plain: string): Promise<string> {
    return argon2.hash(plain, ARGON2_OPTIONS);
  }

  verify(hash: string, plain: string): Promise<boolean> {
    return argon2.verify(hash, plain);
  }

  /**
   * Costs the same as `verify` and never matches, so an unknown email takes as
   * long to reject as a wrong password.
   */
  verifyDummy(plain: string): Promise<boolean> {
    return this.verify(this.dummyHash, plain);
  }
}
