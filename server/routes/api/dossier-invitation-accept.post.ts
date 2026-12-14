import { eq } from "drizzle-orm";
import { assertBodySize, defineEventHandler, readValidatedBody, setResponseHeader, setResponseStatus } from "h3";
import { z } from "zod";

import { getDb, schema } from "../../db";
import { invitationToken, pendingInvitation } from "../../dossier-invitations";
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
  const { token } = await readValidatedBody(event, z.object({ token: invitationToken }));
  const db = getDb();
  const [accepted] = await db.update(schema.dossierInvitations).set({ acceptedBy: session.authUserId })
    .where(pendingInvitation(token, session.email)).returning({ dossierId: schema.dossierInvitations.dossierId });
  if (!accepted) {
    setResponseStatus(event, 409);
    return { error: "La invitación venció, ya se usó o no corresponde al correo de esta cuenta." };
  }
  const [dossier] = await db.select({ organizationId: schema.dossiers.organizationId }).from(schema.dossiers).where(eq(schema.dossiers.id, accepted.dossierId));
  return { organizationId: dossier.organizationId };
});
