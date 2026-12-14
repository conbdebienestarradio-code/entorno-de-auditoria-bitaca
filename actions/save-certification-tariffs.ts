import { defineAction, fail } from "@agent-native/core";
import { getRequestContext } from "@agent-native/core/server/request-context";
import { eq } from "drizzle-orm";
import { z } from "zod";

import { requirePortalRole } from "../server/portal-roles.js";
import { getDb, schema } from "../server/db.js";

const tariffRangeSchema = z.object({
  id: z.string().uuid(),
  minimumRevenue: z.number().finite().nonnegative(),
  maximumRevenue: z.number().finite().nonnegative().nullable(),
  applicationFee: z.number().finite().nonnegative(),
  annualCertificationFee: z.number().finite().nonnegative(),
  annualCertificationFeeIsMinimum: z.boolean().optional(),
});

export default defineAction({
  description: "Save a draft of certification tariff ranges.",
  schema: z.object({ currency: z.string().trim().toUpperCase().regex(/^[A-Z]{3}$/), ranges: z.array(tariffRangeSchema).max(100) }),
  run: async ({ currency, ranges }) => {
    await requirePortalRole("admin");
    const ids = new Set(ranges.map(({ id }) => id));
    if (ids.size !== ranges.length || ranges.some(({ maximumRevenue, minimumRevenue }) => maximumRevenue !== null && maximumRevenue < minimumRevenue)) {
      fail("Revisa los identificadores y límites de los tramos de ingresos.", { statusCode: 400 });
    }
    const orderedRanges = [...ranges].sort((left, right) => left.minimumRevenue - right.minimumRevenue);
    for (let index = 1; index < orderedRanges.length; index += 1) {
      const previous = orderedRanges[index - 1];
      const current = orderedRanges[index];
      if (previous.maximumRevenue === null || current.minimumRevenue <= previous.maximumRevenue) {
        fail("Los tramos de ingresos no pueden superponerse.", { statusCode: 400 });
      }
    }
    const userEmail = getRequestContext()?.userEmail;
    if (!userEmail) fail("Inicia sesión para guardar los costos.", { statusCode: 401 });
    const db = getDb();
    await db.insert(schema.certificationTariffs).values({ id: "current", draftCurrency: currency, draftRanges: orderedRanges, updatedBy: userEmail }).onConflictDoUpdate({
      target: schema.certificationTariffs.id,
      set: { draftCurrency: currency, draftRanges: orderedRanges, updatedBy: userEmail },
    });
    const [tariffs] = await db.select().from(schema.certificationTariffs).where(eq(schema.certificationTariffs.id, "current")).limit(1);
    return { tariffs };
  },
});
