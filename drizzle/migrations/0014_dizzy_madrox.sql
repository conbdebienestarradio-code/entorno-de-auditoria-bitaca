CREATE TABLE "cbdb_payment_mail_settings" (
	"id" text PRIMARY KEY DEFAULT 'current' NOT NULL,
	"recipient_email" text DEFAULT 'Janeth.perez@jorgealvarado.net' NOT NULL,
	"sender_email" text DEFAULT '' NOT NULL,
	"updated_by" text DEFAULT '' NOT NULL,
	"updated_at" text DEFAULT now() NOT NULL,
	CONSTRAINT "cbdb_payment_mail_settings_singleton_check" CHECK ("cbdb_payment_mail_settings"."id" = 'current')
);
--> statement-breakpoint
CREATE TABLE "cbdb_certification_payment_proofs" (
	"id" text PRIMARY KEY NOT NULL,
	"organization_id" text NOT NULL,
	"dossier_id" text NOT NULL,
	"payment_type" text NOT NULL,
	"amount" text NOT NULL,
	"file_name" text NOT NULL,
	"file_content_type" text NOT NULL,
	"file_base64" text NOT NULL,
	"status" text DEFAULT 'pendiente_revision' NOT NULL,
	"submitted_by" text NOT NULL,
	"submitted_at" text DEFAULT now() NOT NULL,
	"reviewed_by" text,
	"reviewed_at" text,
	"review_note" text,
	"notification_status" text DEFAULT 'pendiente' NOT NULL,
	"notification_sent_at" text,
	CONSTRAINT "cbdb_certification_payment_proofs_type_check" CHECK ("cbdb_certification_payment_proofs"."payment_type" in ('application', 'certification')),
	CONSTRAINT "cbdb_certification_payment_proofs_status_check" CHECK ("cbdb_certification_payment_proofs"."status" in ('pendiente_revision', 'validado', 'rechazado'))
);
--> statement-breakpoint
ALTER TABLE "cbdb_certification_payment_proofs" ADD CONSTRAINT "cbdb_certification_payment_proofs_organization_id_cbdb_certification_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."cbdb_certification_organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cbdb_certification_payment_proofs" ADD CONSTRAINT "cbdb_certification_payment_proofs_dossier_id_cbdb_certification_dossiers_id_fk" FOREIGN KEY ("dossier_id") REFERENCES "public"."cbdb_certification_dossiers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "cbdb_certification_payment_proofs_org_index" ON "cbdb_certification_payment_proofs" USING btree ("organization_id","submitted_at");