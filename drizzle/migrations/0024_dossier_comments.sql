CREATE TABLE "cbdb_dossier_comments" (
  "id" text PRIMARY KEY NOT NULL,
  "dossier_id" text NOT NULL,
  "requirement_id" text NOT NULL,
  "author_id" text NOT NULL,
  "author_role" text NOT NULL,
  "message" text NOT NULL,
  "file_name" text,
  "file_base64" text,
  "created_at" text NOT NULL,
  CONSTRAINT "cbdb_dossier_comments_assignment_fk" FOREIGN KEY ("dossier_id", "requirement_id") REFERENCES "cbdb_certification_dossier_requirements" ("dossier_id", "requirement_id") ON DELETE CASCADE,
  CONSTRAINT "cbdb_dossier_comments_author_role_check" CHECK ("author_role" IN ('empresa', 'auditoria'))
);
--> statement-breakpoint
ALTER TABLE "cbdb_dossier_comments" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE INDEX "cbdb_dossier_comments_history_idx" ON "cbdb_dossier_comments" ("dossier_id", "requirement_id", "created_at", "id");
