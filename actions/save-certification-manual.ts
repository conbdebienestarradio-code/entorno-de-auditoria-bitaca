import { defineAction, fail } from "@agent-native/core";
import { getRequestContext } from "@agent-native/core/server/request-context";
import { eq } from "drizzle-orm";
import { z } from "zod";

import { requirePortalRole } from "../server/portal-roles.js";
import { getDb, schema } from "../server/db.js";

const manualDraftSchema = z.object({
  title: z.string().trim().min(1).max(200),
  code: z.string().trim().min(1).max(50),
  version: z.string().trim().min(1).max(30),
  status: z.string().trim().min(1).max(80),
  sections: z.array(z.object({
    id: z.string().min(1).max(100),
    title: z.string().trim().min(1).max(160),
    body: z.string().trim().min(1).max(20000),
  })).min(1).max(250),
});

export default defineAction({
  description: "Save the editable draft of the certification manual.",
  schema: manualDraftSchema,
  run: async ({ title, code, version, status, sections }) => {
    await requirePortalRole("admin");
    const email = getRequestContext()?.userEmail;
    if (!email) fail("Inicia sesión para guardar el manual.", { statusCode: 401 });
    const updatedAt = new Date().toISOString();
    const db = getDb();
    await db.insert(schema.certificationManuals).values({
      id: "current",
      draftTitle: title,
      draftCode: code,
      draftVersion: version,
      draftStatus: status,
      draftSections: sections,
      draftFileName: null,
      draftPdfBase64: null,
      draftUploadedBy: null,
      draftUploadedAt: null,
      draftContentUpdatedBy: email,
      draftContentUpdatedAt: updatedAt,
    }).onConflictDoUpdate({
      target: schema.certificationManuals.id,
      set: {
        draftTitle: title,
        draftCode: code,
        draftVersion: version,
        draftStatus: status,
        draftSections: sections,
        draftFileName: null,
        draftPdfBase64: null,
        draftUploadedBy: null,
        draftUploadedAt: null,
        draftContentUpdatedBy: email,
        draftContentUpdatedAt: updatedAt,
      },
    });
    const [manual] = await db.select({ draftTitle: schema.certificationManuals.draftTitle, draftCode: schema.certificationManuals.draftCode, draftVersion: schema.certificationManuals.draftVersion, draftStatus: schema.certificationManuals.draftStatus, draftSections: schema.certificationManuals.draftSections, draftContentUpdatedBy: schema.certificationManuals.draftContentUpdatedBy, draftContentUpdatedAt: schema.certificationManuals.draftContentUpdatedAt }).from(schema.certificationManuals).where(eq(schema.certificationManuals.id, "current")).limit(1);
    return { manual };
  },
});
