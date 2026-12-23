import { describe, expect, it, vi } from 'vitest';
import { createHmac } from 'node:crypto';
import { FieldPilotClient, FieldPilotError, verifyWebhook } from './index.js';

describe('SDK', () => {
  it('sends bearer authentication and booking JSON', async () => {
    const fetcher = vi.fn(async () => Response.json({ id: 'test' }));
    const client = new FieldPilotClient({ baseUrl: 'http://localhost:3001', apiKey: 'test-key', fetch: fetcher });
    const input = { customerId: 'test', startsAt: '2029-01-01T01:00:00Z', endsAt: '2029-01-01T02:00:00Z' };
    expect(await client.createBooking(input)).toEqual({ id: 'test' });
    expect(fetcher).toHaveBeenCalledWith(new URL('http://localhost:3001/v1/bookings'),
      expect.objectContaining({ method: 'POST', body: JSON.stringify(input),
        headers: expect.objectContaining({ authorization: 'Bearer test-key' }) }));
  });
  it('exposes HTTP errors without including the key', async () => {
    const client = new FieldPilotClient({ baseUrl: 'http://localhost:3001', apiKey: 'secret',
      fetch: async () => new Response('', { status: 401 }) });
    await expect(client.listBookings()).rejects.toBeInstanceOf(FieldPilotError);
  });
  it('P8-2 rejects modified bytes and old webhook signatures', () => {
    const body = Buffer.from('{"id":"evt_test"}');
    const timestamp = 1800000000;
    const digest = createHmac('sha256', 'test-secret').update(timestamp + '.').update(body).digest('hex');
    const signature = 't=' + timestamp + ',v1=' + digest;
    expect(verifyWebhook(body, signature, 'test-secret', timestamp * 1000)).toBe(true);
    expect(verifyWebhook(Buffer.from('{"id":"evt_tesu"}'), signature, 'test-secret', timestamp * 1000)).toBe(false);
    expect(verifyWebhook(body, signature, 'test-secret', (timestamp + 301) * 1000)).toBe(false);
  });
});
