import { getRequestContext } from "@agent-native/core/server/request-context";
import { and, asc, eq, sql } from "drizzle-orm";
import { assertBodySize, createError, getRouterParam, setResponseHeader, type H3Event } from "h3";

import { getDb, schema } from "./db";
import { acceptedInvitationsForAccount } from "./dossier-invitations";
import { getPortalRoles } from "./portal-roles";
import { getSupabaseSession, isSameOriginAuthRequest } from "./supabase-auth";

export type PortalIdentity = { email: string; authUserId?: string };

export async function getPortalOrganizationAccess({ email, authUserId }: PortalIdentity) {
  const roles = await getPortalRoles({ authUserId, email });
  const db = getDb();
  const organizationFields = {
    id: schema.organizations.id,
    name: schema.organizations.name,
    sector: schema.organizations.sector,
    entityType: schema.organizations.entityType,
    ownerEmail: schema.organizations.ownerEmail,
    hasRif: schema.organizations.hasRif,
    rifPresent: sql<boolean>`${schema.organizations.rif} IS NOT NULL`,
    workerCountPresent: sql<boolean>`${schema.organizations.workerCount} IS NOT NULL AND (${schema.organizations.registrationDetailsCompleted} = true OR ${schema.organizations.workerCount} <> 0)`,
    annualRevenuePresent: sql<boolean>`${schema.organizations.annualRevenue} IS NOT NULL`,
    registrationDetailsCompleted: schema.organizations.registrationDetailsCompleted,
    status: schema.organizations.status,
    certificationStatus: schema.organizations.certificationStatus,
  };
  if (roles.includes("admin") || roles.includes("auditor")) {
    return { roles, organizations: await db.select(organizationFields).from(schema.organizations).orderBy(asc(schema.organizations.name)) };
  }
  const { dossiers, dossierInvitations, organizations } = schema;
  const accessible = await db.select(organizationFields).from(organizations).where(sql`lower(${organizations.ownerEmail}) = lower(${email}) or exists (
    select 1 from ${dossiers} inner join ${dossierInvitations} on ${dossierInvitations.dossierId} = ${dossiers.id}
    where ${dossiers.organizationId} = ${organizations.id} and ${acceptedInvitationsForAccount(email, authUserId)}
  )`).orderBy(asc(organizations.name));
  return { roles, organizations: accessible };
}

export async function getPortalAccountAccess(identity: PortalIdentity) {
  const { roles, organizations } = await getPortalOrganizationAccess(identity);
  return { email: identity.email, roles, organizations: organizations.map(({ id, name }) => ({ id, name })) };
}

export async function requireOrganizationDocumentUpload(event: H3Event) {
  setResponseHeader(event, "Cache-Control", "private, no-store");
  if (!isSameOriginAuthRequest(event)) throw createError({ statusCode: 403, statusMessage: "Solicitud no válida." });
  const session = await getSupabaseSession(event);
  if (!session?.emailVerified || !session.email) throw createError({ statusCode: 401, statusMessage: "Inicia sesión para cargar documentos." });
  const organizationId = getRouterParam(event, "organizationId");
  if (!organizationId) throw createError({ statusCode: 400, statusMessage: "Falta la organización." });

  const db = getDb();
  const { dossiers, dossierInvitations, organizations } = schema;
  const [organization] = await db.select({ ownerEmail: organizations.ownerEmail, hasRif: organizations.hasRif }).from(organizations)
    .where(eq(organizations.id, organizationId)).limit(1);
  if (!organization) throw createError({ statusCode: 404, statusMessage: "No se encontró la organización." });
  if (organization.ownerEmail.toLowerCase() !== session.email.toLowerCase() && !(await getPortalRoles(session)).includes("admin")) {
    const [invitation] = await db.select({ id: dossierInvitations.id }).from(dossierInvitations)
      .innerJoin(dossiers, eq(dossiers.id, dossierInvitations.dossierId))
      .where(and(eq(dossiers.organizationId, organizationId), acceptedInvitationsForAccount(session.email, session.authUserId))).limit(1);
    if (!invitation) throw createError({ statusCode: 403, statusMessage: "No tienes permiso para cargar documentos en este expediente." });
  }
  return { db, organizationId, email: session.email, hasRif: organization.hasRif };
}

export async function readOrganizationPdf(event: H3Event, field: "report" | "rif") {
  const maxPdfSize = 8 * 1024 * 1024;
  const contentType = event.req.headers.get("content-type");
  if (!contentType?.toLowerCase().startsWith("multipart/form-data;")) throw createError({ statusCode: 400, statusMessage: "Adjunta el archivo como PDF." });
  assertBodySize(event, maxPdfSize + 512 * 1024);

  let form: FormData;
  try {
    // The H3 body limiter's formData method loses the multipart boundary.
    form = await new Response(event.req.body, { headers: { "Content-Type": contentType } }).formData();
  } catch (error) {
    if (!(error instanceof TypeError)) throw error;
    throw createError({ statusCode: 400, statusMessage: "No se pudo leer el archivo adjunto." });
  }
  const file = form.get(field);
  if (!(file instanceof File) || file.size === 0 || file.size > maxPdfSize) throw createError({ statusCode: 400, statusMessage: "Adjunta un PDF de hasta 8 MB." });
  const pdfBuffer = Buffer.from(await file.arrayBuffer());
  if (pdfBuffer.subarray(0, 5).toString("ascii") !== "%PDF-") throw createError({ statusCode: 400, statusMessage: "El archivo seleccionado no es un PDF válido." });
  const fileName = file.name.replace(/[^\p{L}\p{N}._-]+/gu, "_").slice(0, 120) || (field === "report" ? "reporte-bitaca.pdf" : "rif.pdf");
  return { pdfBuffer, fileName };
}

export async function requireAccessibleOrganization(organizationId: string) {
  const context = getRequestContext();
  const email = context?.userEmail;
  if (!email) throw createError({ statusCode: 401, statusMessage: "Inicia sesión para consultar las organizaciones." });
  const { organizations } = await getPortalOrganizationAccess({ email, authUserId: context.authUserId });
  const organization = organizations.find(({ id }) => id === organizationId);
  if (!organization) throw createError({ statusCode: 404, statusMessage: "No se encontró la organización." });
  return organization;
}
