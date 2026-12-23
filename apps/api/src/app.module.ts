import { Module } from '@nestjs/common';
import { ThrottlerModule } from '@nestjs/throttler';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { AuthModule } from './auth/auth.module.js';
import { BookingsModule } from './bookings/bookings.module.js';
import { CustomersModule } from './customers/customers.module.js';
import { DbModule } from './db/db.module.js';
import { StaffModule } from './staff/staff.module.js';
import { LiveModule } from './live/live.module.js';
import { AiModule } from './ai/ai.module.js';
import { FinanceModule } from './finance/finance.module.js';
import { JobsModule } from './notifications/jobs.module.js';
import { PublicApiModule } from './public-api/public-api.module.js';

@Module({
  imports: [
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: 100 }]),
    DbModule,
    AuthModule,
    StaffModule,
    CustomersModule,
    BookingsModule,
    LiveModule,
    AiModule,
    FinanceModule,
    JobsModule,
    PublicApiModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
