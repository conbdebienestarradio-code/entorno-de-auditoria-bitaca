import { defineAction } from "@agent-native/core";
import { and, asc, eq, isNotNull, sql } from "drizzle-orm";
import { z } from "zod";

import type { PublishedDirectoryProfile } from "../app/lib/directory-profile";
import { getDb, schema } from "../server/db.js";

export default defineAction({
  description: "List only the public snapshots of certified organizations.",
  schema: z.object({}),
  http: { method: "GET" },
  requiresAuth: false,
  run: async () => {
    const { directoryProfiles: profiles, organizations } = schema;
    return getDb().select({
      id: profiles.organizationId,
      profile: sql<Omit<PublishedDirectoryProfile, "logo">>`${profiles.published} - 'logo'`,
      hasLogo: sql<boolean>`${profiles.published}->>'logo' IS NOT NULL`,
    }).from(profiles).innerJoin(organizations, eq(organizations.id, profiles.organizationId))
      .where(and(eq(organizations.certificationStatus, "aprobada"), isNotNull(profiles.published)))
      .orderBy(asc(sql`${profiles.published}->>'name'`));
  },
});
