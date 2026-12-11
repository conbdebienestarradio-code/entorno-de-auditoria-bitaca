import { defineAction, NoWriteError } from "@agent-native/core/action";
import { getRequestContext } from "@agent-native/core/server/request-context";
import { and, eq, inArray } from "drizzle-orm";
import { z } from "zod";

import { getDb, schema } from "../server/db.js";
import { requireAccessibleOrganization } from "../server/portal-organizations.js";
import { getPortalRoles } from "../server/portal-roles.js";

export default defineAction({
  description: "Deactivate only requests inherited from the initial catalog migration for one confirmed dossier.",
  agentTool: false,
  mcpTool: false,
  schema: z.object({ organizationId: z.string().uuid(), dossierId: z.string().uuid(), confirmed: z.literal(true) }),
  run: async ({ organizationId, dossierId }) => {
    const context = getRequestContext();
    if (!context?.userEmail) throw new NoWriteError("Inicia sesión para actualizar el expediente.", { statusCode: 401 });
    const email = context.userEmail;
    const roles = await getPortalRoles({ authUserId: context.authUserId, email });
    if (!roles.includes("auditor") && !roles.includes("admin")) {
      throw new NoWriteError("No tienes permisos para modificar solicitudes de auditoría.", { statusCode: 403 });
    }

    const db = getDb();
    const [dossier] = await db.select({ id: schema.dossiers.id }).from(schema.dossiers)
      .where(and(eq(schema.dossiers.id, dossierId), eq(schema.dossiers.organizationId, organizationId))).limit(1);
    if (!dossier) throw new NoWriteError("No se encontró el expediente de la empresa seleccionada.", { statusCode: 404 });
    await requireAccessibleOrganization(organizationId);

    const assignments = schema.dossierRequirements;
    const activeRequirements = db.select({ id: schema.requirements.id }).from(schema.requirements).where(eq(schema.requirements.active, true));
    const changed = await db.update(assignments).set({ required: false, updatedBy: email, updatedAt: new Date().toISOString() })
      .where(and(eq(assignments.dossierId, dossierId), eq(assignments.required, true), eq(assignments.updatedBy, "system-migration"), inArray(assignments.requirementId, activeRequirements)))
      .returning({ requirementId: assignments.requirementId });
    return { deactivatedCount: changed.length };
  },
});
