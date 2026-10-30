CREATE TABLE "cbdb_certification_manuals" (
	"id" text PRIMARY KEY NOT NULL,
	"draft_file_name" text,
	"draft_pdf_base64" text,
	"draft_uploaded_by" text,
	"draft_uploaded_at" text,
	"published_file_name" text,
	"published_pdf_base64" text,
	"published_by" text,
	"published_at" text,
	CONSTRAINT "cbdb_certification_manuals_singleton_check" CHECK ("cbdb_certification_manuals"."id" = 'current')
);
