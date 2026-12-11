import { defineAction, fail } from "@agent-native/core";
import { getRequestContext } from "@agent-native/core/server/request-context";
import { eq } from "drizzle-orm";
import { z } from "zod";

import { requirePortalRole } from "../server/portal-roles.js";
import { getDb, schema } from "../server/db.js";

export default defineAction({
  description: "Add a requirement to the certification catalog.",
  schema: z.object({
    code: z.string().trim().toUpperCase().regex(/^[A-Z0-9-]{3,24}$/),
    area: z.enum(["Gobernanza", "Trabajadores", "Clientes", "Comunidad", "Medio Ambiente"]),
    title: z.string().trim().min(2).max(300),
    instructions: z.string().trim().min(2).max(5000),
    requestedEvidence: z.string().trim().min(2).max(1000),
    bitaReference: z.string().trim().max(1000).optional().describe("Exact Bítaca field names, separated by commas"),
  }),
  run: async ({ code, area, title, instructions, requestedEvidence, bitaReference }) => {
    await requirePortalRole("admin");
    const email = getRequestContext()?.userEmail;
    if (!email) fail("Inicia sesión para agregar un requisito.", { statusCode: 401 });
    const [existing] = await getDb().select({ id: schema.requirements.id }).from(schema.requirements).where(eq(schema.requirements.code, code)).limit(1);
    if (existing) fail("Ya existe un requisito con ese código.", { statusCode: 409 });
    const [requirement] = await getDb().insert(schema.requirements).values({
      id: crypto.randomUUID(),
      code,
      area,
      title,
      instructions,
      requestedEvidence,
      bitaReference: bitaReference || null,
      requirementType: "adicional",
      applicability: "Solicitud adicional definida durante el proceso de auditoría",
    }).returning({ id: schema.requirements.id, code: schema.requirements.code });
    return { requirement };
  },
});
