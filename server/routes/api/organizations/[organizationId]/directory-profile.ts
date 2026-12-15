import { eq } from "drizzle-orm";
import { assertBodySize, createError, defineEventHandler, getRouterParam, readBody, setResponseHeader } from "h3";
import { z } from "zod";

import { emptyDirectoryProfile } from "../../../../../app/lib/directory-profile";
import { getDb, schema } from "../../../../db";
import { directoryProfileSchema } from "../../../../directory-profile-schema";
import { requirePaymentActor, requirePaymentOrganizationAccess } from "../../../../payment-access";

export default defineEventHandler(async (event) => {
  setResponseHeader(event, "Cache-Control", "private, no-store");
  const method = event.req.method;
  if (method !== "GET" && method !== "PUT") throw createError({ statusCode: 405, statusMessage: "Método no permitido." });
  const actor = await requirePaymentActor(event, method === "PUT");
  const id = z.uuid().safeParse(getRouterParam(event, "organizationId"));
  if (!id.success) throw createError({ statusCode: 400, statusMessage: "Organización no válida." });
  await requirePaymentOrganizationAccess(id.data, actor, method === "GET" ? "read" : "owner");
  const db = getDb();

  const profiles = schema.directoryProfiles;
  if (method === "GET") {
    const [profile] = await db.select({ draft: profiles.draft }).from(profiles).where(eq(profiles.organizationId, id.data));
    return { profile: profile?.draft ?? emptyDirectoryProfile };
  }

  await assertBodySize(event, 768 * 1024);
  const draft = directoryProfileSchema.safeParse(await readBody(event));
  if (!draft.success) throw createError({ statusCode: 400, statusMessage: "Revisa el logo, los textos y que cada enlace corresponda a su red social." });
  await db.insert(profiles).values({ organizationId: id.data, draft: draft.data }).onConflictDoUpdate({ target: profiles.organizationId, set: { draft: draft.data } });
  return { profile: draft.data };
});
