import { defineAction, fail } from "@agent-native/core/action";
import { getRequestUserEmail } from "@agent-native/core/server/request-context";
import { eq } from "drizzle-orm";
import { z } from "zod";

import { getDb, schema } from "../server/db.js";
import { directoryProfileSchema } from "../server/directory-profile-schema.js";

export default defineAction({
  description: "Create the signed-in user's organization and initial certification dossier.",
  schema: z.object({ name: z.string().trim().min(2).max(160).describe("Organization's legal or trading name"), sector: z.string().trim().max(100).optional().describe("Organization sector"), entityType: z.enum(["empresa", "emprendimiento"]), hasRif: z.boolean(), rif: z.string().trim().regex(/^[JGVEP]-\d{9}$/i).optional(), workerCount: z.number().int().min(0).max(10000000), annualRevenue: z.number().min(0).max(Number.MAX_SAFE_INTEGER), directoryProfile: directoryProfileSchema.optional() }).refine(({ hasRif, rif }) => hasRif === Boolean(rif), { path: ["rif"], message: "Indica un número de RIF válido cuando corresponda." }),
  run: async ({ name, sector, entityType, hasRif, rif, workerCount, annualRevenue, directoryProfile }) => {
    const email = getRequestUserEmail();
    if (!email) fail("Inicia sesión para registrar una organización.", { statusCode: 401 });
    const db = getDb();
    const organizationId = crypto.randomUUID();
    const dossierId = crypto.randomUUID();
    const [dossier] = await db.transaction(async (tx) => {
      await tx.insert(schema.organizations).values({ id: organizationId, name: name.trim(), sector: sector?.trim() || null, entityType, hasRif, rif: hasRif ? rif?.trim().toUpperCase() ?? null : null, ownerEmail: email, workerCount, annualRevenue: String(annualRevenue), registrationDetailsCompleted: true });
      if (directoryProfile) await tx.insert(schema.directoryProfiles).values({ organizationId, draft: directoryProfile });
      const [createdDossier] = await tx.insert(schema.dossiers).values({ id: dossierId, organizationId, status: "en_curso" }).returning();
      const activeRequirements = await tx.select({ id: schema.requirements.id, requirementType: schema.requirements.requirementType }).from(schema.requirements).where(eq(schema.requirements.active, true));
      if (activeRequirements.length) {
        await tx.insert(schema.dossierRequirements).values(activeRequirements.map((requirement) => ({ dossierId, requirementId: requirement.id, required: false, updatedBy: email })));
      }
      return [createdDossier];
    });
    return { organizationId, dossierId: dossier.id, status: dossier.status, message: "Organización registrada. El expediente está en curso." };
  },
});
