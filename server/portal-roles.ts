import { getRequestContext } from "@agent-native/core/server/request-context";
import { createError } from "h3";
import { eq, or, sql } from "drizzle-orm";

import type { PortalRole } from "../drizzle/schema";
import { getDb, schema } from "./db";

export async function getPortalRoles(identity: { authUserId?: string; email?: string }): Promise<PortalRole[]> {
  const conditions = [];
  if (identity.authUserId) conditions.push(eq(schema.portalUserRoles.authUserId, identity.authUserId));
  if (identity.email) conditions.push(sql`lower(${schema.portalUserRoles.userEmail}) = lower(${identity.email})`);
  if (!conditions.length) return [];
  const rows = await getDb()
    .select({ role: schema.portalUserRoles.role })
    .from(schema.portalUserRoles)
    .where(conditions.length === 1 ? conditions[0] : or(...conditions));
  return rows.map(({ role }) => role);
}

export async function requirePortalRole(role: PortalRole) {
  const context = getRequestContext();
  if (!(await getPortalRoles({ authUserId: context?.authUserId, email: context?.userEmail })).includes(role)) {
    throw createError({ statusCode: 403, statusMessage: "No tienes permisos para esta acción." });
  }
}
