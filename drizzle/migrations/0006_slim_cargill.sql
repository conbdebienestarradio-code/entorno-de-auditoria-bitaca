CREATE TABLE "cbdb_certification_tariffs" (
	"id" text PRIMARY KEY NOT NULL,
	"draft_currency" text DEFAULT '' NOT NULL,
	"draft_ranges" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"published_currency" text,
	"published_ranges" jsonb,
	"published_at" text,
	"updated_by" text NOT NULL,
	CONSTRAINT "cbdb_certification_tariffs_singleton_check" CHECK ("cbdb_certification_tariffs"."id" = 'current')
);
