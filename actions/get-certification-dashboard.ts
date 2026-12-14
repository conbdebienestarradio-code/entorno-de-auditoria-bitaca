import { defineAction, fail } from "@agent-native/core";
import { getRequestContext } from "@agent-native/core/server/request-context";
import { and, asc, eq, inArray } from "drizzle-orm";
import { z } from "zod";

import { getDb, schema } from "../server/db.js";
import { getPublishedPaymentQuote } from "../server/payment-access.js";
import { getPortalOrganizationAccess, type PortalIdentity } from "../server/portal-organizations.js";

export const certificationDashboardQuery = z.object({ area: z.string().optional().describe("Optional impact area filter"), organizationId: z.string().uuid().optional() });

export async function getCertificationDashboard(identity: PortalIdentity, { area, organizationId }: z.infer<typeof certificationDashboardQuery>) {
  const { organizations, roles } = await getPortalOrganizationAccess(identity);
  const organization = organizationId
    ? organizations.find((item) => item.id === organizationId)
    : organizations[0];
  const db = getDb();
  const canManageRequirements = roles.includes("admin") || roles.includes("auditor");
  const isDossierGuest = Boolean(organization && !canManageRequirements && organization.ownerEmail.toLowerCase() !== identity.email.toLowerCase());
  const [organizationPrivateDetails] = organization
    ? await db.select({ rif: schema.organizations.rif, annualRevenue: schema.organizations.annualRevenue }).from(schema.organizations).where(eq(schema.organizations.id, organization.id)).limit(1)
    : [];
  const paymentQuote = await getPublishedPaymentQuote(organizationPrivateDetails?.annualRevenue ?? null);
  const dossier = organization
    ? (await db.select().from(schema.dossiers).where(eq(schema.dossiers.organizationId, organization.id)).limit(1))[0] ?? null
    : null;
  const [bitaReport] = organization
    ? await db.select({ id: schema.bitaReports.id, fileName: schema.bitaReports.fileName, extractedScore: schema.bitaReports.extractedScore, finalScore: schema.bitaReports.finalScore, scoreStatus: schema.bitaReports.scoreStatus, uploadedAt: schema.bitaReports.uploadedAt, reviewedAt: schema.bitaReports.reviewedAt }).from(schema.bitaReports).where(eq(schema.bitaReports.organizationId, organization.id)).limit(1)
    : [];
  const bitaAuditStatus = bitaReport?.scoreStatus === "validado" ? "validado" : bitaReport ? "pendiente_revision" : null;
  const [rifDocument] = organization
    ? await db.select({ id: schema.rifDocuments.id, fileName: schema.rifDocuments.fileName, uploadedAt: schema.rifDocuments.uploadedAt }).from(schema.rifDocuments).where(eq(schema.rifDocuments.organizationId, organization.id)).limit(1)
    : [];
  const allRequirements = await db
    .select({ id: schema.requirements.id, code: schema.requirements.code, area: schema.requirements.area, title: schema.requirements.title, instructions: schema.requirements.instructions, requestedEvidence: schema.requirements.requestedEvidence, requirementType: schema.requirements.requirementType, applicability: schema.requirements.applicability, bitaReference: schema.requirements.bitaReference, acceptedFormats: schema.requirements.acceptedFormats, maxFileSizeMb: schema.requirements.maxFileSizeMb, maxFiles: schema.requirements.maxFiles })
    .from(schema.requirements)
    .where(area ? and(eq(schema.requirements.active, true), eq(schema.requirements.area, area)) : eq(schema.requirements.active, true))
    .orderBy(asc(schema.requirements.area), asc(schema.requirements.code));
  const { dossierRequirements, dossierEvidenceReviews: reviews } = schema;
  const assignments = dossier
    ? await db.select({ requirementId: dossierRequirements.requirementId, required: dossierRequirements.required, updatedBy: dossierRequirements.updatedBy, evidenceReview: { status: reviews.status, round: reviews.round, note: reviews.note } })
      .from(dossierRequirements)
      .leftJoin(reviews, and(eq(reviews.dossierId, dossierRequirements.dossierId), eq(reviews.requirementId, dossierRequirements.requirementId)))
      .where(eq(dossierRequirements.dossierId, dossier.id))
    : [];
  const assignedRequirements = new Map(assignments.map((assignment) => [assignment.requirementId, assignment]));
  const areaOrder = ["Gobernanza", "Trabajadores", "Clientes", "Comunidad", "Medio Ambiente"];
  const requirements = [...allRequirements]
    .sort((left, right) => areaOrder.indexOf(left.area) - areaOrder.indexOf(right.area) || left.code.localeCompare(right.code, "es", { numeric: true }))
    .map((requirement) => {
      const assignment = assignedRequirements.get(requirement.id);
      const legacy = assignment?.updatedBy === "system-migration";
      return { ...requirement, legacy, required: Boolean(assignment?.required && !(isDossierGuest && legacy)), evidenceReview: assignment?.required && !legacy ? assignment.evidenceReview : null };
    })
    .filter((requirement) => canManageRequirements || requirement.required);
  const legacyRequestedCount = canManageRequirements ? assignments.filter(({ requirementId, required, updatedBy }) =>
    required && updatedBy === "system-migration" && allRequirements.some(({ id }) => id === requirementId),
  ).length : 0;
  const requestedIds = requirements.filter(({ required, legacy }) => required && !legacy).map(({ id }) => id);
  const evidence = schema.dossierEvidence;
  const evidenceFiles = dossier && requestedIds.length ? await db.select({ id: evidence.id, requirementId: evidence.requirementId, fileName: evidence.fileName, round: evidence.round, uploadedAt: evidence.uploadedAt }).from(evidence)
    .where(and(eq(evidence.dossierId, dossier.id), inArray(evidence.requirementId, requestedIds))).orderBy(asc(evidence.uploadedAt)) : [];
  const invites = schema.dossierInvitations;
  const invitations = canManageRequirements && dossier ? await db.select({ email: invites.email, expiresAt: invites.expiresAt, acceptedBy: invites.acceptedBy }).from(invites)
    .where(eq(invites.dossierId, dossier.id)).orderBy(asc(invites.email)) : [];
  return { roles, organizations: organizations.map(({ id, name }) => ({ id, name })), legacyRequestedCount, organization: organization ? {
    ...organization, ownerEmail: isDossierGuest ? "" : organization.ownerEmail, rif: isDossierGuest ? null : organizationPrivateDetails?.rif ?? null, annualRevenue: isDossierGuest ? null : organizationPrivateDetails?.annualRevenue ?? null,
  } : null, dossier: dossier && isDossierGuest ? { id: dossier.id, organizationId: dossier.organizationId, status: dossier.status, applicationPaymentStatus: dossier.applicationPaymentStatus, certificationPaymentStatus: dossier.certificationPaymentStatus } : dossier, requirements, canManageRequirements, isDossierGuest, evidenceFiles, invitations: invitations.map(({ email, expiresAt, acceptedBy }) => ({ email, expiresAt, accepted: Boolean(acceptedBy) })), bitaScore: bitaReport ? { extractedScore: bitaReport.extractedScore } : null, bitaAuditStatus, bitaReport: isDossierGuest ? null : bitaReport ?? null, rifDocument: isDossierGuest ? null : rifDocument ?? null, hasRifDocument: Boolean(rifDocument), paymentQuote };
}

export default defineAction({
  description: "Return the signed-in user's organization, dossier, and active certification requirements.",
  schema: certificationDashboardQuery,
  http: { method: "GET" },
  run: async (query) => {
    const context = getRequestContext();
    if (!context?.userEmail) fail("Inicia sesión para consultar el expediente.", { statusCode: 401 });
    return getCertificationDashboard({ email: context.userEmail, authUserId: context.authUserId }, query);
  },
});
