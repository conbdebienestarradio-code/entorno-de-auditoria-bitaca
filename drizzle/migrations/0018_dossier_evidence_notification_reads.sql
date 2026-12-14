CREATE TABLE "cbdb_dossier_evidence_notification_reads" (
	"auth_user_id" text NOT NULL,
	"evidence_id" text NOT NULL,
	CONSTRAINT "cbdb_dossier_evidence_notification_reads_auth_user_id_evidence_id_pk" PRIMARY KEY("auth_user_id","evidence_id")
);
--> statement-breakpoint
ALTER TABLE "cbdb_dossier_evidence_notification_reads" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "cbdb_dossier_evidence_notification_reads" ADD CONSTRAINT "cbdb_dossier_evidence_notification_reads_evidence_id_cbdb_dossier_evidence_id_fk" FOREIGN KEY ("evidence_id") REFERENCES "public"."cbdb_dossier_evidence"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "cbdb_dossier_evidence_notification_reads_evidence_index" ON "cbdb_dossier_evidence_notification_reads" USING btree ("evidence_id");