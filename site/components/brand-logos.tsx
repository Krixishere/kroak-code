// Official brand marks, as generated into brand-logos.data.ts (see scripts/build-brand-logos.mjs).
import { IconBrandLinkedin, IconBrandLinkedinFilled, IconWorld } from "@/components/keyline";
import { createElement, type ComponentType } from "react";
import { AI_LOGOS, SOCIAL_LOGOS } from "./brand-logos.data";
import { OFFICIAL_LOGOS } from "./official-logos.data";

export type LogoProps = { size?: number; stroke?: number; className?: string };

/** An AI company's mark: OpenAI, Claude, Gemini, NVIDIA, Zhipu… Coloured where the brand has colour. */
export function AiLogo({ brand, size = 16, className }: { brand: string; size?: number; className?: string }) {
  const logo = AI_LOGOS[brand];
  if (!logo) return null;
  return (
    <svg
      viewBox={logo.viewBox}
      width={size}
      height={size}
      fill="currentColor"
      fillRule="evenodd"
      aria-hidden="true"
      className={className}
      style={{ flex: "none" }}
      dangerouslySetInnerHTML={{ __html: logo.inner }}
    />
  );
}

const social = new Map<string, ComponentType<LogoProps>>();
function socialComponent(slug: string): ComponentType<LogoProps> | null {
  const logo = SOCIAL_LOGOS[slug];
  if (!logo) return null;
  if (!social.has(slug)) {
    const Logo = ({ size = 16, className }: LogoProps) => (
      <svg viewBox="0 0 24 24" width={size} height={size} fill="currentColor" aria-hidden="true" className={className} style={{ flex: "none" }}>
        <path d={logo.path} />
      </svg>
    );
    Logo.displayName = `${logo.title}Logo`;
    social.set(slug, Logo);
  }
  return social.get(slug) ?? null;
}

const isX = (l: string) => l === "x" || l.includes("twitter") || /^(?:https?:\/\/)?(?:www\.)?x\.com(?:\/|$)/.test(l);

/** A social network's mark from its name or URL ("GitHub", "x.com/krix"…). LinkedIn's own mark isn't freely licensed, so it uses Tabler's. */
export function socialLogo(label: string): ComponentType<LogoProps> {
  const l = label.toLowerCase();
  if (l.includes("linkedin")) return IconBrandLinkedin as ComponentType<LogoProps>;
  if (isX(l)) return socialComponent("x") ?? (IconWorld as ComponentType<LogoProps>);
  for (const slug of Object.keys(SOCIAL_LOGOS)) {
    if (slug !== "x" && l.includes(slug)) return socialComponent(slug) ?? (IconWorld as ComponentType<LogoProps>);
  }
  return IconWorld as ComponentType<LogoProps>;
}

// ---------- full-colour brand tiles ----------

/** Discord's and GitHub's marks straight from their owners (scripts/fetch-official-logos.mjs). */
const official = new Map<string, ComponentType<LogoProps>>();
function officialComponent(brand: "discord" | "github"): ComponentType<LogoProps> {
  if (!official.has(brand)) {
    const logo = OFFICIAL_LOGOS[brand];
    const [, , w, h] = logo.viewBox.split(" ").map(Number);
    const Logo = ({ size = 16, className }: LogoProps) => (
      <svg viewBox={logo.viewBox} width={size} height={(size * h) / w} fill="currentColor" aria-hidden="true" className={className} style={{ flex: "none" }}>
        {logo.paths.map((d, i) => (
          <path key={i} d={d} fillRule="evenodd" clipRule="evenodd" />
        ))}
      </svg>
    );
    Logo.displayName = `${brand}OfficialLogo`;
    official.set(brand, Logo);
  }
  return official.get(brand)!;
}

export type Brand = { slug: string; Logo: ComponentType<LogoProps>; /** Tile background (a colour or gradient). */ bg: string; /** Logo colour on that tile. */ fg: string };

/** How light a hex colour is, 0 to 1. */
const lightness = (hex: string) => {
  const n = parseInt(hex, 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => v / 255);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

/**
 * A network's full-colour tile from its name or URL: the official mark on the brand's own colour.
 * Black brands (X, GitHub, TikTok, Roblox…) get a white tile so they show on a dark page; bright ones get a dark mark.
 */
export function socialBrand(label: string): Brand {
  const l = label.toLowerCase();
  if (l.includes("linkedin")) return { slug: "linkedin", Logo: IconBrandLinkedinFilled as ComponentType<LogoProps>, bg: "#0A66C2", fg: "#ffffff" };
  if (l.includes("discord")) return { slug: "discord", Logo: officialComponent("discord"), bg: "#5865F2", fg: "#ffffff" };
  if (l.includes("github")) return { slug: "github", Logo: officialComponent("github"), bg: "#ffffff", fg: "#0d1117" };
  if (l.includes("instagram"))
    return {
      slug: "instagram",
      Logo: socialComponent("instagram")!,
      bg: "radial-gradient(circle at 30% 107%, #fdf497 0%, #fdf497 5%, #fd5949 45%, #d6249f 60%, #285aeb 90%)",
      fg: "#ffffff",
    };
  const slug =
    isX(l) ? "x" : Object.keys(SOCIAL_LOGOS).find((s) => s !== "x" && l.includes(s));
  const logo = slug ? SOCIAL_LOGOS[slug] : undefined;
  if (!slug || !logo) return { slug: "web", Logo: IconWorld as ComponentType<LogoProps>, bg: "#262626", fg: "#e6e6e6" };
  const light = lightness(logo.hex);
  if (light < 0.12) return { slug, Logo: socialComponent(slug)!, bg: "#ffffff", fg: `#${logo.hex === "000000" ? "000000" : logo.hex}` };
  return { slug, Logo: socialComponent(slug)!, bg: `#${logo.hex}`, fg: light > 0.45 ? "#000000" : "#ffffff" };
}

/** The full-colour tile itself: the brand's mark on its own colour. */
export function BrandTile({ label, size = 17, className = "" }: { label: string; size?: number; className?: string }) {
  const b = socialBrand(label);
  return (
    <span className={className} data-brand={b.slug} style={{ background: b.bg, color: b.fg }} aria-hidden="true">
      {createElement(b.Logo, { size })}
    </span>
  );
}
