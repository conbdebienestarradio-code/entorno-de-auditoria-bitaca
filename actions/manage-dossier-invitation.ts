import { randomBytes } from "node:crypto";
import { defineAction, NoWriteError } from "@agent-native/core";
import { getRequestContext } from "@agent-native/core/server/request-context";
import { and, eq, isNull } from "drizzle-orm";
import { z } from "zod";

import { getDb, schema } from "../server/db.js";
import { hashInvitationToken, invitationEmail } from "../server/dossier-invitations.js";
import { getPaymentMailConfiguration, ResendDeliveryError, ResendKeyUnavailableError, sendDossierInvitationEmail } from "../server/payment-mail.js";
import { getPortalRoles } from "../server/portal-roles.js";

export default defineAction({
  description: "Send or revoke an email invitation for the selected certification dossier.",
  uiOnly: true,
  agentTool: false,
  mcpTool: false,
  schema: z.object({ organizationId: z.uuid(), dossierId: z.uuid(), email: invitationEmail, operation: z.enum(["invite", "revoke"]) }),
  run: async ({ organizationId, dossierId, email, operation }) => {
    const actor = getRequestContext();
    if (!actor?.userEmail) throw new NoWriteError("Inicia sesión para gestionar las invitaciones.", { statusCode: 401 });
    const roles = await getPortalRoles({ authUserId: actor.authUserId, email: actor.userEmail });
    if (!roles.includes("auditor") && !roles.includes("admin")) throw new NoWriteError("Solo Auditoría puede gestionar invitaciones.", { statusCode: 403 });

    const db = getDb();
    const [organization] = await db.select({ name: schema.organizations.name, ownerEmail: schema.organizations.ownerEmail })
      .from(schema.dossiers).innerJoin(schema.organizations, eq(schema.organizations.id, schema.dossiers.organizationId))
      .where(and(eq(schema.dossiers.id, dossierId), eq(schema.dossiers.organizationId, organizationId))).limit(1);
    if (!organization) throw new NoWriteError("No se encontró el expediente de la empresa seleccionada.", { statusCode: 404 });

    const invites = schema.dossierInvitations;
    if (operation === "revoke") {
      await db.delete(invites).where(and(eq(invites.dossierId, dossierId), eq(invites.email, email)));
      return { email };
    }
    if (organization.ownerEmail.toLowerCase() === email) throw new NoWriteError("El titular ya tiene acceso a este expediente.", { statusCode: 409 });
    const { senderEmail } = await getPaymentMailConfiguration();
    if (!senderEmail) throw new NoWriteError("Configura el remitente de correo en Administración antes de invitar.", { statusCode: 409 });

    const token = randomBytes(32).toString("hex");
    const tokenHash = hashInvitationToken(token);
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
    const [invite] = await db.insert(invites)
      .values({ id: crypto.randomUUID(), dossierId, email, tokenHash, expiresAt, invitedBy: actor.userEmail })
      .onConflictDoUpdate({ target: [invites.dossierId, invites.email], set: { tokenHash, expiresAt, invitedBy: actor.userEmail }, setWhere: isNull(invites.acceptedBy) })
      .returning({ id: invites.id });
    if (!invite) throw new NoWriteError("Este usuario ya tiene acceso al expediente.", { statusCode: 409 });

    try {
      await sendDossierInvitationEmail({ from: senderEmail, to: email, organizationName: organization.name,
        invitationUrl: `https://entorno-de-control-b-taca.vercel.app/invitacion#token=${token}`, invitationId: tokenHash });
    } catch (error) {
      if (error instanceof ResendKeyUnavailableError) throw new NoWriteError("Pide a un administrador que configure la clave de Resend antes de invitar.", { statusCode: 409 });
      if (error instanceof ResendDeliveryError) throw new NoWriteError(error.message, { statusCode: 502 });
      throw new NoWriteError("No se pudo confirmar el envío de la invitación.", { statusCode: 502 });
    }
    return { email };
  },
});
