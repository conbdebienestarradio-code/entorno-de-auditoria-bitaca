CREATE TABLE "cbdb_certification_directory_profiles" (
	"organization_id" text PRIMARY KEY NOT NULL,
	"draft" jsonb NOT NULL,
	"published" jsonb
);
--> statement-breakpoint
ALTER TABLE "cbdb_certification_directory_profiles" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "cbdb_certification_directory_profiles" ADD CONSTRAINT "cbdb_certification_directory_profiles_organization_id_cbdb_certification_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."cbdb_certification_organizations"("id") ON DELETE cascade ON UPDATE no action;