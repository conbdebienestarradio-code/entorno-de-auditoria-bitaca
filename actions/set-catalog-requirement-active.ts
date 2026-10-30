import { defineAction, fail } from "@agent-native/core";
import { eq } from "drizzle-orm";
import { z } from "zod";

import { requirePortalRole } from "../server/portal-roles.js";
import { getDb, schema } from "../server/db.js";

export default defineAction({
  description: "Activate or archive a requirement in the certification catalog.",
  schema: z.object({ requirementId: z.string().min(1), active: z.boolean() }),
  run: async ({ requirementId, active }) => {
    await requirePortalRole("admin");
    const [requirement] = await getDb().update(schema.requirements).set({ active }).where(eq(schema.requirements.id, requirementId)).returning({ id: schema.requirements.id, active: schema.requirements.active });
    if (!requirement) fail("No se encontró el requisito.", { statusCode: 404 });
    return { requirement };
  },
});
