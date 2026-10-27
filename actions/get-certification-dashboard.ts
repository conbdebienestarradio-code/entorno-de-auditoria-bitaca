import { defineAction, fail } from "@agent-native/core/action";
import { getRequestUserEmail } from "@agent-native/core/server/request-context";
import { and, asc, eq } from "drizzle-orm";
import { z } from "zod";

import { getDb, schema } from "../server/db.js";

export default defineAction({
  description: "Return the signed-in user's organization, dossier, and active certification requirements.",
  schema: z.object({ area: z.string().optional().describe("Optional impact area filter") }),
  http: { method: "GET" },
  run: async ({ area }) => {
    const email = getRequestUserEmail();
    if (!email) fail("Inicia sesión para consultar el expediente.", { statusCode: 401 });
    const db = getDb();
    const [organization] = await db.select().from(schema.organizations).where(eq(schema.organizations.ownerEmail, email)).limit(1);
    const dossier = organization
      ? (await db.select().from(schema.dossiers).where(eq(schema.dossiers.organizationId, organization.id)).limit(1))[0] ?? null
      : null;
    const requirements = await db
      .select({ id: schema.requirements.id, code: schema.requirements.code, area: schema.requirements.area, title: schema.requirements.title, instructions: schema.requirements.instructions, requirementType: schema.requirements.requirementType, applicability: schema.requirements.applicability })
      .from(schema.requirements)
      .where(area ? and(eq(schema.requirements.active, true), eq(schema.requirements.area, area)) : eq(schema.requirements.active, true))
      .orderBy(asc(schema.requirements.area), asc(schema.requirements.code));
    return { organization: organization ?? null, dossier, requirements };
  },
});
