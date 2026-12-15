import { eq } from "drizzle-orm";
import { assertBodySize, createError, defineEventHandler, getRouterParam, readBody, setResponseHeader } from "h3";
import { z } from "zod";

import { directoryLogoMaxBytes, emptyDirectoryProfile, socialNetworks } from "../../../../../app/lib/directory-profile";
import { getDb, schema } from "../../../../db";
import { requirePaymentActor } from "../../../../payment-access";

const website = z.string().trim().max(2048).refine((text) => {
  const url = URL.parse(text);
  return url && /^https?:\/\/[^/\\\s]/i.test(text) && !url.username && !url.password;
});
const logoSchema = z.object({
  contentType: z.enum(["image/png", "image/jpeg", "image/webp"]),
  base64: z.string().max(Math.ceil(directoryLogoMaxBytes / 3) * 4).regex(/^[A-Za-z0-9+/]+={0,2}$/),
}).refine(({ contentType, base64 }) => {
  const bytes = Buffer.from(base64, "base64");
  if (bytes.length > directoryLogoMaxBytes || bytes.toString("base64") !== base64) return false;
  if (contentType === "image/png") return bytes.subarray(0, 8).toString("hex") === "89504e470d0a1a0a";
  if (contentType === "image/jpeg") return bytes.subarray(0, 3).toString("hex") === "ffd8ff";
  return bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP";
});
const profileSchema = z.object({
  website: website.or(z.literal("")),
  mission: z.string().trim().max(2000),
  vision: z.string().trim().max(2000),
  socials: z.array(z.object({ network: z.enum(Object.keys(socialNetworks) as (keyof typeof socialNetworks)[]), url: website })).max(Object.keys(socialNetworks).length).refine((links) => {
    const networks = new Set(links.map(({ network }) => network));
    return networks.size === links.length && links.every(({ network, url }) => {
      const parsed = URL.parse(url);
      return parsed !== null && parsed.pathname.length > 1 && socialNetworks[network].hosts.some((host) => parsed.hostname === host || parsed.hostname.endsWith(`.${host}`));
    });
  }),
  logo: logoSchema.nullable(),
});

export default defineEventHandler(async (event) => {
  setResponseHeader(event, "Cache-Control", "private, no-store");
  const method = event.req.method;
  if (method !== "GET" && method !== "PUT") throw createError({ statusCode: 405, statusMessage: "Método no permitido." });
  const { email, roles } = await requirePaymentActor(event, method === "PUT");
  const id = z.uuid().safeParse(getRouterParam(event, "organizationId"));
  if (!id.success) throw createError({ statusCode: 400, statusMessage: "Organización no válida." });
  const db = getDb();
  const [organization] = await db.select({ ownerEmail: schema.organizations.ownerEmail }).from(schema.organizations).where(eq(schema.organizations.id, id.data));
  if (!organization) throw createError({ statusCode: 404, statusMessage: "No se encontró la organización." });
  const canEdit = roles.includes("admin") || email.toLowerCase() === organization.ownerEmail.toLowerCase();
  if (!canEdit && (method === "PUT" || !roles.includes("auditor"))) throw createError({ statusCode: 403, statusMessage: "No tienes acceso a esta ficha." });

  const profiles = schema.directoryProfiles;
  if (method === "GET") {
    const [profile] = await db.select({ draft: profiles.draft }).from(profiles).where(eq(profiles.organizationId, id.data));
    return { profile: profile?.draft ?? emptyDirectoryProfile };
  }

  await assertBodySize(event, 768 * 1024);
  const draft = profileSchema.safeParse(await readBody(event));
  if (!draft.success) throw createError({ statusCode: 400, statusMessage: "Revisa el logo, los textos y que cada enlace corresponda a su red social." });
  await db.insert(profiles).values({ organizationId: id.data, draft: draft.data }).onConflictDoUpdate({ target: profiles.organizationId, set: { draft: draft.data } });
  return { profile: draft.data };
});
