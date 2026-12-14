import { createError, type H3Event } from "h3";
import { and, eq } from "drizzle-orm";

import { getDb, schema } from "./db";
import { acceptedInvitationsForAccount } from "./dossier-invitations";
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

export async function requirePaymentOrganizationAccess(organizationId: string, { email, session, roles }: Awaited<ReturnType<typeof requirePaymentActor>>, purpose: "owner" | "submit" | "read") {
  const db = getDb();
  const [organization] = await db
    .select({ id: schema.organizations.id, name: schema.organizations.name, ownerEmail: schema.organizations.ownerEmail, annualRevenue: schema.organizations.annualRevenue })
    .from(schema.organizations)
    .where(eq(schema.organizations.id, organizationId))
    .limit(1);
  if (!organization) throw createError({ statusCode: 404, statusMessage: "No se encontró la organización." });
  if (organization.ownerEmail.toLowerCase() === email.toLowerCase() || roles.includes("admin") || (purpose === "read" && roles.includes("auditor"))) return organization;
  if (purpose !== "owner") {
    const { dossiers, dossierInvitations } = schema;
    const [invitation] = await db.select({ id: dossierInvitations.id }).from(dossierInvitations)
      .innerJoin(dossiers, eq(dossiers.id, dossierInvitations.dossierId))
      .where(and(eq(dossiers.organizationId, organizationId), acceptedInvitationsForAccount(email, session.authUserId)))
      .limit(1);
    if (invitation) return organization;
  }
  throw createError({ statusCode: 403, statusMessage: "No tienes permiso para gestionar estos pagos." });
}

export async function getPublishedPaymentQuote(annualRevenue: string | null) {
  if (annualRevenue === null || !Number.isFinite(Number(annualRevenue))) return null;
  const revenue = Number(annualRevenue);
  const [tariffs] = await getDb().select({ currency: schema.certificationTariffs.publishedCurrency, ranges: schema.certificationTariffs.publishedRanges })
    .from(schema.certificationTariffs).where(eq(schema.certificationTariffs.id, "current")).limit(1);
  const range = tariffs?.ranges?.find(({ minimumRevenue, maximumRevenue }) => revenue >= minimumRevenue && (maximumRevenue === null || revenue <= maximumRevenue));
  if (!tariffs?.currency || !range) return null;
  return { currency: tariffs.currency, applicationFee: range.applicationFee, annualCertificationFee: range.annualCertificationFee };
}
