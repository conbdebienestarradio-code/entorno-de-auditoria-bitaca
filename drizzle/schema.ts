import { sql } from "drizzle-orm";
import { boolean, check, foreignKey, index, integer, jsonb, pgTable, primaryKey, text, uniqueIndex } from "drizzle-orm/pg-core";

import type { DirectoryProfile, PublishedDirectoryProfile } from "../app/lib/directory-profile";

export const organizations = pgTable(
  "cbdb_certification_organizations",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    sector: text("sector"),
    entityType: text("entity_type"),
    hasRif: boolean("has_rif"),
    rif: text("rif"),
    ownerEmail: text("owner_email").notNull(),
    workerCount: integer("worker_count"),
    annualRevenue: text("annual_revenue"),
    registrationDetailsCompleted: boolean("registration_details_completed").notNull().default(false),
    revenueVerified: boolean("revenue_verified").notNull().default(false),
    status: text("status").notNull().default("borrador"),
    certificationStatus: text("certification_status").notNull().default("pendiente"),
    certificationApprovedAt: text("certification_approved_at"),
    certificationApprovedBy: text("certification_approved_by"),
    createdAt: text("created_at").notNull().default(sql`now()`),
    updatedAt: text("updated_at").notNull().default(sql`now()`),
  },
  (table) => [
    index("cbdb_certification_organizations_owner_email_index").on(table.ownerEmail),
    check("cbdb_certification_organizations_certification_status_check", sql`${table.certificationStatus} in ('pendiente', 'aprobada', 'revocada')`),
  ],
);

export const directoryProfiles = pgTable("cbdb_certification_directory_profiles", {
  organizationId: text("organization_id").primaryKey().references(() => organizations.id, { onDelete: "cascade" }),
  draft: jsonb("draft").$type<DirectoryProfile>().notNull(),
  published: jsonb("published").$type<PublishedDirectoryProfile>(),
}).enableRLS();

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

export type PortalRole = "admin" | "auditor";

export const portalUserRoles = pgTable(
  "cbdb_portal_user_roles",
  {
    authUserId: text("auth_user_id").notNull(),
    userEmail: text("user_email").notNull().default(""),
    role: text("role").$type<PortalRole>().notNull(),
    createdAt: text("created_at").notNull().default(sql`now()`),
  },
  (table) => [
    primaryKey({ columns: [table.authUserId, table.role] }),
    check("cbdb_portal_user_roles_role_check", sql`${table.role} in ('admin', 'auditor')`),
  ],
);

export const dossiers = pgTable(
  "cbdb_certification_dossiers",
  {
    id: text("id").primaryKey(),
    organizationId: text("organization_id").notNull().references(() => organizations.id),
    status: text("status").notNull().default("en_curso"),
    applicationPaymentStatus: text("application_payment_status").notNull().default("no_habilitado"),
    certificationPaymentStatus: text("certification_payment_status").notNull().default("no_habilitado"),
    createdAt: text("created_at").notNull().default(sql`now()`),
    updatedAt: text("updated_at").notNull().default(sql`now()`),
  },
  (table) => [
    uniqueIndex("cbdb_cbdb_certification_dossiers_organization_unique").on(table.organizationId),
    check("cbdb_certification_dossiers_no_draft_check", sql`${table.status} <> 'borrador'`),
  ],
);

export const paymentMailSettings = pgTable(
  "cbdb_payment_mail_settings",
  {
    id: text("id").primaryKey().default("current"),
    recipientEmail: text("recipient_email").notNull().default("Janeth.perez@jorgealvarado.net"),
    senderEmail: text("sender_email").notNull().default(""),
    updatedBy: text("updated_by").notNull().default(""),
    updatedAt: text("updated_at").notNull().default(sql`now()`),
  },
  (table) => [check("cbdb_payment_mail_settings_singleton_check", sql`${table.id} = 'current'`)],
);

export const paymentProofs = pgTable(
  "cbdb_certification_payment_proofs",
  {
    id: text("id").primaryKey(),
    organizationId: text("organization_id").notNull().references(() => organizations.id, { onDelete: "cascade" }),
    dossierId: text("dossier_id").notNull().references(() => dossiers.id, { onDelete: "cascade" }),
    paymentType: text("payment_type").notNull(),
    amount: text("amount").notNull(),
    fileName: text("file_name").notNull(),
    fileContentType: text("file_content_type").notNull(),
    fileBase64: text("file_base64").notNull(),
    status: text("status").notNull().default("pendiente_revision"),
    submittedBy: text("submitted_by").notNull(),
    submittedAt: text("submitted_at").notNull().default(sql`now()`),
    reviewedBy: text("reviewed_by"),
    reviewedAt: text("reviewed_at"),
    reviewNote: text("review_note"),
    notificationStatus: text("notification_status").notNull().default("pendiente"),
    notificationSentAt: text("notification_sent_at"),
  },
  (table) => [
    check("cbdb_certification_payment_proofs_type_check", sql`${table.paymentType} in ('application', 'certification')`),
    check("cbdb_certification_payment_proofs_status_check", sql`${table.status} in ('pendiente_revision', 'validado', 'rechazado')`),
    index("cbdb_certification_payment_proofs_org_index").on(table.organizationId, table.submittedAt),
  ],
);

