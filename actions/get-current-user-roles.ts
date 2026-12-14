import { defineAction, fail } from "@agent-native/core";
import { getRequestContext } from "@agent-native/core/server/request-context";
import { z } from "zod";

import { getPortalOrganizationAccess } from "../server/portal-organizations.js";
import { getPortalRoles } from "../server/portal-roles.js";

export default defineAction({
  description: "Return the signed-in user's portal roles and optionally their available companies.",
  schema: z.object({ include: z.literal("organizations").optional() }),
  http: { method: "GET" },
  requiresAuth: true,
  run: async ({ include }) => {
    const session = getRequestContext();
    const email = session?.userEmail;
    if (!email) fail("Inicia sesión con una cuenta verificada para consultar tus permisos.", { statusCode: 401 });
    if (include === "organizations") {
      const { roles, organizations } = await getPortalOrganizationAccess();
      return { email, roles, organizations: organizations.map(({ id, name }) => ({ id, name })) };
    }
    return { email, roles: await getPortalRoles({ authUserId: session.authUserId, email }) };
  },
});
