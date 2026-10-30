import { defineAction } from "@agent-native/core";
import { eq } from "drizzle-orm";
import { z } from "zod";

import { getDb, schema } from "../server/db.js";

export default defineAction({
  description: "Return metadata for the published certification manual.",
  schema: z.object({}),
  http: { method: "GET" },
  requiresAuth: false,
  run: async () => {
    const [manual] = await getDb().select({ fileName: schema.certificationManuals.publishedFileName, publishedAt: schema.certificationManuals.publishedAt }).from(schema.certificationManuals).where(eq(schema.certificationManuals.id, "current")).limit(1);
    return { manual: manual?.fileName && manual.publishedAt ? { fileName: manual.fileName, publishedAt: manual.publishedAt } : null };
  },
});
