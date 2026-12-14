import { getRequestContext } from "@agent-native/core/server/request-context";
import { asc, sql } from "drizzle-orm";
import { createError } from "h3";

import { getDb, schema } from "./db";
import { acceptedInvitationsForAccount } from "./dossier-invitations";
import { getPortalRoles } from "./portal-roles";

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

export async function requireAccessibleOrganization(organizationId: string) {
  const context = getRequestContext();
  const email = context?.userEmail;
  if (!email) throw createError({ statusCode: 401, statusMessage: "Inicia sesión para consultar las organizaciones." });
  const { organizations } = await getPortalOrganizationAccess({ email, authUserId: context.authUserId });
  const organization = organizations.find(({ id }) => id === organizationId);
  if (!organization) throw createError({ statusCode: 404, statusMessage: "No se encontró la organización." });
  return organization;
}
