-- Las inscripciones que ya existen reciben un código al azar antes de volverlo obligatorio.
ALTER TABLE "enrollments" ADD COLUMN "code" text;--> statement-breakpoint
UPDATE "enrollments" SET "code" = md5(random()::text || "id"::text || clock_timestamp()::text) WHERE "code" IS NULL;--> statement-breakpoint
ALTER TABLE "enrollments" ALTER COLUMN "code" SET NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "enrollments_code_uq" ON "enrollments" USING btree ("code");
