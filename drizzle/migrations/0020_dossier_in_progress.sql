ALTER TABLE "cbdb_certification_dossiers" ALTER COLUMN "status" SET DEFAULT 'en_curso';--> statement-breakpoint
UPDATE "cbdb_certification_dossiers" SET "status" = 'en_curso' WHERE "status" = 'borrador';--> statement-breakpoint
ALTER TABLE "cbdb_certification_dossiers" ADD CONSTRAINT "cbdb_certification_dossiers_no_draft_check" CHECK ("cbdb_certification_dossiers"."status" <> 'borrador');
