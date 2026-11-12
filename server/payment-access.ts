import { createError, type H3Event } from "h3";
import { eq } from "drizzle-orm";

import { getDb, schema } from "./db";
import { getSupabaseSession, isSameOriginAuthRequest } from "./supabase-auth";
import { getPortalRoles } from "./portal-roles";

export async function requirePaymentActor(event: H3Event, sameOrigin = false) {
  if (sameOrigin && !isSameOriginAuthRequest(event)) throw createError({ statusCode: 403, statusMessage: "Solicitud no válida." });
  const session = await getSupabaseSession(event);
  const email = session?.email;
  if (!session?.emailVerified || !email) throw createError({ statusCode: 401, statusMessage: "Inicia sesión para consultar los pagos." });
  const roles = await getPortalRoles({ authUserId: session.authUserId, email });
  return { email, session, roles };
}

export async function requirePaymentOrganizationAccess(organizationId: string, email: string, roles: string[], purpose: "owner" | "review" | "read" = "owner") {
  const [organization] = await getDb()
    .select({ id: schema.organizations.id, name: schema.organizations.name, ownerEmail: schema.organizations.ownerEmail, annualRevenue: schema.organizations.annualRevenue })
    .from(schema.organizations)
    .where(eq(schema.organizations.id, organizationId))
    .limit(1);
  if (!organization) throw createError({ statusCode: 404, statusMessage: "No se encontró la organización." });
  const isOwner = organization.ownerEmail.toLowerCase() === email.toLowerCase();
  const isReviewer = roles.includes("admin") || roles.includes("auditor");
  const allowed = purpose === "review" ? isReviewer : purpose === "read" ? isOwner || isReviewer : isOwner || roles.includes("admin");
  if (!allowed) throw createError({ statusCode: 403, statusMessage: "No tienes permiso para gestionar estos pagos." });
  return organization;
}
