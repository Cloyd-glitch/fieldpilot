import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

describe('CLI', () => {
  it('shows usage without contacting the API', async () => {
    const { stdout } = await promisify(execFile)(process.execPath, [resolve('dist/cli.js')]);
    expect(stdout).toContain('fieldpilot list');
    expect(stdout).toContain('fieldpilot create booking.json');
  });
  it('requires an API key for requests', async () => {
    const env = { ...process.env };
    delete env.FIELDPILOT_API_KEY;
    await expect(promisify(execFile)(process.execPath, [resolve('dist/cli.js'), 'list'], { env }))
      .rejects.toMatchObject({ stderr: expect.stringContaining('Set FIELDPILOT_API_KEY') });
  });
});
