import { randomBytes } from 'crypto';
import { Injectable, OnModuleInit } from '@nestjs/common';
import * as argon2 from 'argon2';
import { ARGON2_PARAMS } from './auth.constants';

@Injectable()
export class PasswordHasherService implements OnModuleInit {
  private dummyHash: string;

  async onModuleInit(): Promise<void> {
    this.dummyHash = await this.hash(randomBytes(32).toString('hex'));
  }

  hash(plain: string): Promise<string> {
    return argon2.hash(plain, { type: argon2.argon2id, ...ARGON2_PARAMS });
  }

  verify(hash: string, plain: string): Promise<boolean> {
    return argon2.verify(hash, plain);
  }

  /**
   * Spends the time of a real verification, so that a login with an unknown
   * email cannot be told apart by its duration. Always false.
   */
  async verifyDummy(plain: string): Promise<false> {
    await this.verify(this.dummyHash, plain);
    return false;
  }
}
