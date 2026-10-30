import { defineAction, fail } from "@agent-native/core";
import { getRequestContext } from "@agent-native/core/server/request-context";
import { z } from "zod";

import { getPortalRoles } from "../server/portal-roles.js";

export default defineAction({
  description: "Return the roles assigned to the signed-in user in this portal.",
  schema: z.object({}),
  http: { method: "GET" },
  requiresAuth: true,
  run: async () => {
    const session = getRequestContext();
    const email = session?.userEmail;
    if (!email) fail("Inicia sesión con una cuenta verificada para consultar tus permisos.", { statusCode: 401 });
    return { email, roles: await getPortalRoles({ authUserId: session.authUserId, email }) };
  },
});
