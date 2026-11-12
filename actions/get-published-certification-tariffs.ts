import { defineAction } from "@agent-native/core";
import { eq } from "drizzle-orm";
import { z } from "zod";

import { getDb, schema } from "../server/db.js";

export default defineAction({
  description: "Return only the currently published certification tariffs.",
  schema: z.object({}),
  http: { method: "GET" },
  requiresAuth: false,
  run: async () => {
    const [tariffs] = await getDb().select({ currency: schema.certificationTariffs.publishedCurrency, ranges: schema.certificationTariffs.publishedRanges, publishedAt: schema.certificationTariffs.publishedAt }).from(schema.certificationTariffs).where(eq(schema.certificationTariffs.id, "current")).limit(1);
    return tariffs?.currency && tariffs.ranges ? tariffs : null;
  },
});
