import { assertBodySize, defineEventHandler, readValidatedBody, setResponseHeader, setResponseStatus } from "h3";
import { and, eq } from "drizzle-orm";
import { z } from "zod";

import { getDb, schema } from "../../db";
import { invitationToken, pendingInvitation, pendingInvitationsForEmail } from "../../dossier-invitations";
import { getSupabaseSession, isSameOriginAuthRequest } from "../../supabase-auth";

export default defineEventHandler(async (event) => {
  setResponseHeader(event, "Cache-Control", "no-store");
  if (!isSameOriginAuthRequest(event)) {
    setResponseStatus(event, 403);
    return { error: "Solicitud no válida." };
  }
  const session = await getSupabaseSession(event);
  if (!session?.emailVerified) {
    setResponseStatus(event, 401);
    return { error: "Inicia sesión con el correo invitado." };
  }
  assertBodySize(event, 2048);
  const input = await readValidatedBody(event, z.union([z.object({ token: invitationToken }), z.object({ invitationId: z.uuid() })]));
  const db = getDb();
  const invites = schema.dossierInvitations;
  const pending = "token" in input
    ? pendingInvitation(input.token, session.email)
    : and(eq(invites.id, input.invitationId), pendingInvitationsForEmail(session.email));
  const [accepted] = await db.update(invites).set({ acceptedBy: session.authUserId })
    .where(pending).returning({ dossierId: invites.dossierId });
  if (!accepted) {
    setResponseStatus(event, 409);
    return { error: "La invitación venció, ya se usó o no corresponde al correo de esta cuenta." };
  }
  const [dossier] = await db.select({ organizationId: schema.dossiers.organizationId }).from(schema.dossiers).where(eq(schema.dossiers.id, accepted.dossierId));
  return { organizationId: dossier.organizationId };
});
