import { createError, defineEventHandler, getQuery, getRouterParam, setResponseHeader } from "h3";
import { eq } from "drizzle-orm";

import { certificationSealData } from "../../../../seal-masters";
import { getDb, schema } from "../../../../db";
import { requirePaymentActor, requirePaymentOrganizationAccess } from "../../../../payment-access";

export default defineEventHandler(async (event) => {
  setResponseHeader(event, "Cache-Control", "private, no-store");
  setResponseHeader(event, "X-Content-Type-Options", "nosniff");
  setResponseHeader(event, "Cross-Origin-Resource-Policy", "same-origin");

  const { email, roles } = await requirePaymentActor(event);
  const organizationId = getRouterParam(event, "organizationId");
  if (!organizationId) throw createError({ statusCode: 400, statusMessage: "Falta la organización." });

  const variant = getQuery(event).variant;
  if (variant !== "black" && variant !== "white") throw createError({ statusCode: 400, statusMessage: "Selecciona una versión válida del sello." });

  await requirePaymentOrganizationAccess(organizationId, email, roles, "owner");
  const [organization] = await getDb().select({ entityType: schema.organizations.entityType, certificationStatus: schema.organizations.certificationStatus }).from(schema.organizations).where(eq(schema.organizations.id, organizationId)).limit(1);
  if (!organization || organization.certificationStatus !== "aprobada") throw createError({ statusCode: 403, statusMessage: "La descarga solo está disponible para certificaciones aprobadas." });
  if (organization.entityType !== "empresa" && organization.entityType !== "emprendimiento") throw createError({ statusCode: 409, statusMessage: "El tipo de organización no permite seleccionar un sello." });

  const image = Buffer.from(certificationSealData[organization.entityType][variant], "base64");
  const fileName = `sello-${organization.entityType}-con-b-de-bienestar-${variant}.webp`;
  setResponseHeader(event, "Content-Type", "image/webp");
  setResponseHeader(event, "Content-Disposition", `attachment; filename="${fileName}"`);
  setResponseHeader(event, "Content-Length", String(image.byteLength));
  return image;
});
