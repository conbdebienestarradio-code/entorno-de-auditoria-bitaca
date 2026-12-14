import { defineAction } from "@agent-native/core";
import { asc, eq } from "drizzle-orm";
import { z } from "zod";

import { requirePortalRole } from "../server/portal-roles.js";
import { getDb, schema } from "../server/db.js";

export default defineAction({
  description: "Return the catalog, tariff draft, and certification manual for portal administration.",
  schema: z.object({}),
  http: { method: "GET" },
  run: async () => {
    await requirePortalRole("admin");
    const db = getDb();
    const requirements = await db.select({ id: schema.requirements.id, code: schema.requirements.code, area: schema.requirements.area, title: schema.requirements.title, instructions: schema.requirements.instructions, requestedEvidence: schema.requirements.requestedEvidence, bitaReference: schema.requirements.bitaReference, active: schema.requirements.active }).from(schema.requirements).orderBy(asc(schema.requirements.code));
    const areaOrder = ["Gobernanza", "Trabajadores", "Clientes", "Comunidad", "Medio Ambiente"];
    requirements.sort((left, right) => areaOrder.indexOf(left.area) - areaOrder.indexOf(right.area) || left.code.localeCompare(right.code, "es", { numeric: true }));
    const [tariffs] = await db.select().from(schema.certificationTariffs).where(eq(schema.certificationTariffs.id, "current")).limit(1);
    const [manual] = await db.select({ draftFileName: schema.certificationManuals.draftFileName, draftUploadedAt: schema.certificationManuals.draftUploadedAt, draftTitle: schema.certificationManuals.draftTitle, draftCode: schema.certificationManuals.draftCode, draftVersion: schema.certificationManuals.draftVersion, draftStatus: schema.certificationManuals.draftStatus, draftSections: schema.certificationManuals.draftSections, draftContentUpdatedBy: schema.certificationManuals.draftContentUpdatedBy, draftContentUpdatedAt: schema.certificationManuals.draftContentUpdatedAt, publishedFileName: schema.certificationManuals.publishedFileName, publishedTitle: schema.certificationManuals.publishedTitle, publishedCode: schema.certificationManuals.publishedCode, publishedVersion: schema.certificationManuals.publishedVersion, publishedStatus: schema.certificationManuals.publishedStatus, publishedAt: schema.certificationManuals.publishedAt }).from(schema.certificationManuals).where(eq(schema.certificationManuals.id, "current")).limit(1);
    return { requirements, tariffs: tariffs ?? null, manual: manual ?? null };
  },
});
