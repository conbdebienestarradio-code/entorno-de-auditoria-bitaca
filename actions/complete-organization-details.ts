import { defineAction, fail } from "@agent-native/core/action";
import { getRequestUserEmail } from "@agent-native/core/server/request-context";
import { getPortalRoles } from "../server/portal-roles.js";
import { and, eq, sql } from "drizzle-orm";
import { z } from "zod";

import { getDb, schema } from "../server/db.js";

export default defineAction({
  description: "Complete missing private organization registration details once.",
  schema: z.object({ organizationId: z.string().uuid(), entityType: z.enum(["empresa", "emprendimiento"]).optional(), hasRif: z.boolean().optional(), rif: z.string().trim().regex(/^[JGVEP]-\d{9}$/i).optional(), workerCount: z.number().int().min(0).max(10000000).optional(), annualRevenue: z.number().min(0).max(Number.MAX_SAFE_INTEGER).optional() }).refine(({ hasRif, rif }) => hasRif !== true || Boolean(rif), { path: ["rif"], message: "Ingresa un RIF válido cuando la organización cuenta con uno." }).refine(({ hasRif, rif }) => hasRif !== false || !rif, { path: ["rif"], message: "No ingreses un RIF si la organización no cuenta con uno." }),
  run: async ({ organizationId, entityType, hasRif, rif, workerCount, annualRevenue }) => {
    const email = getRequestUserEmail();
    if (!email) fail("Inicia sesión para completar los datos de la organización.", { statusCode: 401 });

    const db = getDb();
    const [organization] = await db.select({ id: schema.organizations.id, ownerEmail: schema.organizations.ownerEmail, entityType: schema.organizations.entityType, hasRif: schema.organizations.hasRif, rif: schema.organizations.rif, workerCount: schema.organizations.workerCount, annualRevenue: schema.organizations.annualRevenue, registrationDetailsCompleted: schema.organizations.registrationDetailsCompleted }).from(schema.organizations).where(eq(schema.organizations.id, organizationId)).limit(1);
    if (!organization) fail("No se encontró la organización.", { statusCode: 404 });
    const roles = await getPortalRoles({ email });
    if (organization.ownerEmail.toLowerCase() !== email.toLowerCase() && !roles.includes("admin")) fail("Solo la persona responsable o un administrador puede completar estos datos.", { statusCode: 403 });
    if (organization.registrationDetailsCompleted) fail("Los datos de registro ya fueron completados y no se pueden modificar.", { statusCode: 409 });

    const entityTypeValue = organization.entityType ?? entityType ?? null;
    const hasRifValue = organization.rif ? true : hasRif ?? organization.hasRif ?? null;
    const rifValue = organization.rif ?? (hasRifValue === true ? rif?.trim().toUpperCase() ?? null : null);
    const workerCountValue = organization.workerCount && organization.workerCount !== 0 ? organization.workerCount : workerCount ?? null;
    const annualRevenueValue = organization.annualRevenue ?? (annualRevenue === undefined ? null : String(annualRevenue));
    if (!entityTypeValue || hasRifValue === null || (hasRifValue && !rifValue) || workerCountValue === null || annualRevenueValue === null) {
      fail("Completa los datos pendientes antes de guardar.", { statusCode: 400 });
    }

    const canEditAnyOrganization = roles.includes("admin");
    const [updated] = await db.update(schema.organizations).set({
      entityType: entityTypeValue,
      hasRif: hasRifValue,
      rif: rifValue,
      workerCount: workerCountValue,
      annualRevenue: annualRevenueValue,
      registrationDetailsCompleted: true,
    }).where(and(eq(schema.organizations.id, organizationId), eq(schema.organizations.registrationDetailsCompleted, false), canEditAnyOrganization ? sql`true` : sql`lower(${schema.organizations.ownerEmail}) = lower(${email})`)).returning({ id: schema.organizations.id });
    if (!updated) fail("Los datos de registro ya fueron completados y no se pueden modificar.", { statusCode: 409 });

    return { registrationDetailsCompleted: true };
  },
});
