CREATE TABLE "cbdb_certification_dossier_requirements" (
	"dossier_id" text NOT NULL,
	"requirement_id" text NOT NULL,
	"required" boolean DEFAULT false NOT NULL,
	"updated_by" text NOT NULL,
	"updated_at" text DEFAULT now() NOT NULL,
	CONSTRAINT "cbdb_certification_dossier_requirements_dossier_id_requirement_id_pk" PRIMARY KEY("dossier_id","requirement_id")
);
--> statement-breakpoint
DROP INDEX "cbdb_certification_cbdb_certification_organizations_owner_email_unique";--> statement-breakpoint
ALTER TABLE "cbdb_certification_dossier_requirements" ADD CONSTRAINT "cbdb_certification_dossier_requirements_dossier_id_cbdb_certification_dossiers_id_fk" FOREIGN KEY ("dossier_id") REFERENCES "public"."cbdb_certification_dossiers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cbdb_certification_dossier_requirements" ADD CONSTRAINT "cbdb_certification_dossier_requirements_requirement_id_cbdb_certification_requirements_id_fk" FOREIGN KEY ("requirement_id") REFERENCES "public"."cbdb_certification_requirements"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "cbdb_certification_dossier_requirements_requirement_index" ON "cbdb_certification_dossier_requirements" USING btree ("requirement_id");--> statement-breakpoint
CREATE INDEX "cbdb_certification_organizations_owner_email_index" ON "cbdb_certification_organizations" USING btree ("owner_email");--> statement-breakpoint
INSERT INTO "cbdb_certification_dossier_requirements" ("dossier_id", "requirement_id", "required", "updated_by")
SELECT dossier."id", requirement."id", true, 'system-migration'
FROM "cbdb_certification_dossiers" AS dossier
CROSS JOIN "cbdb_certification_requirements" AS requirement
WHERE requirement."active" = true
ON CONFLICT DO NOTHING;
