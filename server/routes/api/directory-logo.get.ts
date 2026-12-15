import { and, eq, sql } from "drizzle-orm";
import { createError, defineEventHandler, getQuery, setResponseHeader } from "h3";
import { z } from "zod";

import type { DirectoryLogo } from "../../../app/lib/directory-profile";
import { getDb, schema } from "../../db";

export default defineEventHandler(async (event) => {
  setResponseHeader(event, "Cache-Control", "no-store");
  const id = z.uuid().safeParse(getQuery(event).id);
  if (!id.success) throw createError({ statusCode: 404, statusMessage: "Logo no publicado." });
  const { directoryProfiles: profiles, organizations } = schema;
  const [entry] = await getDb().select({ logo: sql<DirectoryLogo | null>`${profiles.published}->'logo'` })
    .from(profiles).innerJoin(organizations, eq(organizations.id, profiles.organizationId))
    .where(and(eq(profiles.organizationId, id.data), eq(organizations.certificationStatus, "aprobada")));
  if (!entry?.logo) throw createError({ statusCode: 404, statusMessage: "Logo no publicado." });
  setResponseHeader(event, "Content-Type", entry.logo.contentType);
  setResponseHeader(event, "X-Content-Type-Options", "nosniff");
  return Buffer.from(entry.logo.base64, "base64");
});
