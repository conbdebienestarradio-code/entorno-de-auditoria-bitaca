ALTER TABLE "cbdb_portal_user_roles" ALTER COLUMN "role" SET DATA TYPE text;--> statement-breakpoint
ALTER TABLE "cbdb_portal_user_roles" ADD CONSTRAINT "cbdb_portal_user_roles_role_check" CHECK ("cbdb_portal_user_roles"."role" in ('admin', 'auditor'));--> statement-breakpoint
DROP TYPE "public"."cbdb_portal_role";