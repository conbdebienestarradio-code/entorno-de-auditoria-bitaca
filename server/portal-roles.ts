import { getRequestContext } from "@agent-native/core/server/request-context";
import { createError } from "h3";
import { eq } from "drizzle-orm";

import type { PortalRole } from "../drizzle/schema";
import { getDb, schema } from "./db";

export async function getPortalRoles(authUserId: string): Promise<PortalRole[]> {
  const rows = await getDb()
    .select({ role: schema.portalUserRoles.role })
    .from(schema.portalUserRoles)
    .where(eq(schema.portalUserRoles.authUserId, authUserId));
  return rows.map(({ role }) => role);
}

export async function requirePortalRole(role: PortalRole) {
  const authUserId = getRequestContext()?.authUserId;
  if (!authUserId || !(await getPortalRoles(authUserId)).includes(role)) {
    throw createError({ statusCode: 403, statusMessage: "No tienes permisos para esta acción." });
  }
}
