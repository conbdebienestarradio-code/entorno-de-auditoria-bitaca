import { defineAction, fail } from "@agent-native/core";
import { getRequestContext } from "@agent-native/core/server/request-context";
import { eq } from "drizzle-orm";
import { z } from "zod";

import { requirePortalRole } from "../server/portal-roles.js";
import { getDb, schema } from "../server/db.js";

export default defineAction({
  description: "Publish the saved certification manual draft.",
  schema: z.object({}),
  run: async () => {
    await requirePortalRole("admin");
    const email = getRequestContext()?.userEmail;
    if (!email) fail("Inicia sesión para publicar el manual.", { statusCode: 401 });
    const db = getDb();
    const [manual] = await db.select().from(schema.certificationManuals).where(eq(schema.certificationManuals.id, "current")).limit(1);
    if (!manual?.draftFileName || !manual.draftPdfBase64) {
      fail("Carga un PDF de manual como borrador antes de publicarlo.", { statusCode: 400 });
    }
    const publishedAt = new Date().toISOString();
    await db.update(schema.certificationManuals).set({
      publishedFileName: manual.draftFileName,
      publishedPdfBase64: manual.draftPdfBase64,
      publishedBy: email,
      publishedAt,
    }).where(eq(schema.certificationManuals.id, "current"));
    return { fileName: manual.draftFileName, publishedAt };
  },
});
