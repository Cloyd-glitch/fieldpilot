import { evaluateProvider } from '../dist/ai/evaluate.js';
import { MockAiProvider } from '../dist/ai/mock-ai.provider.js';
import { createGeminiProvider, GEMINI_MODEL } from '../dist/ai/gemini-ai.provider.js';

// Real requests are made only with the explicit --gemini flag and free-tier confirmation.
const real = process.argv.includes('--gemini');
const provider = real ? createGeminiProvider() : new MockAiProvider();
const report = await evaluateProvider(provider);
console.log(JSON.stringify({
  provider: real ? 'gemini' : 'mock', model: real ? GEMINI_MODEL : 'rules',
  evaluatedAt: new Date().toISOString(), ...report,
}, null, 2));
if (report.intentAccuracy < 0.9 || report.inventedFields > 0 || report.invalidResponses > 0) process.exitCode = 1;
