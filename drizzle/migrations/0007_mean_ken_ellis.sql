ALTER TABLE "cbdb_certification_organizations" ADD COLUMN "has_rif" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "cbdb_certification_organizations" ADD COLUMN "rif" text;
