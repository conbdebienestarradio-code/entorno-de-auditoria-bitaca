import { z } from "zod";

import { directoryLogoMaxBytes, getDirectoryWebsiteUrl, socialNetworks } from "../app/lib/directory-profile";

const website = z.string().trim().max(2048).refine((text) => getDirectoryWebsiteUrl(text) !== null, "Ingresa un enlace web válido que comience con http:// o https://.");
const logoSchema = z.object({
  contentType: z.enum(["image/png", "image/jpeg", "image/webp"]),
  base64: z.string().max(Math.ceil(directoryLogoMaxBytes / 3) * 4).regex(/^[A-Za-z0-9+/]+={0,2}$/),
}).refine(({ contentType, base64 }) => {
  const bytes = Buffer.from(base64, "base64");
  if (bytes.length > directoryLogoMaxBytes || bytes.toString("base64") !== base64) return false;
  if (contentType === "image/png") return bytes.subarray(0, 8).toString("hex") === "89504e470d0a1a0a";
  if (contentType === "image/jpeg") return bytes.subarray(0, 3).toString("hex") === "ffd8ff";
  return bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP";
}, "Selecciona un logo válido en PNG, JPG o WebP de hasta 512 KB.");

export const directoryProfileSchema = z.object({
  website: website.or(z.literal("")),
  mission: z.string().trim().max(2000),
  vision: z.string().trim().max(2000),
  socials: z.array(z.object({ network: z.enum(Object.keys(socialNetworks) as (keyof typeof socialNetworks)[]), url: website })).max(Object.keys(socialNetworks).length).refine((links) => {
    const networks = new Set(links.map(({ network }) => network));
    return networks.size === links.length && links.every(({ network, url }) => {
      const parsed = URL.parse(url);
      return parsed !== null && parsed.pathname.length > 1 && socialNetworks[network].hosts.some((host) => parsed.hostname === host || parsed.hostname.endsWith(`.${host}`));
    });
  }, "Cada enlace debe corresponder a la red social seleccionada."),
  logo: logoSchema.nullable(),
});
