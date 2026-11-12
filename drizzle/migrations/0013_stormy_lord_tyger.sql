ALTER TABLE "cbdb_certification_manuals" ADD COLUMN "draft_title" text DEFAULT 'Manual de uso del sello de certificación' NOT NULL;--> statement-breakpoint
ALTER TABLE "cbdb_certification_manuals" ADD COLUMN "draft_code" text DEFAULT 'CBDB-MUS-001' NOT NULL;--> statement-breakpoint
ALTER TABLE "cbdb_certification_manuals" ADD COLUMN "draft_version" text DEFAULT '1.0' NOT NULL;--> statement-breakpoint
ALTER TABLE "cbdb_certification_manuals" ADD COLUMN "draft_status" text DEFAULT 'Aprobado' NOT NULL;--> statement-breakpoint
ALTER TABLE "cbdb_certification_manuals" ADD COLUMN "draft_sections" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "cbdb_certification_manuals" ADD COLUMN "draft_content_updated_by" text;--> statement-breakpoint
ALTER TABLE "cbdb_certification_manuals" ADD COLUMN "draft_content_updated_at" text;--> statement-breakpoint
ALTER TABLE "cbdb_certification_manuals" ADD COLUMN "published_title" text;--> statement-breakpoint
ALTER TABLE "cbdb_certification_manuals" ADD COLUMN "published_code" text;--> statement-breakpoint
ALTER TABLE "cbdb_certification_manuals" ADD COLUMN "published_version" text;--> statement-breakpoint
ALTER TABLE "cbdb_certification_manuals" ADD COLUMN "published_status" text;--> statement-breakpoint
ALTER TABLE "cbdb_certification_manuals" ADD COLUMN "published_sections" jsonb;