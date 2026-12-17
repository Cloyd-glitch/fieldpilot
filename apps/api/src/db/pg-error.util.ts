export function getPgErrorCode(error: unknown): string | undefined {
  if (!error || typeof error !== 'object') return undefined;
  const err = error as { code?: unknown; cause?: { code?: unknown } };
  if (typeof err.cause?.code === 'string') return err.cause.code;
  if (typeof err.code === 'string') return err.code;
  return undefined;
}
