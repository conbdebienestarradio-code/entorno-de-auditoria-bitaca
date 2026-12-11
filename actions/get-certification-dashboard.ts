import { defineAction, fail } from "@agent-native/core/action";
import { getRequestContext } from "@agent-native/core/server/request-context";
import { and, asc, eq } from "drizzle-orm";
import { z } from "zod";

import { getDb, schema } from "../server/db.js";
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
    const [organizationPrivateDetails] = organization
      ? await db.select({ rif: schema.organizations.rif, annualRevenue: schema.organizations.annualRevenue }).from(schema.organizations).where(eq(schema.organizations.id, organization.id)).limit(1)
      : [];
    const [paymentTariffs] = await db.select({ currency: schema.certificationTariffs.publishedCurrency, ranges: schema.certificationTariffs.publishedRanges }).from(schema.certificationTariffs).where(eq(schema.certificationTariffs.id, "current")).limit(1);
    const dossier = organization
      ? (await db.select().from(schema.dossiers).where(eq(schema.dossiers.organizationId, organization.id)).limit(1))[0] ?? null
      : null;
    const [bitaReport] = organization
      ? await db.select({ id: schema.bitaReports.id, fileName: schema.bitaReports.fileName, extractedScore: schema.bitaReports.extractedScore, finalScore: schema.bitaReports.finalScore, scoreStatus: schema.bitaReports.scoreStatus, uploadedAt: schema.bitaReports.uploadedAt, reviewedAt: schema.bitaReports.reviewedAt }).from(schema.bitaReports).where(eq(schema.bitaReports.organizationId, organization.id)).limit(1)
      : [];
    const [rifDocument] = organization
      ? await db.select({ id: schema.rifDocuments.id, fileName: schema.rifDocuments.fileName, uploadedAt: schema.rifDocuments.uploadedAt }).from(schema.rifDocuments).where(eq(schema.rifDocuments.organizationId, organization.id)).limit(1)
      : [];
    const allRequirements = await db
      .select({ id: schema.requirements.id, code: schema.requirements.code, area: schema.requirements.area, title: schema.requirements.title, instructions: schema.requirements.instructions, requestedEvidence: schema.requirements.requestedEvidence, requirementType: schema.requirements.requirementType, applicability: schema.requirements.applicability, bitaReference: schema.requirements.bitaReference })
      .from(schema.requirements)
      .where(area ? and(eq(schema.requirements.active, true), eq(schema.requirements.area, area)) : eq(schema.requirements.active, true))
      .orderBy(asc(schema.requirements.area), asc(schema.requirements.code));
    const assignments = dossier
      ? await db.select({ requirementId: schema.dossierRequirements.requirementId, required: schema.dossierRequirements.required, updatedBy: schema.dossierRequirements.updatedBy }).from(schema.dossierRequirements).where(eq(schema.dossierRequirements.dossierId, dossier.id))
      : [];
    const assignedRequirements = new Map(assignments.map(({ requirementId, required }) => [requirementId, required]));
    const roles = await getPortalRoles({ authUserId: context.authUserId, email: context.userEmail });
    const canManageRequirements = roles.includes("admin") || roles.includes("auditor");
    const areaOrder = ["Gobernanza", "Trabajadores", "Clientes", "Comunidad", "Medio Ambiente"];
    const requirements = [...allRequirements]
      .sort((left, right) => areaOrder.indexOf(left.area) - areaOrder.indexOf(right.area) || left.code.localeCompare(right.code, "es", { numeric: true }))
      .map((requirement) => ({ ...requirement, required: assignedRequirements.get(requirement.id) ?? false }))
      .filter((requirement) => canManageRequirements || requirement.required);
    const legacyRequestedCount = canManageRequirements ? assignments.filter(({ requirementId, required, updatedBy }) =>
      required && updatedBy === "system-migration" && allRequirements.some(({ id }) => id === requirementId),
    ).length : 0;
    return { organizations, legacyRequestedCount, organization: organization ? { ...organization, rif: organizationPrivateDetails?.rif ?? null, annualRevenue: organizationPrivateDetails?.annualRevenue ?? null } : null, dossier, requirements, canManageRequirements, bitaReport: bitaReport ?? null, rifDocument: rifDocument ?? null, paymentTariffs: paymentTariffs ?? null };
  },
});
