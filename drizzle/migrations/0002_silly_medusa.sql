CREATE TYPE "public"."cbdb_portal_role" AS ENUM('admin', 'auditor');--> statement-breakpoint
CREATE TABLE "cbdb_portal_user_roles" (
	"auth_user_id" text NOT NULL,
	"role" "cbdb_portal_role" NOT NULL,
	"created_at" text DEFAULT now() NOT NULL,
	CONSTRAINT "cbdb_portal_user_roles_auth_user_id_role_pk" PRIMARY KEY("auth_user_id","role")
);
--> statement-breakpoint
INSERT INTO "cbdb_portal_user_roles" ("auth_user_id", "role") VALUES
  ('16bba808-8a98-4117-abd1-c2bc8aea129c', 'admin'),
  ('16bba808-8a98-4117-abd1-c2bc8aea129c', 'auditor')
ON CONFLICT DO NOTHING;
