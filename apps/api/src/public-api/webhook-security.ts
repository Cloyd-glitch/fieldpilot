import { createCipheriv, createDecipheriv, createHmac, randomBytes } from 'node:crypto';
import { lookup } from 'node:dns/promises';
import { BlockList, isIP } from 'node:net';
import http from 'node:http';
import https from 'node:https';

const blocked = new BlockList();
for (const [address, prefix] of [
  ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8],
  ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.0.2.0', 24],
  ['192.168.0.0', 16], ['198.18.0.0', 15], ['198.51.100.0', 24], ['203.0.113.0', 24],
  ['224.0.0.0', 4], ['240.0.0.0', 4],
] as const) blocked.addSubnet(address, prefix, 'ipv4');
const globalV6 = new BlockList();
globalV6.addSubnet('2000::', 3, 'ipv6');
blocked.addSubnet('2001::', 32, 'ipv6');
blocked.addSubnet('2001:db8::', 32, 'ipv6');
blocked.addSubnet('2002::', 16, 'ipv6');

export function isPublicAddress(address: string) {
  const family = isIP(address);
  return family === 4 ? !blocked.check(address, 'ipv4')
    : family === 6 && globalV6.check(address, 'ipv6') && !blocked.check(address, 'ipv6');
}

export function signWebhook(body: string, secret: string, timestamp = Math.floor(Date.now() / 1000)) {
  return 't=' + timestamp + ',v1=' + createHmac('sha256', secret).update(timestamp + '.').update(body).digest('hex');
}

function encryptionKey() {
  const key = Buffer.from(process.env.WEBHOOK_ENCRYPTION_KEY ?? '', 'base64');
  if (key.length !== 32) throw new Error('Configure a 32-byte base64 webhook encryption key');
  return key;
}
export function encryptSecret(secret: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', encryptionKey(), iv);
  const data = Buffer.concat([cipher.update(secret, 'utf8'), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), data]).toString('base64');
}
export function decryptSecret(value: string) {
  const data = Buffer.from(value, 'base64');
  const cipher = createDecipheriv('aes-256-gcm', encryptionKey(), data.subarray(0, 12));
  cipher.setAuthTag(data.subarray(12, 28));
  return Buffer.concat([cipher.update(data.subarray(28)), cipher.final()]).toString('utf8');
}

export async function resolveDestination(raw: string) {
  const url = new URL(raw);
  if (url.username || url.password || url.hash || url.search) throw new Error('Invalid webhook URL');
  const local = process.env.NODE_ENV !== 'production' && process.env.WEBHOOK_ALLOW_LOOPBACK === 'true' &&
    url.hostname === 'localhost' && url.protocol === 'http:';
  if (local) return { url, address: '127.0.0.1' };
  if (url.protocol !== 'https:') throw new Error('HTTPS is required');
  const host = url.hostname.replace(/^\[|\]$/g, '');
  const addresses = isIP(host) ? [{ address: host }] : await lookup(host, { all: true });
  if (!addresses.length || addresses.some((item) => !isPublicAddress(item.address))) throw new Error('Private destination blocked');
  return { url, address: addresses[0].address };
}

export async function sendWebhook(raw: string, body: string, secret: string) {
  const { url, address } = await resolveDestination(raw);
  const transport = url.protocol === 'https:' ? https : http;
  await new Promise<void>((resolve, reject) => {
    // Connect to the checked address. Preserve the original host for TLS and HTTP.
    const request = transport.request({
      hostname: address, port: url.port || undefined, servername: url.hostname,
      method: 'POST', path: url.pathname, timeout: 10000,
      headers: { host: url.host, 'content-type': 'application/json', 'fieldpilot-signature': signWebhook(body, secret) },
    }, (response) => {
      response.resume();
      if (response.statusCode && response.statusCode >= 200 && response.statusCode < 300) resolve();
      else reject(new Error('Webhook delivery failed'));
    });
    request.on('timeout', () => request.destroy(new Error('Webhook timed out')));
    request.on('error', reject);
    request.end(body);
  });
}
