import { defineAction, fail } from "@agent-native/core/action";
import { getRequestUserEmail } from "@agent-native/core/server/request-context";
import { eq } from "drizzle-orm";
import { z } from "zod";

import { getDb, schema } from "../server/db.js";

export default defineAction({
  description: "Create the signed-in user's organization and initial certification dossier.",
  schema: z.object({ name: z.string().trim().min(2).max(160).describe("Organization's legal or trading name"), sector: z.string().trim().max(100).optional().describe("Organization sector") }),
  run: async ({ name, sector }) => {
    const email = getRequestUserEmail();
    if (!email) fail("Inicia sesión para registrar una organización.", { statusCode: 401 });
    const db = getDb();
    const organizationId = crypto.randomUUID();
    const dossierId = crypto.randomUUID();
    const [dossier] = await db.transaction(async (tx) => {
      await tx.insert(schema.organizations).values({ id: organizationId, name: name.trim(), sector: sector?.trim() || null, ownerEmail: email });
      const [createdDossier] = await tx.insert(schema.dossiers).values({ id: dossierId, organizationId }).returning();
      const activeRequirements = await tx.select({ id: schema.requirements.id, requirementType: schema.requirements.requirementType }).from(schema.requirements).where(eq(schema.requirements.active, true));
      if (activeRequirements.length) {
        await tx.insert(schema.dossierRequirements).values(activeRequirements.map((requirement) => ({ dossierId, requirementId: requirement.id, required: false, updatedBy: email })));
      }
      return [createdDossier];
    });
    return { organizationId, dossierId: dossier.id, status: dossier.status, message: "Organización registrada. El expediente se ha creado como borrador." };
  },
});
