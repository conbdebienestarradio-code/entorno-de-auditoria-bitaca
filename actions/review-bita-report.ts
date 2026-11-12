import { defineAction, fail } from "@agent-native/core/action";
import { getRequestContext } from "@agent-native/core/server/request-context";
import { and, eq } from "drizzle-orm";
import { z } from "zod";

import { getDb, schema } from "../server/db.js";
import { getPortalRoles } from "../server/portal-roles.js";

export default defineAction({
  description: "Record the final certification score after auditor review.",
  schema: z.object({ reportId: z.string().uuid(), finalScore: z.number().min(0).max(Number.MAX_SAFE_INTEGER) }),
  run: async ({ reportId, finalScore }) => {
    const context = getRequestContext();
    const email = context?.userEmail;
    if (!email) fail("Inicia sesión para revisar el reporte.", { statusCode: 401 });
    const roles = await getPortalRoles({ authUserId: context.authUserId, email });
    if (!roles.includes("auditor") && !roles.includes("admin")) fail("Solo Auditoría o Administración puede fijar el puntaje final.", { statusCode: 403 });

    const [report] = await getDb().update(schema.bitaReports).set({ finalScore: String(finalScore), scoreStatus: "validado", reviewedBy: email, reviewedAt: new Date().toISOString() }).where(and(eq(schema.bitaReports.id, reportId), eq(schema.bitaReports.scoreStatus, "pendiente_revision"))).returning({ id: schema.bitaReports.id, finalScore: schema.bitaReports.finalScore, scoreStatus: schema.bitaReports.scoreStatus, reviewedAt: schema.bitaReports.reviewedAt });
    if (!report) fail("El reporte no existe o el puntaje final ya fue validado.", { statusCode: 409 });
    return { report };
  },
});
