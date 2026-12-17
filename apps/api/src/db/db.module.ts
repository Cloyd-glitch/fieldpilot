import { Global, Module, type OnModuleDestroy } from '@nestjs/common';
import { pool } from '@fieldpilot/db';

@Global()
@Module({})
export class DbModule implements OnModuleDestroy {
  async onModuleDestroy(): Promise<void> {
    await pool.end();
  }
}
