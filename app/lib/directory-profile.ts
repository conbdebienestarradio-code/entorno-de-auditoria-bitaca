export const socialNetworks = {
  facebook: { label: "Facebook", hosts: ["facebook.com", "fb.com"] },
  instagram: { label: "Instagram", hosts: ["instagram.com"] },
  x: { label: "X", hosts: ["x.com", "twitter.com"] },
  youtube: { label: "YouTube", hosts: ["youtube.com", "youtu.be"] },
  linkedin: { label: "LinkedIn", hosts: ["linkedin.com"] },
  tiktok: { label: "TikTok", hosts: ["tiktok.com"] },
} as const;

export type SocialNetwork = keyof typeof socialNetworks;
export type DirectoryLogo = { contentType: "image/png" | "image/jpeg" | "image/webp"; base64: string };
export type DirectoryProfile = {
  website: string;
  mission: string;
  vision: string;
  socials: { network: SocialNetwork; url: string }[];
  logo: DirectoryLogo | null;
};
export type PublishedDirectoryProfile = DirectoryProfile & {
  name: string;
  sector: string | null;
  entityType: "empresa" | "emprendimiento";
  score: string;
};

export function getDirectoryWebsiteUrl(value: string) {
  const text = value.trim();
  if (!/^https?:\/\/[^/\\\s]/i.test(text)) return null;
  try {
    const url = new URL(text);
    return !url.username && !url.password ? text : null;
  } catch {
    return null;
  }
}

export const directoryLogoMaxBytes = 512 * 1024;
export const emptyDirectoryProfile: DirectoryProfile = { website: "", mission: "", vision: "", socials: [], logo: null };
