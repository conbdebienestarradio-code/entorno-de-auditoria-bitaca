import { getRequestContext } from "@agent-native/core/server/request-context";
import { createError } from "h3";
import { eq, sql } from "drizzle-orm";

import type { PortalRole } from "../drizzle/schema";
import { getDb, schema } from "./db";

export async function getPortalRoles(identity: { authUserId?: string; email?: string }): Promise<PortalRole[]> {
  const roles = schema.portalUserRoles;
  const condition = identity.authUserId
    ? eq(roles.authUserId, identity.authUserId)
    : identity.email ? sql`lower(${roles.userEmail}) = lower(${identity.email})` : null;
  if (!condition) return [];
  const rows = await getDb().select({ role: roles.role }).from(roles).where(condition);
  return rows.map(({ role }) => role);
}

export async function requirePortalRole(role: PortalRole) {
  const context = getRequestContext();
  if (!(await getPortalRoles({ authUserId: context?.authUserId, email: context?.userEmail })).includes(role)) {
    throw createError({ statusCode: 403, statusMessage: "No tienes permisos para esta acción." });
  }
}
