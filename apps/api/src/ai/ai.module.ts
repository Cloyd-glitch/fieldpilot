import { Module } from '@nestjs/common';
import { AI_PROVIDER } from './ai-provider.js';
import { AiController } from './ai.controller.js';
import { AiService } from './ai.service.js';
import { MockAiProvider } from './mock-ai.provider.js';
import { createGeminiProvider } from './gemini-ai.provider.js';
import { ServicePricesController } from './service-prices.controller.js';

@Module({
  controllers: [AiController, ServicePricesController],
  providers: [AiService, {
    provide: AI_PROVIDER,
    useFactory: () => {
      const provider = process.env.AI_PROVIDER ?? 'mock';
      if (provider === 'mock') return new MockAiProvider();
      if (provider === 'gemini') return createGeminiProvider();
      throw new Error('Unknown AI_PROVIDER. Choose mock or gemini.');
    },
  }],
})
export class AiModule {}
