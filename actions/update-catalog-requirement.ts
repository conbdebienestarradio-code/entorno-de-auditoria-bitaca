import { defineAction, fail } from "@agent-native/core";
import { and, eq, ne } from "drizzle-orm";
import { z } from "zod";

import { requirePortalRole } from "../server/portal-roles.js";
import { getDb, schema } from "../server/db.js";

export default defineAction({
  description: "Update a requirement in the certification catalog.",
  schema: z.object({
    requirementId: z.string().min(1),
    code: z.string().trim().toUpperCase().regex(/^[A-Z0-9-]{3,24}$/),
    area: z.enum(["Gobernanza", "Trabajadores", "Clientes", "Comunidad", "Medio Ambiente"]),
    title: z.string().trim().min(2).max(300),
    instructions: z.string().trim().min(2).max(5000),
    requestedEvidence: z.string().trim().min(2).max(1000),
    bitaReference: z.string().trim().max(1000).optional().describe("Exact Bítaca field names, separated by commas; empty clears the links"),
  }),
  run: async ({ requirementId, code, area, title, instructions, requestedEvidence, bitaReference }) => {
    await requirePortalRole("admin");
    const db = getDb();
    const [duplicate] = await db.select({ id: schema.requirements.id })
      .from(schema.requirements)
      .where(and(eq(schema.requirements.code, code), ne(schema.requirements.id, requirementId)))
      .limit(1);
    if (duplicate) fail("Ya existe un requisito con ese código.", { statusCode: 409 });

    const [requirement] = await db.update(schema.requirements)
      .set({ code, area, title, instructions, requestedEvidence, bitaReference: bitaReference === undefined ? undefined : bitaReference || null })
      .where(eq(schema.requirements.id, requirementId))
      .returning({ id: schema.requirements.id, code: schema.requirements.code });
    if (!requirement) fail("No se encontró el requisito.", { statusCode: 404 });
    return { requirement };
  },
});
