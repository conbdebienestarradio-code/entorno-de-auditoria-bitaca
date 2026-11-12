ALTER TABLE "cbdb_portal_user_roles" ADD COLUMN "user_email" text DEFAULT '' NOT NULL;--> statement-breakpoint
UPDATE "cbdb_portal_user_roles"
SET "user_email" = 'jeffrey.hernandez@jorgealvarado.net'
WHERE "auth_user_id" = '16bba808-8a98-4117-abd1-c2bc8aea129c';
