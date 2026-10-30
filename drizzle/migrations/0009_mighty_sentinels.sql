ALTER TABLE "cbdb_certification_organizations" ALTER COLUMN "has_rif" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "cbdb_certification_organizations" ALTER COLUMN "has_rif" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "cbdb_certification_organizations" ALTER COLUMN "worker_count" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "cbdb_certification_organizations" ALTER COLUMN "worker_count" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "cbdb_certification_organizations" ADD COLUMN "entity_type" text;--> statement-breakpoint
ALTER TABLE "cbdb_certification_organizations" ADD COLUMN "registration_details_completed" boolean DEFAULT false NOT NULL;--> statement-breakpoint
UPDATE "cbdb_certification_organizations" SET "has_rif" = NULL WHERE "registration_details_completed" = false AND "has_rif" = false;--> statement-breakpoint
UPDATE "cbdb_certification_organizations" SET "worker_count" = NULL WHERE "registration_details_completed" = false AND "worker_count" = 0;
