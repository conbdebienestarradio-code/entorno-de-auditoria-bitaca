import { getRequestContext } from "@agent-native/core/server/request-context";
import { asc, sql } from "drizzle-orm";
import { createError } from "h3";

import { getDb, schema } from "./db";
import { getPortalRoles } from "./portal-roles";

export async function getAccessibleOrganizations() {
  const context = getRequestContext();
  const email = context?.userEmail;
  if (!email) throw createError({ statusCode: 401, statusMessage: "Inicia sesión para consultar las organizaciones." });

  const roles = await getPortalRoles({ authUserId: context.authUserId, email });
  const db = getDb();
  if (roles.includes("admin") || roles.includes("auditor")) {
    return db.select().from(schema.organizations).orderBy(asc(schema.organizations.name));
  }
  return db.select().from(schema.organizations).where(sql`lower(${schema.organizations.ownerEmail}) = lower(${email})`).orderBy(asc(schema.organizations.name));
}

export async function requireAccessibleOrganization(organizationId: string) {
  const organization = (await getAccessibleOrganizations()).find(({ id }) => id === organizationId);
  if (!organization) throw createError({ statusCode: 404, statusMessage: "No se encontró la organización." });
  return organization;
}
