import { Injectable, Logger, Module, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { BullModule, InjectQueue, Processor, WorkerHost } from '@nestjs/bullmq';
import { Job, Queue } from 'bullmq';
import { NotificationDelivery } from './notification-delivery.service.js';
import { NotificationService } from './notification.service.js';
import { NotificationSettingsController } from './settings.controller.js';

const enabled = process.env.JOBS_ENABLED === 'true';
const queueName = 'fieldpilot-notifications';

function redisConnection() {
  const url = new URL(process.env.REDIS_URL ?? 'redis://localhost:6379');
  if (!['redis:', 'rediss:'].includes(url.protocol)) throw new Error('Invalid REDIS_URL');
  return {
    host: url.hostname, port: Number(url.port || 6379),
    username: url.username ? decodeURIComponent(url.username) : undefined,
    password: url.password ? decodeURIComponent(url.password) : undefined,
    db: Number(url.pathname.slice(1) || 0),
    ...(url.protocol === 'rediss:' ? { tls: {} } : {}),
  };
}

@Processor(queueName)
class NotificationWorker extends WorkerHost {
  constructor(private readonly notifications: NotificationService) { super(); }
  async process(job: Job<{ businessId: string; key: string }>) {
    if (job.name === 'overdue-scan') {
      await this.notifications.reconcile(new Date(), undefined, true);
      return;
    }
    await this.notifications.deliver(job.data.businessId, job.data.key);
  }
}

@Injectable()
class NotificationScheduler implements OnModuleInit, OnModuleDestroy {
  private timer?: ReturnType<typeof setInterval>;
  private running = false;
  private initialScan = true;
  private readonly logger = new Logger(NotificationScheduler.name);
  constructor(@InjectQueue(queueName) private readonly queue: Queue,
    private readonly notifications: NotificationService) {}

  onModuleInit() {
    void this.tick();
    this.timer = setInterval(() => void this.tick(), 60_000);
    this.timer.unref();
  }
  onModuleDestroy() { if (this.timer) clearInterval(this.timer); }
  private async tick() {
    if (this.running) return;
    this.running = true;
    try {
      await this.queue.upsertJobScheduler('daily-overdue', { pattern: '0 0 * * *', tz: 'Asia/Manila' }, {
        name: 'overdue-scan', data: { businessId: '', key: '' },
      });
      const pending = await this.notifications.reconcile(new Date(), undefined, this.initialScan);
      this.initialScan = false;
      for (const job of pending) {
        await this.queue.add('deliver', { businessId: job.businessId, key: job.key }, {
          jobId: job.key, delay: Math.max(0, job.dueAt.getTime() - Date.now()) + 100,
          attempts: 3, backoff: { type: 'exponential', delay: 1000 },
        });
      }
    } catch { this.logger.warn('Notification reconciliation failed; it will retry.'); }
    finally { this.running = false; }
  }
}

@Module({
  imports: enabled ? [
    BullModule.forRoot({ connection: redisConnection() }),
    BullModule.registerQueue({ name: queueName }),
  ] : [],
  controllers: [NotificationSettingsController],
  providers: [NotificationDelivery, NotificationService, ...(enabled ? [NotificationScheduler, NotificationWorker] : [])],
})
export class JobsModule {}
