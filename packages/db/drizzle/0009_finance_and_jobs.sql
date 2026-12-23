CREATE TABLE "finance_documents" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"business_id" uuid NOT NULL,
	"customer_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"status" text DEFAULT 'draft' NOT NULL,
	"lines" text NOT NULL,
	"discount_bps" integer DEFAULT 0 NOT NULL,
	"total_centavos" integer NOT NULL,
	"currency" text DEFAULT 'php' NOT NULL,
	"due_date" text,
	"payment_intent_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "finance_documents_payment_intent_id_unique" UNIQUE("payment_intent_id"),
	CONSTRAINT "finance_documents_business_id_uq" UNIQUE("business_id","id")
);
--> statement-breakpoint
CREATE TABLE "notification_jobs" (
	"business_id" uuid NOT NULL,
	"key" text NOT NULL,
	"kind" text NOT NULL,
	"subject_id" uuid NOT NULL,
	"version" integer DEFAULT 0 NOT NULL,
	"due_at" timestamp with time zone NOT NULL,
	"state" text DEFAULT 'pending' NOT NULL,
	"sent_at" timestamp with time zone,
	CONSTRAINT "notification_jobs_business_id_key_pk" PRIMARY KEY("business_id","key")
);
--> statement-breakpoint
CREATE TABLE "notification_settings" (
	"business_id" uuid PRIMARY KEY NOT NULL,
	"telegram_chat_id" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "payment_events" (
	"business_id" uuid NOT NULL,
	"event_id" text NOT NULL,
	"invoice_id" uuid NOT NULL,
	CONSTRAINT "payment_events_business_id_event_id_pk" PRIMARY KEY("business_id","event_id")
);
--> statement-breakpoint
CREATE TABLE "plans" (
	"id" text PRIMARY KEY NOT NULL,
	"technician_limit" integer NOT NULL,
	"monthly_ai_limit" integer NOT NULL
);
--> statement-breakpoint
INSERT INTO plans (id, technician_limit, monthly_ai_limit) VALUES ('free', 10, 100);
--> statement-breakpoint
ALTER TABLE "businesses" ADD COLUMN "plan_id" text DEFAULT 'free' NOT NULL;--> statement-breakpoint
ALTER TABLE "finance_documents" ADD CONSTRAINT "finance_documents_business_id_businesses_id_fk" FOREIGN KEY ("business_id") REFERENCES "public"."businesses"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "finance_documents" ADD CONSTRAINT "finance_documents_customer_fk" FOREIGN KEY ("business_id","customer_id") REFERENCES "public"."customers"("business_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notification_jobs" ADD CONSTRAINT "notification_jobs_business_id_businesses_id_fk" FOREIGN KEY ("business_id") REFERENCES "public"."businesses"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notification_settings" ADD CONSTRAINT "notification_settings_business_id_businesses_id_fk" FOREIGN KEY ("business_id") REFERENCES "public"."businesses"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payment_events" ADD CONSTRAINT "payment_events_business_id_businesses_id_fk" FOREIGN KEY ("business_id") REFERENCES "public"."businesses"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payment_events" ADD CONSTRAINT "payment_events_document_fk" FOREIGN KEY ("business_id","invoice_id") REFERENCES "public"."finance_documents"("business_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "businesses" ADD CONSTRAINT "businesses_plan_id_plans_id_fk" FOREIGN KEY ("plan_id") REFERENCES "public"."plans"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE finance_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE finance_documents FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON finance_documents
  USING (business_id = nullif(current_setting('app.business_id', true), '')::uuid)
  WITH CHECK (business_id = nullif(current_setting('app.business_id', true), '')::uuid);
--> statement-breakpoint
ALTER TABLE payment_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE payment_events FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON payment_events
  USING (business_id = nullif(current_setting('app.business_id', true), '')::uuid)
  WITH CHECK (business_id = nullif(current_setting('app.business_id', true), '')::uuid);
--> statement-breakpoint
ALTER TABLE notification_jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE notification_jobs FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON notification_jobs
  USING (business_id = nullif(current_setting('app.business_id', true), '')::uuid)
  WITH CHECK (business_id = nullif(current_setting('app.business_id', true), '')::uuid);
--> statement-breakpoint
ALTER TABLE notification_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE notification_settings FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON notification_settings
  USING (business_id = nullif(current_setting('app.business_id', true), '')::uuid)
  WITH CHECK (business_id = nullif(current_setting('app.business_id', true), '')::uuid);
--> statement-breakpoint
ALTER TABLE finance_documents ADD CONSTRAINT finance_kind_check CHECK (kind IN ('quote','invoice'));
ALTER TABLE finance_documents ADD CONSTRAINT finance_status_check CHECK (status IN ('draft','sent','paid','void'));
ALTER TABLE finance_documents ADD CONSTRAINT finance_total_check CHECK (total_centavos >= 0 AND discount_bps BETWEEN 0 AND 10000 AND currency = 'php');
ALTER TABLE plans ADD CONSTRAINT plan_limits_check CHECK (technician_limit >= 0 AND monthly_ai_limit >= 0);
ALTER TABLE notification_jobs ADD CONSTRAINT notification_state_check CHECK (state IN ('pending','sending','sent','skipped') AND kind IN ('reminder','overdue'));
