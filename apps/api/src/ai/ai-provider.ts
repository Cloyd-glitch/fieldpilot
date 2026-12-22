export interface ExtractionContext {
  now: Date;
  timeZone: string;
}

/** Providers return untrusted data. The service validates it before displaying it. */
export interface AiProvider {
  extract(message: string, context: ExtractionContext): Promise<unknown>;
}

export const AI_PROVIDER = Symbol('AI_PROVIDER');
