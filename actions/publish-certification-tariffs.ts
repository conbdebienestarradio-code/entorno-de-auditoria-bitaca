import { defineAction, fail } from "@agent-native/core";
import { eq } from "drizzle-orm";
import { z } from "zod";

import { requirePortalRole } from "../server/portal-roles.js";
import { getDb, schema } from "../server/db.js";

export default defineAction({
  description: "Publish the current certification tariff draft.",
  schema: z.object({}),
  run: async () => {
    await requirePortalRole("admin");
    const db = getDb();
    const [tariffs] = await db.select().from(schema.certificationTariffs).where(eq(schema.certificationTariffs.id, "current")).limit(1);
    if (!tariffs?.draftCurrency || tariffs.draftRanges.length === 0) {
      fail("Guarda una moneda y al menos un tramo antes de publicar los costos.", { statusCode: 400 });
    }
    if (tariffs.draftRanges.some((range) => range.annualCertificationFeeIsMinimum)) {
      fail("Define la tarifa anual definitiva de cada tramo antes de publicar los costos.", { statusCode: 409 });
    }
    await db.update(schema.certificationTariffs).set({ publishedCurrency: tariffs.draftCurrency, publishedRanges: tariffs.draftRanges, publishedAt: new Date().toISOString() }).where(eq(schema.certificationTariffs.id, "current"));
    return { publishedAt: new Date().toISOString() };
  },
});
