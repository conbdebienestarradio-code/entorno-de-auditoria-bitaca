import { eq } from "drizzle-orm";
import { createError, defineEventHandler, getRouterParam, readBody, setResponseHeader } from "h3";

import { getDb, schema } from "../../../../db";
import { requirePaymentActor } from "../../../../payment-access";

export default defineEventHandler(async (event) => {
  setResponseHeader(event, "Cache-Control", "private, no-store");
  const { email, roles } = await requirePaymentActor(event, true);
  if (!roles.includes("admin")) throw createError({ statusCode: 403, statusMessage: "Solo Administración puede aprobar certificaciones." });

  const organizationId = getRouterParam(event, "organizationId");
  if (!organizationId) throw createError({ statusCode: 400, statusMessage: "Falta la organización." });

  const body = await readBody(event) as { approved?: unknown } | null;
  const approved = body?.approved;
  if (typeof approved !== "boolean") throw createError({ statusCode: 400, statusMessage: "La decisión de certificación no es válida." });

  const db = getDb();
  const [organization] = await db.select({ id: schema.organizations.id, entityType: schema.organizations.entityType, certificationStatus: schema.organizations.certificationStatus }).from(schema.organizations).where(eq(schema.organizations.id, organizationId)).limit(1);
  if (!organization) throw createError({ statusCode: 404, statusMessage: "No se encontró la organización." });
  if (approved && organization.entityType !== "empresa" && organization.entityType !== "emprendimiento") {
    throw createError({ statusCode: 409, statusMessage: "Completa el tipo de organización antes de aprobar la certificación." });
  }

  const certificationStatus = approved ? "aprobada" : organization.certificationStatus === "aprobada" ? "revocada" : "pendiente";
  const certificationApprovedAt = approved ? new Date().toISOString() : undefined;
  const certificationApprovedBy = approved ? email : undefined;
  const [updated] = await db.update(schema.organizations).set({
    certificationStatus,
    ...(certificationApprovedAt ? { certificationApprovedAt, certificationApprovedBy } : {}),
    updatedAt: new Date().toISOString(),
  }).where(eq(schema.organizations.id, organizationId)).returning({ certificationStatus: schema.organizations.certificationStatus, certificationApprovedAt: schema.organizations.certificationApprovedAt });

  return updated;
});
