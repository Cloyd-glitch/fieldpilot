CREATE TABLE "ai_usage" (
	"business_id" uuid NOT NULL,
	"month" text NOT NULL,
	"count" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "ai_usage_business_id_month_pk" PRIMARY KEY("business_id","month")
);
--> statement-breakpoint
ALTER TABLE "bookings" ADD COLUMN "service_type" text;--> statement-breakpoint
ALTER TABLE "bookings" ADD COLUMN "units" integer;--> statement-breakpoint
ALTER TABLE "bookings" ADD COLUMN "service_address" text;--> statement-breakpoint
ALTER TABLE "ai_usage" ADD CONSTRAINT "ai_usage_business_id_businesses_id_fk" FOREIGN KEY ("business_id") REFERENCES "public"."businesses"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE ai_usage ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE ai_usage FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON ai_usage
  USING (business_id = nullif(current_setting('app.business_id', true), '')::uuid)
  WITH CHECK (business_id = nullif(current_setting('app.business_id', true), '')::uuid);
--> statement-breakpoint
ALTER TABLE bookings ADD CONSTRAINT booking_service_type_check
  CHECK (service_type IS NULL OR service_type IN ('cleaning', 'repair', 'installation'));
--> statement-breakpoint
ALTER TABLE bookings ADD CONSTRAINT booking_units_check CHECK (units IS NULL OR units BETWEEN 1 AND 20);
--> statement-breakpoint
ALTER TABLE ai_usage ADD CONSTRAINT ai_usage_count_check CHECK (count >= 0);
