import { Body, Controller, Get, Put, UseGuards } from '@nestjs/common';
import { ServicePricesInput } from '@fieldpilot/shared';
import { servicePrices, withTenant } from '@fieldpilot/db';
import { eq, sql } from 'drizzle-orm';
import { CurrentSession, Roles } from '../auth/auth.decorators.js';
import { RolesGuard } from '../auth/roles.guard.js';
import { SessionGuard } from '../auth/session.guard.js';
import type { SessionContext } from '../auth/session.types.js';

@Controller('service-prices')
@UseGuards(SessionGuard, RolesGuard)
export class ServicePricesController {
  @Get()
  @Roles('owner', 'dispatcher')
  list(@CurrentSession() session: SessionContext) {
    return withTenant(session.businessId, (tx) => tx.select({
      serviceType: servicePrices.serviceType, priceCentavos: servicePrices.priceCentavos,
    }).from(servicePrices).where(eq(servicePrices.businessId, session.businessId)));
  }

  @Put()
  @Roles('owner')
  save(@CurrentSession() session: SessionContext,
    @Body({ schema: ServicePricesInput }) body: ServicePricesInput) {
    return withTenant(session.businessId, async (tx) => {
      await tx.insert(servicePrices).values(body.prices.map((price) => ({
        businessId: session.businessId, ...price,
      }))).onConflictDoUpdate({
        target: [servicePrices.businessId, servicePrices.serviceType],
        set: { priceCentavos: sql`excluded.price_centavos` },
      });
      return { ok: true };
    });
  }
}
