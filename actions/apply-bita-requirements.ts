import { defineAction, NoWriteError } from "@agent-native/core/action";
import { getRequestContext } from "@agent-native/core/server/request-context";
import { and, eq, inArray } from "drizzle-orm";
import { z } from "zod";

import { bitaEntityTypes, bitaRegistrationCodes, getBitaEntityType } from "../app/lib/bita-requirements.js";
import { getDb, schema } from "../server/db.js";
import { requireAccessibleOrganization } from "../server/portal-organizations.js";
import { getPortalRoles } from "../server/portal-roles.js";

export default defineAction({
  description: "Add the Bítaca requirement codes confirmed by the auditor for an existing dossier without removing any requests.",
  agentTool: false,
  mcpTool: false,
  schema: z.object({
    organizationId: z.string().uuid(),
    dossierId: z.string().uuid().describe("Dossier selected for the Bítaca review"),
    codes: z.array(z.string().regex(/^[A-Z0-9-]{3,24}$/)).min(1).describe("Active catalog requirement codes confirmed in the review"),
    entityType: z.enum(bitaEntityTypes).optional().describe("Organization type selected in the review, if known"),
  }),
  run: async ({ organizationId, dossierId, codes, entityType }) => {
    const context = getRequestContext();
    if (!context?.userEmail) throw new NoWriteError("Inicia sesión para actualizar el expediente.", { statusCode: 401 });
    const email = context.userEmail;
    const roles = await getPortalRoles({ authUserId: context.authUserId, email });
    if (!roles.includes("auditor") && !roles.includes("admin")) {
      throw new NoWriteError("No tienes permisos para solicitar requisitos de auditoría.", { statusCode: 403 });
    }

    const db = getDb();
    const [dossier] = await db.select({ id: schema.dossiers.id }).from(schema.dossiers)
      .where(and(eq(schema.dossiers.id, dossierId), eq(schema.dossiers.organizationId, organizationId))).limit(1);
    if (!dossier) throw new NoWriteError("No se encontró el expediente de la empresa seleccionada.", { statusCode: 404 });
    const organization = await requireAccessibleOrganization(organizationId);
    const uniqueCodes = [...new Set(codes)];
    const storedType = getBitaEntityType(organization.entityType);
    const effectiveType = storedType ?? entityType;
    const registrationCode = effectiveType ? bitaRegistrationCodes[effectiveType] : null;
    if ((storedType && entityType && storedType !== entityType) || Object.values(bitaRegistrationCodes).some((code) => code !== registrationCode && uniqueCodes.includes(code))) {
      throw new NoWriteError("Confirma el tipo de organización y selecciona solo el documento de registro que corresponda.", { statusCode: 409 });
    }

    return db.transaction(async (tx) => {
      const requirements = await tx.select({ id: schema.requirements.id }).from(schema.requirements)
        .where(and(eq(schema.requirements.active, true), inArray(schema.requirements.code, uniqueCodes))).for("share");
      if (requirements.length !== uniqueCodes.length) {
        throw new NoWriteError("Algún requisito ya no está activo. Actualiza el expediente y vuelve a revisar la propuesta.", { statusCode: 409 });
      }
      if (registrationCode && !uniqueCodes.includes(registrationCode)) {
        const [registration] = await tx.select({ requested: schema.dossierRequirements.required }).from(schema.requirements)
          .leftJoin(schema.dossierRequirements, and(
            eq(schema.dossierRequirements.requirementId, schema.requirements.id),
            eq(schema.dossierRequirements.dossierId, dossierId),
          ))
          .where(and(eq(schema.requirements.active, true), eq(schema.requirements.code, registrationCode)))
          .limit(1).for("share", { of: schema.requirements });
        if (registration && !registration.requested) throw new NoWriteError("Incluye el documento de registro obligatorio para este tipo de organización.", { statusCode: 409 });
      }
      const updatedAt = new Date().toISOString();
      const added = await tx.insert(schema.dossierRequirements).values(requirements.map(({ id }) => ({
        dossierId, requirementId: id, required: true, updatedBy: email, updatedAt,
      }))).onConflictDoUpdate({
        target: [schema.dossierRequirements.dossierId, schema.dossierRequirements.requirementId],
        set: { required: true, updatedBy: email, updatedAt },
        setWhere: eq(schema.dossierRequirements.required, false),
      }).returning({ requirementId: schema.dossierRequirements.requirementId });
      return { codes: uniqueCodes, addedCount: added.length };
    });
  },
});
