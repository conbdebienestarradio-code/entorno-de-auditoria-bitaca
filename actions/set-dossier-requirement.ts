import { defineAction, fail } from "@agent-native/core";
import { getRequestContext } from "@agent-native/core/server/request-context";
import { and, eq } from "drizzle-orm";
import { z } from "zod";

import { getDb, schema } from "../server/db.js";
import { getPortalRoles } from "../server/portal-roles.js";
import { requireAccessibleOrganization } from "../server/portal-organizations.js";

export default defineAction({
  description: "Set whether a catalog requirement is requested for a dossier.",
  schema: z.object({ organizationId: z.string().uuid(), dossierId: z.string().uuid(), requirementId: z.string().min(1), required: z.boolean() }),
  run: async ({ organizationId, dossierId, requirementId, required }) => {
    const context = getRequestContext();
    if (!(await getPortalRoles({ authUserId: context?.authUserId, email: context?.userEmail })).some((role) => role === "auditor" || role === "admin")) {
      fail("No tienes permisos para modificar requisitos de auditoría.", { statusCode: 403 });
    }
    const db = getDb();
    const [dossier] = await db.select({ id: schema.dossiers.id }).from(schema.dossiers)
      .where(and(eq(schema.dossiers.id, dossierId), eq(schema.dossiers.organizationId, organizationId))).limit(1);
    if (!dossier) fail("No se encontró el expediente de la empresa seleccionada.", { statusCode: 404 });
    await requireAccessibleOrganization(organizationId);
    const [requirement] = await db.select({ id: schema.requirements.id }).from(schema.requirements).where(and(eq(schema.requirements.id, requirementId), eq(schema.requirements.active, true))).limit(1);
    if (!requirement) fail("No se encontró el requisito activo.", { statusCode: 404 });
    const email = getRequestContext()?.userEmail;
    if (!email) fail("Inicia sesión para actualizar el requisito.", { statusCode: 401 });
    await db.insert(schema.dossierRequirements).values({ dossierId, requirementId, required, updatedBy: email }).onConflictDoUpdate({
      target: [schema.dossierRequirements.dossierId, schema.dossierRequirements.requirementId],
      set: { required, updatedBy: email, updatedAt: new Date().toISOString() },
    });
    return { dossierId, requirementId, required };
  },
});
