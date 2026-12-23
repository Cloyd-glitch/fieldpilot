import { Injectable, ServiceUnavailableException } from '@nestjs/common';

@Injectable()
export class NotificationDelivery {
  async send(chatId: string | undefined, message: string) {
    const mode = process.env.NOTIFICATIONS_MODE ?? 'mock';
    if (mode === 'mock') return;
    if (mode !== 'telegram' || !process.env.TELEGRAM_BOT_TOKEN || !chatId) {
      throw new ServiceUnavailableException('Telegram is not configured');
    }
    const response = await fetch('https://api.telegram.org/bot' + process.env.TELEGRAM_BOT_TOKEN + '/sendMessage', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ chat_id: chatId, text: message }), signal: AbortSignal.timeout(15000),
    });
    const result = await response.json() as { ok?: boolean };
    if (!response.ok || !result.ok) throw new Error('Telegram delivery failed');
  }
}
