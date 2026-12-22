CREATE TABLE "service_prices" (
	"business_id" uuid NOT NULL,
	"service_type" text NOT NULL,
	"price_centavos" integer NOT NULL,
	CONSTRAINT "service_prices_business_id_service_type_pk" PRIMARY KEY("business_id","service_type")
);
--> statement-breakpoint
ALTER TABLE "service_prices" ADD CONSTRAINT "service_prices_business_id_businesses_id_fk" FOREIGN KEY ("business_id") REFERENCES "public"."businesses"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE service_prices ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE service_prices FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON service_prices
  USING (business_id = nullif(current_setting('app.business_id', true), '')::uuid)
  WITH CHECK (business_id = nullif(current_setting('app.business_id', true), '')::uuid);
--> statement-breakpoint
ALTER TABLE service_prices ADD CONSTRAINT service_prices_type_check
  CHECK (service_type IN ('cleaning', 'repair', 'installation'));
--> statement-breakpoint
ALTER TABLE service_prices ADD CONSTRAINT service_prices_amount_check
  CHECK (price_centavos BETWEEN 0 AND 100000000);
