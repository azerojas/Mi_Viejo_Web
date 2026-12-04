ALTER TYPE "public"."enrollment_status" ADD VALUE 'pending' BEFORE 'confirmed';--> statement-breakpoint
ALTER TABLE "enrollments" ADD COLUMN "amount_cents" integer;--> statement-breakpoint
ALTER TABLE "enrollments" ADD COLUMN "currency" varchar(3);--> statement-breakpoint
ALTER TABLE "enrollments" ADD COLUMN "expires_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "enrollments" ADD COLUMN "payment_provider" varchar(30);--> statement-breakpoint
ALTER TABLE "enrollments" ADD COLUMN "payment_ref" varchar(100);--> statement-breakpoint
ALTER TABLE "enrollments" ADD COLUMN "paid_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "fee_cents" integer;--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "currency" varchar(3) DEFAULT 'BOB' NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "enrollments_payment_ref_uq" ON "enrollments" USING btree ("payment_provider","payment_ref");--> statement-breakpoint
CREATE INDEX "enrollments_pending_idx" ON "enrollments" USING btree ("status","expires_at");--> statement-breakpoint
ALTER TABLE "enrollments" ADD CONSTRAINT "enrollments_amount" CHECK ("enrollments"."amount_cents" IS NULL OR ("enrollments"."amount_cents" > 0 AND "enrollments"."currency" IS NOT NULL));--> statement-breakpoint
ALTER TABLE "events" ADD CONSTRAINT "events_fee" CHECK ("events"."fee_cents" IS NULL OR "events"."fee_cents" > 0);--> statement-breakpoint
ALTER TABLE "events" ADD CONSTRAINT "events_currency" CHECK ("events"."currency" IN ('BOB', 'USD'));