ALTER TABLE "cbdb_certification_organizations" ADD COLUMN "certification_status" text DEFAULT 'pendiente' NOT NULL;--> statement-breakpoint
ALTER TABLE "cbdb_certification_organizations" ADD COLUMN "certification_approved_at" text;--> statement-breakpoint
ALTER TABLE "cbdb_certification_organizations" ADD COLUMN "certification_approved_by" text;