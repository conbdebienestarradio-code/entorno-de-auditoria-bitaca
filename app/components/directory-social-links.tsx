import { IconBrandFacebook, IconBrandInstagram, IconBrandLinkedin, IconBrandTiktok, IconBrandX, IconBrandYoutube } from "@tabler/icons-react";
import { socialNetworks, type DirectoryProfile } from "@/lib/directory-profile";

export const socialIcons = { facebook: IconBrandFacebook, instagram: IconBrandInstagram, x: IconBrandX, youtube: IconBrandYoutube, linkedin: IconBrandLinkedin, tiktok: IconBrandTiktok };

export default function DirectorySocialLinks({ links }: { links: DirectoryProfile["socials"] }) {
  return links.length ? <ul className="directory-social-links" aria-label="Redes sociales">{links.map(({ network, url }) => {
    const Icon = socialIcons[network];
    const label = socialNetworks[network].label;
    return <li key={network}><a href={url} aria-label={label} title={label} target="_blank" rel="noopener noreferrer"><Icon size={18} aria-hidden="true" /></a></li>;
  })}</ul> : null;
}
