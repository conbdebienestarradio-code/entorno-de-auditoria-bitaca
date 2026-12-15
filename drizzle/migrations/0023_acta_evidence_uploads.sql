CREATE TABLE "cbdb_dossier_evidence_uploads" (
  "dossier_id" text NOT NULL,
  "requirement_id" text NOT NULL,
  "account_id" text NOT NULL,
  "upload_id" text NOT NULL,
  "round" integer NOT NULL,
  "file_name" text NOT NULL,
  "file_size" integer NOT NULL,
  "next_part" integer NOT NULL,
  "file_base64" text NOT NULL,
  "expires_at" text NOT NULL,
  PRIMARY KEY ("dossier_id", "requirement_id", "account_id"),
  CONSTRAINT "cbdb_dossier_evidence_uploads_assignment_fk" FOREIGN KEY ("dossier_id", "requirement_id") REFERENCES "cbdb_certification_dossier_requirements" ("dossier_id", "requirement_id") ON DELETE CASCADE
);
--> statement-breakpoint
ALTER TABLE "cbdb_dossier_evidence_uploads" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
UPDATE "cbdb_certification_requirements" SET "max_file_size_mb" = 25 WHERE "id" = 'gob-08' AND "max_file_size_mb" < 25;
