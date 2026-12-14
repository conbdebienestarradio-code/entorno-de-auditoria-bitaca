import { defineAction, fail } from "@agent-native/core/action";
import { getRequestContext } from "@agent-native/core/server/request-context";
import { and, asc, eq, inArray } from "drizzle-orm";
import { z } from "zod";

import { getDb, schema } from "../server/db.js";
import { pendingInvitationsForEmail } from "../server/dossier-invitations.js";
import { getAccessibleOrganizations } from "../server/portal-organizations.js";
import { getPortalRoles } from "../server/portal-roles.js";

export default defineAction({
  description: "Return the signed-in user's organization, dossier, and active certification requirements.",
  schema: z.object({ area: z.string().optional().describe("Optional impact area filter"), organizationId: z.string().uuid().optional() }),
  http: { method: "GET" },
  run: async ({ area, organizationId }) => {
    const context = getRequestContext();
    if (!context?.userEmail) fail("Inicia sesión para consultar el expediente.", { statusCode: 401 });
    const organizations = await getAccessibleOrganizations();
    const organization = organizationId
      ? organizations.find((item) => item.id === organizationId)
      : organizations[0];
    if (organizationId && !organization) fail("No se encontró la organización.", { statusCode: 404 });
    const db = getDb();
    const roles = await getPortalRoles({ authUserId: context.authUserId, email: context.userEmail });
    const canManageRequirements = roles.includes("admin") || roles.includes("auditor");
    const isDossierGuest = Boolean(organization && !canManageRequirements && organization.ownerEmail.toLowerCase() !== context.userEmail.toLowerCase());
    const [organizationPrivateDetails] = organization && !isDossierGuest
      ? await db.select({ rif: schema.organizations.rif, annualRevenue: schema.organizations.annualRevenue }).from(schema.organizations).where(eq(schema.organizations.id, organization.id)).limit(1)
      : [];
    const [paymentTariffs] = await db.select({ currency: schema.certificationTariffs.publishedCurrency, ranges: schema.certificationTariffs.publishedRanges }).from(schema.certificationTariffs).where(eq(schema.certificationTariffs.id, "current")).limit(1);
    const dossier = organization
      ? (await db.select().from(schema.dossiers).where(eq(schema.dossiers.organizationId, organization.id)).limit(1))[0] ?? null
      : null;
    const [bitaReport] = organization && !isDossierGuest
      ? await db.select({ id: schema.bitaReports.id, fileName: schema.bitaReports.fileName, extractedScore: schema.bitaReports.extractedScore, finalScore: schema.bitaReports.finalScore, scoreStatus: schema.bitaReports.scoreStatus, uploadedAt: schema.bitaReports.uploadedAt, reviewedAt: schema.bitaReports.reviewedAt }).from(schema.bitaReports).where(eq(schema.bitaReports.organizationId, organization.id)).limit(1)
      : [];
    const [rifDocument] = organization && !isDossierGuest
      ? await db.select({ id: schema.rifDocuments.id, fileName: schema.rifDocuments.fileName, uploadedAt: schema.rifDocuments.uploadedAt }).from(schema.rifDocuments).where(eq(schema.rifDocuments.organizationId, organization.id)).limit(1)
      : [];
    const allRequirements = await db
      .select({ id: schema.requirements.id, code: schema.requirements.code, area: schema.requirements.area, title: schema.requirements.title, instructions: schema.requirements.instructions, requestedEvidence: schema.requirements.requestedEvidence, requirementType: schema.requirements.requirementType, applicability: schema.requirements.applicability, bitaReference: schema.requirements.bitaReference, acceptedFormats: schema.requirements.acceptedFormats, maxFileSizeMb: schema.requirements.maxFileSizeMb, maxFiles: schema.requirements.maxFiles })
      .from(schema.requirements)
      .where(area ? and(eq(schema.requirements.active, true), eq(schema.requirements.area, area)) : eq(schema.requirements.active, true))
      .orderBy(asc(schema.requirements.area), asc(schema.requirements.code));
    const assignments = dossier
      ? await db.select({ requirementId: schema.dossierRequirements.requirementId, required: schema.dossierRequirements.required, updatedBy: schema.dossierRequirements.updatedBy }).from(schema.dossierRequirements).where(eq(schema.dossierRequirements.dossierId, dossier.id))
      : [];
    const assignedRequirements = new Map(assignments.map((assignment) => [assignment.requirementId, assignment]));
    const areaOrder = ["Gobernanza", "Trabajadores", "Clientes", "Comunidad", "Medio Ambiente"];
    const requirements = [...allRequirements]
      .sort((left, right) => areaOrder.indexOf(left.area) - areaOrder.indexOf(right.area) || left.code.localeCompare(right.code, "es", { numeric: true }))
      .map((requirement) => {
        const assignment = assignedRequirements.get(requirement.id);
        const legacy = assignment?.updatedBy === "system-migration";
        return { ...requirement, legacy, required: Boolean(assignment?.required && !(isDossierGuest && legacy)) };
      })
      .filter((requirement) => canManageRequirements || requirement.required);
    const legacyRequestedCount = canManageRequirements ? assignments.filter(({ requirementId, required, updatedBy }) =>
      required && updatedBy === "system-migration" && allRequirements.some(({ id }) => id === requirementId),
    ).length : 0;
    const requestedIds = requirements.filter(({ required, legacy }) => required && !legacy).map(({ id }) => id);
    const evidence = schema.dossierEvidence;
    const evidenceFiles = dossier && requestedIds.length ? await db.select({ id: evidence.id, requirementId: evidence.requirementId, fileName: evidence.fileName, uploadedAt: evidence.uploadedAt }).from(evidence)
      .where(and(eq(evidence.dossierId, dossier.id), inArray(evidence.requirementId, requestedIds))).orderBy(asc(evidence.uploadedAt)) : [];
    const invites = schema.dossierInvitations;
    const invitations = canManageRequirements && dossier ? await db.select({ email: invites.email, expiresAt: invites.expiresAt, acceptedBy: invites.acceptedBy }).from(invites)
      .where(eq(invites.dossierId, dossier.id)).orderBy(asc(invites.email)) : [];
    const pendingInvitations = context.authUserId
      ? await db.select({ id: invites.id, organizationName: schema.organizations.name }).from(invites)
        .innerJoin(schema.dossiers, eq(invites.dossierId, schema.dossiers.id))
        .innerJoin(schema.organizations, eq(schema.dossiers.organizationId, schema.organizations.id))
        .where(pendingInvitationsForEmail(context.userEmail)).orderBy(asc(schema.organizations.name))
      : [];
    return { organizations: organizations.map(({ id, name }) => ({ id, name })), pendingInvitations, legacyRequestedCount, organization: organization ? {
      ...organization, ownerEmail: isDossierGuest ? "" : organization.ownerEmail, rif: organizationPrivateDetails?.rif ?? null, annualRevenue: organizationPrivateDetails?.annualRevenue ?? null,
    } : null, dossier: dossier && isDossierGuest ? { id: dossier.id, organizationId: dossier.organizationId, status: dossier.status, applicationPaymentStatus: "no_habilitado", certificationPaymentStatus: "no_habilitado" } : dossier, requirements, canManageRequirements, isDossierGuest, evidenceFiles, invitations: invitations.map(({ email, expiresAt, acceptedBy }) => ({ email, expiresAt, accepted: Boolean(acceptedBy) })), bitaReport: bitaReport ?? null, rifDocument: rifDocument ?? null, paymentTariffs: paymentTariffs ?? null };
  },
});
