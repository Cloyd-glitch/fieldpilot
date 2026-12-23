import { createHmac, timingSafeEqual } from 'node:crypto';

/** Verify the original request bytes before parsing JSON. */
export function verifyWebhook(body: Buffer, signature: string, secret: string, now = Date.now()): boolean {
  const match = /^t=(\d{1,12}),v1=([a-f0-9]{64})$/.exec(signature);
  if (!match || !secret) return false;
  const timestamp = Number(match[1]);
  if (Math.abs(Math.floor(now / 1000) - timestamp) > 300) return false;
  const expected = createHmac('sha256', secret).update(match[1] + '.').update(body).digest();
  return timingSafeEqual(expected, Buffer.from(match[2], 'hex'));
}

export interface BookingInput {
  customerId: string;
  technicianId?: string;
  startsAt: string;
  endsAt: string;
  serviceType?: 'cleaning' | 'repair' | 'installation';
  units?: number;
  serviceAddress?: string;
}

export interface Booking {
  id: string;
  businessId: string;
  customerId: string;
  technicianId: string | null;
  status: string;
  startsAt: string;
  endsAt: string;
  version: number;
}

export class FieldPilotError extends Error {
  constructor(public readonly status: number, message: string) { super(message); }
}

export class FieldPilotClient {
  constructor(private readonly options: { baseUrl: string; apiKey: string; fetch?: typeof fetch }) {}

  private async request<T>(method: string, path: string, body?: unknown): Promise<T> {
    const url = new URL(path, this.options.baseUrl);
    const response = await (this.options.fetch ?? fetch)(url, {
      method, headers: { authorization: 'Bearer ' + this.options.apiKey,
        ...(body === undefined ? {} : { 'content-type': 'application/json' }) },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      signal: AbortSignal.timeout(15000),
    });
    if (!response.ok) throw new FieldPilotError(response.status, 'FieldPilot returned HTTP ' + response.status);
    return await response.json() as T;
  }
  listBookings() { return this.request<Booking[]>('GET', '/v1/bookings'); }
  createBooking(input: BookingInput) { return this.request<Booking>('POST', '/v1/bookings', input); }
}
