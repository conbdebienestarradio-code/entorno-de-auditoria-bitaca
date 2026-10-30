CREATE TABLE "cbdb_rif_documents" (
	"id" text PRIMARY KEY NOT NULL,
	"organization_id" text NOT NULL,
	"file_name" text NOT NULL,
	"pdf_base64" text NOT NULL,
	"uploaded_by" text NOT NULL,
	"uploaded_at" text DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "cbdb_rif_documents" ADD CONSTRAINT "cbdb_rif_documents_organization_id_cbdb_certification_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."cbdb_certification_organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "cbdb_rif_documents_organization_unique" ON "cbdb_rif_documents" USING btree ("organization_id");