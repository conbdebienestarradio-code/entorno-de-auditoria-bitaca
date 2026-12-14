import { asc, eq } from "drizzle-orm";
import { defineEventHandler, setResponseHeader, setResponseStatus } from "h3";

import { getDb, schema } from "../../db";
import { pendingInvitationsForEmail } from "../../dossier-invitations";
import { getSupabaseSession } from "../../supabase-auth";

export default defineEventHandler(async (event) => {
  setResponseHeader(event, "Cache-Control", "private, no-store");
  const session = await getSupabaseSession(event);
  if (!session?.emailVerified) {
    setResponseStatus(event, 401);
    return { error: "Inicia sesión con el correo invitado." };
  }
  const { dossierInvitations: invites, dossiers, organizations } = schema;
  const invitations = await getDb()
    .select({ id: invites.id, organizationName: organizations.name })
    .from(invites)
    .innerJoin(dossiers, eq(invites.dossierId, dossiers.id))
    .innerJoin(organizations, eq(dossiers.organizationId, organizations.id))
    .where(pendingInvitationsForEmail(session.email))
    .orderBy(asc(organizations.name));
  return { email: session.email, userId: session.userId, invitations };
});