export const bitaReports = pgTable(
  "cbdb_bita_reports",
  {
    id: text("id").primaryKey(),
    organizationId: text("organization_id").notNull().references(() => organizations.id, { onDelete: "cascade" }),
    fileName: text("file_name").notNull(),
    pdfBase64: text("pdf_base64").notNull(),
    extractedScore: text("extracted_score"),
    finalScore: text("final_score"),
    scoreStatus: text("score_status").notNull().default("pendiente_revision"),
    uploadedBy: text("uploaded_by").notNull(),
    uploadedAt: text("uploaded_at").notNull().default(sql`now()`),
    reviewedBy: text("reviewed_by"),
    reviewedAt: text("reviewed_at"),
  },
  (table) => [uniqueIndex("cbdb_bita_reports_organization_unique").on(table.organizationId)],
);

export const rifDocuments = pgTable(
  "cbdb_rif_documents",
  {
    id: text("id").primaryKey(),
    organizationId: text("organization_id").notNull().references(() => organizations.id, { onDelete: "cascade" }),
    fileName: text("file_name").notNull(),
    pdfBase64: text("pdf_base64").notNull(),
    uploadedBy: text("uploaded_by").notNull(),
    uploadedAt: text("uploaded_at").notNull().default(sql`now()`),
  },
  (table) => [uniqueIndex("cbdb_rif_documents_organization_unique").on(table.organizationId)],
);

export const dossierRequirements = pgTable(
  "cbdb_certification_dossier_requirements",
  {
    dossierId: text("dossier_id").notNull().references(() => dossiers.id, { onDelete: "cascade" }),
    requirementId: text("requirement_id").notNull().references(() => requirements.id, { onDelete: "cascade" }),
    required: boolean("required").notNull().default(false),
    updatedBy: text("updated_by").notNull(),
    updatedAt: text("updated_at").notNull().default(sql`now()`),
  },
  (table) => [
    primaryKey({ columns: [table.dossierId, table.requirementId] }),
    index("cbdb_certification_dossier_requirements_requirement_index").on(table.requirementId),
  ],
);

export const dossierInvitations = pgTable(
  "cbdb_dossier_invitations",
  {
    id: text("id").primaryKey(),
    dossierId: text("dossier_id").notNull().references(() => dossiers.id, { onDelete: "cascade" }),
    email: text("email").notNull(),
    tokenHash: text("token_hash").notNull(),
    expiresAt: text("expires_at").notNull(),
    invitedBy: text("invited_by").notNull(),
    acceptedBy: text("accepted_by"),
  },
  (table) => [uniqueIndex("cbdb_dossier_invitations_email_unique").on(table.dossierId, table.email), uniqueIndex("cbdb_dossier_invitations_token_unique").on(table.tokenHash), index("cbdb_dossier_invitations_member_index").on(table.acceptedBy)],
).enableRLS();

export const dossierEvidenceReviews = pgTable(
  "cbdb_dossier_evidence_reviews",
  {
    dossierId: text("dossier_id").notNull(),
    requirementId: text("requirement_id").notNull(),
    round: integer("round").notNull().default(0),
    status: text("status", { enum: ["cargado", "en_revision", "correcciones", "aprobado"] }).notNull(),
    note: text("note"),
  },
  (table) => [
    primaryKey({ columns: [table.dossierId, table.requirementId] }),
    foreignKey({ columns: [table.dossierId, table.requirementId], foreignColumns: [dossierRequirements.dossierId, dossierRequirements.requirementId], name: "cbdb_dossier_evidence_reviews_assignment_fk" }).onDelete("cascade"),
    check("cbdb_dossier_evidence_reviews_status_check", sql`${table.status} in ('cargado', 'en_revision', 'correcciones', 'aprobado')`),
  ],
).enableRLS();

export const dossierEvidence = pgTable(
  "cbdb_dossier_evidence",
  {
    id: text("id").primaryKey(),
    dossierId: text("dossier_id").notNull(),
    requirementId: text("requirement_id").notNull(),
    round: integer("round").notNull().default(0),
    fileName: text("file_name").notNull(),
    fileBase64: text("file_base64").notNull(),
    uploadedBy: text("uploaded_by").notNull(),
    uploadedAt: text("uploaded_at").notNull().default(sql`now()`),
  },
  (table) => [
    foreignKey({ columns: [table.dossierId, table.requirementId], foreignColumns: [dossierRequirements.dossierId, dossierRequirements.requirementId], name: "cbdb_dossier_evidence_assignment_fk" }).onDelete("cascade"),
    index("cbdb_dossier_evidence_assignment_index").on(table.dossierId, table.requirementId),
  ],
).enableRLS();

