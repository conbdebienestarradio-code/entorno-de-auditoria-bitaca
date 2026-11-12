CREATE TABLE "cbdb_bita_reports" (
	"id" text PRIMARY KEY NOT NULL,
	"organization_id" text NOT NULL,
	"file_name" text NOT NULL,
	"pdf_base64" text NOT NULL,
	"extracted_score" text,
	"final_score" text,
	"score_status" text DEFAULT 'pendiente_revision' NOT NULL,
	"uploaded_by" text NOT NULL,
	"uploaded_at" text DEFAULT now() NOT NULL,
	"reviewed_by" text,
	"reviewed_at" text
);
--> statement-breakpoint
ALTER TABLE "cbdb_bita_reports" ADD CONSTRAINT "cbdb_bita_reports_organization_id_cbdb_certification_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."cbdb_certification_organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "cbdb_bita_reports_organization_unique" ON "cbdb_bita_reports" USING btree ("organization_id");