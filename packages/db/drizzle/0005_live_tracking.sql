CREATE TABLE "booking_locations" (
	"booking_id" uuid PRIMARY KEY NOT NULL,
	"business_id" uuid NOT NULL,
	"latitude" double precision NOT NULL,
	"longitude" double precision NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "tracking_links" (
	"booking_id" uuid PRIMARY KEY NOT NULL,
	"business_id" uuid NOT NULL,
	"token_hash" text NOT NULL,
	CONSTRAINT "tracking_links_token_hash_unique" UNIQUE("token_hash")
);
--> statement-breakpoint
ALTER TABLE "booking_locations" ADD CONSTRAINT "booking_locations_booking_fk" FOREIGN KEY ("business_id","booking_id") REFERENCES "public"."bookings"("business_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tracking_links" ADD CONSTRAINT "tracking_links_booking_fk" FOREIGN KEY ("business_id","booking_id") REFERENCES "public"."bookings"("business_id","id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE booking_locations ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE booking_locations FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON booking_locations
  USING (business_id = nullif(current_setting('app.business_id', true), '')::uuid)
  WITH CHECK (business_id = nullif(current_setting('app.business_id', true), '')::uuid);
--> statement-breakpoint
CREATE FUNCTION clear_departed_booking_location() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.status <> 'en_route' THEN
    DELETE FROM booking_locations WHERE business_id = NEW.business_id AND booking_id = NEW.id;
  END IF;
  RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER clear_departed_booking_location
  AFTER UPDATE OF status ON bookings FOR EACH ROW
  EXECUTE FUNCTION clear_departed_booking_location();
--> statement-breakpoint
ALTER TABLE tracking_links ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE tracking_links FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON tracking_links
  USING (business_id = nullif(current_setting('app.business_id', true), '')::uuid)
  WITH CHECK (business_id = nullif(current_setting('app.business_id', true), '')::uuid);
--> statement-breakpoint
-- A secret hash can be resolved before the tenant is known. The migration owner
-- owns this function. Fixed search_path and qualified names prevent substitution.
CREATE FUNCTION public.lookup_tracking_link(hash text)
  RETURNS TABLE (booking_id uuid, business_id uuid, token_hash text)
  LANGUAGE sql SECURITY DEFINER SET search_path = pg_catalog AS $$
    SELECT l.booking_id, l.business_id, l.token_hash
    FROM public.tracking_links AS l WHERE l.token_hash = hash
  $$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION public.lookup_tracking_link(text) FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION public.lookup_tracking_link(text) TO fieldpilot_app;
