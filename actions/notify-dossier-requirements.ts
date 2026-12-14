import { defineAction, NoWriteError } from "@agent-native/core/action";
import { getRequestContext } from "@agent-native/core/server/request-context";
import { and, asc, eq } from "drizzle-orm";
import { z } from "zod";

import { getDb, schema } from "../server/db.js";
import { getPaymentMailConfiguration, ResendDeliveryError, ResendKeyUnavailableError, sendAuditRequirementsEmail } from "../server/payment-mail.js";
import { requireAccessibleOrganization } from "../server/portal-organizations.js";
import { getPortalRoles } from "../server/portal-roles.js";

const recipientEmail = z.string().trim().max(254).email();

export default defineAction({
  description: "Email the final list of requested documents for the confirmed certification dossier.",
  uiOnly: true,
  agentTool: false,
  mcpTool: false,
  schema: z.object({
    organizationId: z.string().uuid(),
    dossierId: z.string().uuid(),
    expectedCodes: z.array(z.string().regex(/^[A-Z0-9-]{3,24}$/)).min(1),
    requestId: z.uuid(),
    delivery: z.discriminatedUnion("mode", [
      z.object({ mode: z.literal("primary") }),
      z.object({ mode: z.enum(["alternate", "both"]), email: recipientEmail }),
    ]),
  }),
  run: async ({ organizationId, dossierId, expectedCodes, requestId, delivery }) => {
    const context = getRequestContext();
    if (!context?.userEmail) throw new NoWriteError("Inicia sesión para enviar el aviso.", { statusCode: 401 });
    const roles = await getPortalRoles({ authUserId: context.authUserId, email: context.userEmail });
    if (!roles.includes("auditor") && !roles.includes("admin")) {
      throw new NoWriteError("No tienes permisos para notificar esta auditoría.", { statusCode: 403 });
    }

    const db = getDb();
    const [dossier] = await db.select({ id: schema.dossiers.id }).from(schema.dossiers)
      .where(and(eq(schema.dossiers.id, dossierId), eq(schema.dossiers.organizationId, organizationId))).limit(1);
    if (!dossier) throw new NoWriteError("No se encontró el expediente de la empresa seleccionada.", { statusCode: 404 });
    const organization = await requireAccessibleOrganization(organizationId);
    const recipients: string[] = [];
    if (delivery.mode !== "alternate") {
      const primary = recipientEmail.safeParse(organization.ownerEmail);
      if (!primary.success) throw new NoWriteError("La empresa no tiene un correo principal válido. Elige otro destinatario.", { statusCode: 409 });
      recipients.push(primary.data);
    }
    if (delivery.mode !== "primary" && !recipients.some((email) => email.toLowerCase() === delivery.email.toLowerCase())) {
      recipients.push(delivery.email);
    }

    const catalog = schema.requirements;
    const assignments = schema.dossierRequirements;
    const requirements = await db.select({ code: catalog.code, area: catalog.area, title: catalog.title, requestedEvidence: catalog.requestedEvidence, updatedBy: assignments.updatedBy })
      .from(assignments)
      .innerJoin(catalog, eq(catalog.id, assignments.requirementId))
      .where(and(eq(assignments.dossierId, dossierId), eq(assignments.required, true), eq(catalog.active, true)))
      .orderBy(asc(catalog.area), asc(catalog.code));

    if (requirements.some(({ updatedBy }) => updatedBy === "system-migration")) {
      throw new NoWriteError("Revisa las solicitudes heredadas antes de enviar la lista final.", { statusCode: 409 });
    }
    const confirmed = new Set(expectedCodes);
    if (confirmed.size !== requirements.length || requirements.some(({ code }) => !confirmed.has(code))) {
      throw new NoWriteError("El expediente cambió. Actualiza la lista de requisitos antes de volver a enviarla.", { statusCode: 409 });
    }

    const { senderEmail } = await getPaymentMailConfiguration();
    if (!senderEmail) throw new NoWriteError("Configura el remitente de correo en Administración antes de enviar el aviso.", { statusCode: 409 });
    try {
      await sendAuditRequirementsEmail({
        from: senderEmail,
        to: recipients,
        requestId,
        organizationId,
        organizationName: organization.name,
        requirements: requirements.map(({ code, area, title, requestedEvidence }) => ({ code, area, title, requestedEvidence })),
      });
    } catch (error) {
      if (error instanceof ResendKeyUnavailableError) {
        throw new NoWriteError("No hay una clave API de Resend disponible. Pide a un administrador que la guarde en Administración → Pagos manuales.", { statusCode: 409 });
      }
      if (error instanceof ResendDeliveryError) throw new NoWriteError(error.message, { statusCode: 502 });
      throw new NoWriteError("No se pudo preparar el envío. Vuelve a intentarlo desde Expediente.", { statusCode: 502 });
    }
    return { recipients, notifiedCount: requirements.length };
  },
});