export const dossierEvidenceUploads = pgTable(
  "cbdb_dossier_evidence_uploads",
  {
    dossierId: text("dossier_id").notNull(),
    requirementId: text("requirement_id").notNull(),
    accountId: text("account_id").notNull(),
    uploadId: text("upload_id").notNull(),
    round: integer("round").notNull(),
    fileName: text("file_name").notNull(),
    fileSize: integer("file_size").notNull(),
    nextPart: integer("next_part").notNull(),
    fileBase64: text("file_base64").notNull(),
    expiresAt: text("expires_at").notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.dossierId, table.requirementId, table.accountId] }),
    foreignKey({ columns: [table.dossierId, table.requirementId], foreignColumns: [dossierRequirements.dossierId, dossierRequirements.requirementId], name: "cbdb_dossier_evidence_uploads_assignment_fk" }).onDelete("cascade"),
  ],
).enableRLS();

export const dossierComments = pgTable(
  "cbdb_dossier_comments",
  {
    id: text("id").primaryKey(),
    dossierId: text("dossier_id").notNull(),
    requirementId: text("requirement_id").notNull(),
    authorId: text("author_id").notNull(),
    authorRole: text("author_role", { enum: ["empresa", "auditoria"] }).notNull(),
    message: text("message").notNull(),
    fileName: text("file_name"),
    fileBase64: text("file_base64"),
    createdAt: text("created_at").notNull(),
  },
  (table) => [
    foreignKey({ columns: [table.dossierId, table.requirementId], foreignColumns: [dossierRequirements.dossierId, dossierRequirements.requirementId], name: "cbdb_dossier_comments_assignment_fk" }).onDelete("cascade"),
    index("cbdb_dossier_comments_history_idx").on(table.dossierId, table.requirementId, table.createdAt, table.id),
    check("cbdb_dossier_comments_author_role_check", sql`${table.authorRole} in ('empresa', 'auditoria')`),
  ],
).enableRLS();

export const dossierEvidenceNotificationReads = pgTable(
  "cbdb_dossier_evidence_notification_reads",
  {
    authUserId: text("auth_user_id").notNull(),
    evidenceId: text("evidence_id").notNull().references(() => dossierEvidence.id, { onDelete: "cascade" }),
  },
  (table) => [primaryKey({ columns: [table.authUserId, table.evidenceId] }), index("cbdb_dossier_evidence_notification_reads_evidence_index").on(table.evidenceId)],
).enableRLS();

export type CertificationTariffRange = {
  id: string;
  minimumRevenue: number;
  maximumRevenue: number | null;
  applicationFee: number;
  annualCertificationFee: number;
  annualCertificationFeeIsMinimum?: boolean;
};

export const certificationTariffs = pgTable(
  "cbdb_certification_tariffs",
  {
    id: text("id").primaryKey(),
    draftCurrency: text("draft_currency").notNull().default(""),
    draftRanges: jsonb("draft_ranges").$type<CertificationTariffRange[]>().notNull().default(sql`'[]'::jsonb`),
    publishedCurrency: text("published_currency"),
    publishedRanges: jsonb("published_ranges").$type<CertificationTariffRange[]>(),
    publishedAt: text("published_at"),
    updatedBy: text("updated_by").notNull(),
  },
  (table) => [
    check("cbdb_certification_tariffs_singleton_check", sql`${table.id} = 'current'`),
    check("cbdb_certification_tariffs_published_fixed_check", sql`NOT (${table.publishedRanges} @> '[{"annualCertificationFeeIsMinimum":true}]'::jsonb)`),
  ],
);

export type CertificationManualSection = { id: string; title: string; body: string };

export const certificationManuals = pgTable(
  "cbdb_certification_manuals",
  {
    id: text("id").primaryKey(),
    draftFileName: text("draft_file_name"),
    draftPdfBase64: text("draft_pdf_base64"),
    draftUploadedBy: text("draft_uploaded_by"),
    draftUploadedAt: text("draft_uploaded_at"),
    draftTitle: text("draft_title").notNull().default("Manual de uso del sello de certificación"),
    draftCode: text("draft_code").notNull().default("CBDB-MUS-001"),
    draftVersion: text("draft_version").notNull().default("1.0"),
    draftStatus: text("draft_status").notNull().default("Aprobado"),
    draftSections: jsonb("draft_sections").$type<CertificationManualSection[]>().notNull().default(sql`'[]'::jsonb`),
    draftContentUpdatedBy: text("draft_content_updated_by"),
    draftContentUpdatedAt: text("draft_content_updated_at"),
    publishedTitle: text("published_title"),
    publishedCode: text("published_code"),
    publishedVersion: text("published_version"),
    publishedStatus: text("published_status"),
    publishedSections: jsonb("published_sections").$type<CertificationManualSection[]>(),
    publishedFileName: text("published_file_name"),
    publishedPdfBase64: text("published_pdf_base64"),
    publishedBy: text("published_by"),
    publishedAt: text("published_at"),
  },
  (table) => [check("cbdb_certification_manuals_singleton_check", sql`${table.id} = 'current'`)],
);
