CREATE TABLE "cbdb_dossier_evidence" (
	"id" text PRIMARY KEY NOT NULL,
	"dossier_id" text NOT NULL,
	"requirement_id" text NOT NULL,
	"file_name" text NOT NULL,
	"file_base64" text NOT NULL,
	"uploaded_by" text NOT NULL,
	"uploaded_at" text DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "cbdb_dossier_invitations" (
	"id" text PRIMARY KEY NOT NULL,
	"dossier_id" text NOT NULL,
	"email" text NOT NULL,
	"token_hash" text NOT NULL,
	"expires_at" text NOT NULL,
	"invited_by" text NOT NULL,
	"accepted_by" text
);
--> statement-breakpoint
ALTER TABLE "cbdb_dossier_evidence" ADD CONSTRAINT "cbdb_dossier_evidence_assignment_fk" FOREIGN KEY ("dossier_id","requirement_id") REFERENCES "public"."cbdb_certification_dossier_requirements"("dossier_id","requirement_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cbdb_dossier_invitations" ADD CONSTRAINT "cbdb_dossier_invitations_dossier_id_cbdb_certification_dossiers_id_fk" FOREIGN KEY ("dossier_id") REFERENCES "public"."cbdb_certification_dossiers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "cbdb_dossier_evidence_assignment_index" ON "cbdb_dossier_evidence" USING btree ("dossier_id","requirement_id");--> statement-breakpoint
CREATE UNIQUE INDEX "cbdb_dossier_invitations_email_unique" ON "cbdb_dossier_invitations" USING btree ("dossier_id","email");--> statement-breakpoint
CREATE UNIQUE INDEX "cbdb_dossier_invitations_token_unique" ON "cbdb_dossier_invitations" USING btree ("token_hash");--> statement-breakpoint
CREATE INDEX "cbdb_dossier_invitations_member_index" ON "cbdb_dossier_invitations" USING btree ("accepted_by");--> statement-breakpoint
ALTER TABLE "cbdb_dossier_invitations" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "cbdb_dossier_evidence" ENABLE ROW LEVEL SECURITY;
