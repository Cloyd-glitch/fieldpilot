#!/usr/bin/env node
import { readFile } from 'node:fs/promises';
import { FieldPilotClient } from '@fieldpilot/sdk';

async function main() {
  const [command, file] = process.argv.slice(2);
  if (!['list', 'create'].includes(command) || (command === 'create' && !file)) {
    console.log('Usage: fieldpilot list | fieldpilot create booking.json');
    return;
  }
  const apiKey = process.env.FIELDPILOT_API_KEY;
  if (!apiKey) throw new Error('Set FIELDPILOT_API_KEY first');
  const client = new FieldPilotClient({ apiKey, baseUrl: process.env.FIELDPILOT_URL ?? 'http://localhost:3001' });
  const result = command === 'list' ? await client.listBookings()
    : await client.createBooking(JSON.parse(await readFile(file, 'utf8')));
  console.log(JSON.stringify(result, null, 2));
}
main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : 'Command failed');
  process.exitCode = 1;
});
