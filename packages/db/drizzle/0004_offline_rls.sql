ALTER TABLE processed_mutations ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE processed_mutations FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON processed_mutations
  USING (business_id = nullif(current_setting('app.business_id', true), '')::uuid)
  WITH CHECK (business_id = nullif(current_setting('app.business_id', true), '')::uuid);
--> statement-breakpoint
ALTER TABLE booking_attachments ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE booking_attachments FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON booking_attachments
  USING (business_id = nullif(current_setting('app.business_id', true), '')::uuid)
  WITH CHECK (business_id = nullif(current_setting('app.business_id', true), '')::uuid);
