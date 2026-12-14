CREATE TABLE "cbdb_dossier_evidence_reviews" (
	"dossier_id" text NOT NULL,
	"requirement_id" text NOT NULL,
	"round" integer DEFAULT 0 NOT NULL,
	"status" text NOT NULL,
	"note" text,
	CONSTRAINT "cbdb_dossier_evidence_reviews_dossier_id_requirement_id_pk" PRIMARY KEY("dossier_id","requirement_id"),
	CONSTRAINT "cbdb_dossier_evidence_reviews_status_check" CHECK ("cbdb_dossier_evidence_reviews"."status" in ('cargado', 'en_revision', 'correcciones', 'aprobado'))
);
--> statement-breakpoint
ALTER TABLE "cbdb_dossier_evidence_reviews" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "cbdb_dossier_evidence" ADD COLUMN "round" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "cbdb_dossier_evidence_reviews" ADD CONSTRAINT "cbdb_dossier_evidence_reviews_assignment_fk" FOREIGN KEY ("dossier_id","requirement_id") REFERENCES "public"."cbdb_certification_dossier_requirements"("dossier_id","requirement_id") ON DELETE cascade ON UPDATE no action;