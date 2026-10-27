import { sql } from "drizzle-orm";
import { boolean, index, integer, pgTable, text, uniqueIndex } from "drizzle-orm/pg-core";

export const organizations = pgTable(
  "cbdb_certification_organizations",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    sector: text("sector"),
    ownerEmail: text("owner_email").notNull(),
    annualRevenue: text("annual_revenue"),
    revenueVerified: boolean("revenue_verified").notNull().default(false),
    status: text("status").notNull().default("borrador"),
    createdAt: text("created_at").notNull().default(sql`now()`),
    updatedAt: text("updated_at").notNull().default(sql`now()`),
  },
  (table) => [uniqueIndex("cbdb_certification_cbdb_certification_organizations_owner_email_unique").on(table.ownerEmail)],
);

export const requirements = pgTable(
  "cbdb_certification_requirements",
  {
    id: text("id").primaryKey(),
    code: text("code").notNull(),
    area: text("area").notNull(),
    title: text("title").notNull(),
    instructions: text("instructions").notNull(),
    requestedEvidence: text("requested_evidence").notNull(),
    requirementType: text("requirement_type").notNull().default("obligatorio"),
    applicability: text("applicability").notNull().default("Aplicable según la actividad y las respuestas de la organización"),
    bitaReference: text("bita_reference"),
    acceptedFormats: text("accepted_formats").notNull().default("PDF, DOCX, XLSX, JPG, PNG"),
    maxFileSizeMb: integer("max_file_size_mb").notNull().default(20),
    maxFiles: integer("max_files").notNull().default(5),
    period: text("period"),
    acceptanceCriteria: text("acceptance_criteria").notNull().default("Documento legible, vigente cuando corresponda y coherente con la información declarada"),
    reviewerRole: text("reviewer_role").notNull().default("evaluador"),
    active: boolean("active").notNull().default(true),
  },
  (table) => [uniqueIndex("cbdb_cbdb_certification_requirements_code_unique").on(table.code), index("cbdb_cbdb_certification_requirements_area_index").on(table.area)],
);

export const dossiers = pgTable(
  "cbdb_certification_dossiers",
  {
    id: text("id").primaryKey(),
    organizationId: text("organization_id").notNull().references(() => organizations.id),
    status: text("status").notNull().default("borrador"),
    applicationPaymentStatus: text("application_payment_status").notNull().default("no_habilitado"),
    certificationPaymentStatus: text("certification_payment_status").notNull().default("no_habilitado"),
    createdAt: text("created_at").notNull().default(sql`now()`),
    updatedAt: text("updated_at").notNull().default(sql`now()`),
  },
  (table) => [uniqueIndex("cbdb_cbdb_certification_dossiers_organization_unique").on(table.organizationId)],
);
