import { existsSync, mkdirSync } from 'node:fs';
import { readFile, writeFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { resolve, sep } from 'node:path';

export const MAX_PHOTO_BYTES = 5 * 1024 * 1024;

export type AllowedImageMime = 'image/jpeg' | 'image/png' | 'image/webp';

export function resolveUploadsRoot(): string {
  if (process.env.UPLOADS_DIR) {
    return resolve(process.env.UPLOADS_DIR);
  }
  const cwd = process.cwd();
  if (existsSync(resolve(cwd, 'pnpm-workspace.yaml'))) {
    return resolve(cwd, 'uploads');
  }
  if (existsSync(resolve(cwd, '../../pnpm-workspace.yaml'))) {
    return resolve(cwd, '../../uploads');
  }
  return resolve(cwd, 'uploads');
}

/**
 * Inspects file magic bytes instead of trusting user-provided extensions or headers.
 */
export function detectImageMimeType(
  buffer: Buffer,
): { mimeType: AllowedImageMime; ext: string } | null {
  if (buffer.length < 12) return null;

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { mimeType: 'image/jpeg', ext: 'jpg' };
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return { mimeType: 'image/png', ext: 'png' };
  }

  // WebP: RIFF....WEBP
  if (
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return { mimeType: 'image/webp', ext: 'webp' };
  }

  return null;
}

function safeBusinessDir(businessId: string): string {
  if (!/^[0-9a-f-]{36}$/i.test(businessId)) {
    throw new Error('Invalid businessId');
  }
  const root = resolveUploadsRoot();
  const dir = resolve(root, businessId);
  if (!dir.startsWith(root + sep)) {
    throw new Error('Invalid upload path');
  }
  mkdirSync(dir, { recursive: true });
  return dir;
}

export async function saveBusinessFile(
  businessId: string,
  ext: string,
  data: Buffer,
): Promise<string> {
  const dir = safeBusinessDir(businessId);
  const fileName = `${randomUUID()}.${ext}`;
  const fullPath = resolve(dir, fileName);
  if (!fullPath.startsWith(dir + sep)) {
    throw new Error('Invalid upload file path');
  }
  await writeFile(fullPath, data);
  return fileName;
}

export async function readBusinessFile(
  businessId: string,
  fileName: string,
): Promise<Buffer | null> {
  const dir = safeBusinessDir(businessId);
  if (!/^[0-9a-f-]{36}\.(jpg|png|webp|json)$/i.test(fileName)) {
    return null;
  }
  const fullPath = resolve(dir, fileName);
  if (!fullPath.startsWith(dir + sep) || !existsSync(fullPath)) {
    return null;
  }
  return readFile(fullPath);
}
