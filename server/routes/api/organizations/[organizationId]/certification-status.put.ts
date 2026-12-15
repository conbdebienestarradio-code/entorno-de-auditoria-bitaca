import { and, eq, isNull, ne, or } from "drizzle-orm";
import { createError, defineEventHandler, getRouterParam, readBody, setResponseHeader } from "h3";

import { emptyDirectoryProfile, type PublishedDirectoryProfile } from "../../../../../app/lib/directory-profile";
import { getDb, schema } from "../../../../db";
import { requirePaymentActor } from "../../../../payment-access";

export default defineEventHandler(async (event) => {
  setResponseHeader(event, "Cache-Control", "private, no-store");
  const { email, roles } = await requirePaymentActor(event, true);
  const isAdmin = roles.includes("admin");
  if (!isAdmin && !roles.includes("auditor")) throw createError({ statusCode: 403, statusMessage: "Solo Auditoría o Administración pueden certificar y publicar fichas." });

  const organizationId = getRouterParam(event, "organizationId");
  if (!organizationId) throw createError({ statusCode: 400, statusMessage: "Falta la organización." });

  const body = await readBody(event) as { approved?: unknown } | null;
  const approved = body?.approved;
  if (typeof approved !== "boolean") throw createError({ statusCode: 400, statusMessage: "La decisión de certificación no es válida." });
  if (!approved && !isAdmin) throw createError({ statusCode: 403, statusMessage: "Solo Administración puede revocar la certificación." });

  const { organizations, dossiers, bitaReports, dossierRequirements, requirements, dossierEvidenceReviews: reviews, directoryProfiles: profiles } = schema;
  return getDb().transaction(async (tx) => {
    const [organization] = await tx.select({ name: organizations.name, sector: organizations.sector, entityType: organizations.entityType, certificationStatus: organizations.certificationStatus, certificationApprovedAt: organizations.certificationApprovedAt }).from(organizations).where(eq(organizations.id, organizationId)).for("update");
    if (!organization) throw createError({ statusCode: 404, statusMessage: "No se encontró la organización." });
    const now = new Date().toISOString();

    if (approved) {
      const { entityType } = organization;
      if (entityType !== "empresa" && entityType !== "emprendimiento") throw createError({ statusCode: 409, statusMessage: "Completa el tipo de organización antes de aprobar la certificación." });
      const [dossier] = await tx.select({ id: dossiers.id, paymentStatus: dossiers.certificationPaymentStatus }).from(dossiers).where(eq(dossiers.organizationId, organizationId));
      if (dossier?.paymentStatus !== "validado") throw createError({ statusCode: 409, statusMessage: "El pago del arancel de certificación debe estar validado." });
      const [report] = await tx.select({ score: bitaReports.finalScore }).from(bitaReports).where(and(eq(bitaReports.organizationId, organizationId), eq(bitaReports.scoreStatus, "validado")));
      if (report?.score == null) throw createError({ statusCode: 409, statusMessage: "Valida el puntaje final de Auditoría antes de certificar." });
      const [pending] = await tx.select({ id: dossierRequirements.requirementId }).from(dossierRequirements)
        .innerJoin(requirements, and(eq(requirements.id, dossierRequirements.requirementId), eq(requirements.active, true)))
        .leftJoin(reviews, and(eq(reviews.dossierId, dossierRequirements.dossierId), eq(reviews.requirementId, dossierRequirements.requirementId)))
        .where(and(eq(dossierRequirements.dossierId, dossier.id), eq(dossierRequirements.required, true), or(isNull(reviews.status), ne(reviews.status, "aprobado")))).limit(1);
      if (pending) throw createError({ statusCode: 409, statusMessage: "Aprueba los requisitos pendientes antes de certificar." });

      const [profile] = await tx.select({ draft: profiles.draft }).from(profiles).where(eq(profiles.organizationId, organizationId)).for("update");
      const draft = profile?.draft ?? emptyDirectoryProfile;
      const published: PublishedDirectoryProfile = { ...draft, name: organization.name, sector: organization.sector, entityType, score: report.score };
      await tx.insert(profiles).values({ organizationId, draft, published }).onConflictDoUpdate({ target: profiles.organizationId, set: { published } });
    } else {
      await tx.update(profiles).set({ published: null }).where(eq(profiles.organizationId, organizationId));
    }

    const certificationStatus = approved ? "aprobada" : organization.certificationStatus === "pendiente" ? "pendiente" : "revocada";
    const isNewApproval = approved && (organization.certificationStatus !== "aprobada" || !organization.certificationApprovedAt);
    const [updated] = await tx.update(organizations).set({
      certificationStatus,
      ...(isNewApproval ? { certificationApprovedAt: now, certificationApprovedBy: email } : {}),
      updatedAt: now,
    }).where(eq(organizations.id, organizationId)).returning({ certificationStatus: organizations.certificationStatus, certificationApprovedAt: organizations.certificationApprovedAt });
    return updated;
  });
});
