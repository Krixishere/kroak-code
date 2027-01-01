export const SERVICE_ICONS = ["web", "product", "system", "motion", "code", "brand"] as const;
export type ServiceIcon = (typeof SERVICE_ICONS)[number];

export type Social = { label: string; url: string };
export type Stat = { value: string; label: string };
export type Service = { title: string; description: string; icon: ServiceIcon };

export type Project = {
  id: string;
  title: string;
  category: string;
  year: string;
  description: string;
  tags: string[];
  url: string;
  /** A picture for the project's pane: an Assets file (/a/…) or an https address. Empty: no picture. */
  cover: string;
};

/** One line of "what I'm up to": a label ("Building"), what it is, and an optional link. */
export type NowItem = { label: string; value: string; url: string };

export type Profile = {
  name: string;
  /** Shown under the name, e.g. "@krix". Empty: your Discord username. */
  handle: string;
  /** A photo URL (https). Empty: your Discord avatar, or the krix mark. */
  avatar: string;
  /** A short line next to the presence dot, e.g. "shipping something new". */
  status: string;
  /** GitHub username: the page shows the latest activity. */
  github: string;
  /** Discord user ID: live status and what you're playing or listening to (via Lanyard). */
  discordId: string;
  /** A Spotify link (track, album or playlist) shown as "on repeat", with a playable preview. */
  spotify: string;
  role: string;
  location: string;
  timezone: string;
  available: boolean;
  headline: string;
  about: string;
  email: string;
};

/** Parts of the page the owner can switch off. An empty part hides itself too. */
export const SITE_SECTIONS = ["about", "now", "stats", "projects", "services", "skills", "socials", "wall"] as const;
export type SiteSection = (typeof SITE_SECTIONS)[number];

/** What moves on the site by itself, and the owner can switch off for everyone: the holiday decorations (lib/season)
 *  and the background (site/Scene). Each visitor can do the same for themselves (lib/settings). */
export const SITE_EFFECTS = ["decor", "scene"] as const;
export type SiteEffect = (typeof SITE_EFFECTS)[number];

export type Content = {
  /** Effects switched off for every visitor. */
  off: SiteEffect[];
  /** Switched off in Site content: not shown on the page (the content is kept). */
  hidden: SiteSection[];
  profile: Profile;
  now: NowItem[];
  stats: Stat[];
  skills: string[];
  services: Service[];
  projects: Project[];
  socials: Social[];
};

export const defaultContent: Content = {
  off: [],
  hidden: [],
  profile: {
    name: "krix",
    // Empty: taken from Discord when a Discord account is linked.
    handle: "",
    avatar: "",
    status: "building quiet, detailed things",
    github: "",
    // krix on Discord (krixishere). Site content can point it elsewhere.
    discordId: "837702591784812555",
    spotify: "",
    role: "Designer & Developer",
    location: "Poland",
    timezone: "Europe/Warsaw",
    available: true,
    headline: "I design and build websites and digital products where every detail counts — from motion to type.",
    about:
      "I work where design meets code. I start with an idea and finish with a product that is fast, polished and simply feels good to use. The details nobody notices are the ones that make the difference.",
    email: "hello@krix.dev",
  },
  now: [
    { label: "Building", value: "This site, again", url: "" },
    { label: "Learning", value: "WebGPU shaders", url: "" },
    { label: "Listening", value: "Lo-fi and too much synthwave", url: "" },
  ],
  stats: [
    { value: "6+", label: "Years of experience" },
    { value: "40+", label: "Projects shipped" },
    { value: "25", label: "Happy clients" },
  ],
  skills: [
    "Next.js",
    "React",
    "TypeScript",
    "Motion design",
    "UI / UX",
    "Figma",
    "WebGL",
    "Cloudflare",
    "Design systems",
    "Branding",
  ],
  services: [
    {
      icon: "web",
      title: "Websites",
      description: "Fast, animated websites that people remember. From the first sketch to launch.",
    },
    {
      icon: "product",
      title: "Digital products",
      description: "Web apps with considered UX — clear, responsive and accessible.",
    },
    {
      icon: "system",
      title: "Design systems",
      description: "Consistent components and tokens that help a team ship faster.",
    },
    {
      icon: "motion",
      title: "Motion & interaction",
      description: "Animation with a purpose: it guides the eye, gives feedback and feels good.",
    },
  ],
  projects: [
    {
      id: "monochrome",
      title: "Monochrome",
      category: "Product site",
      year: "2026",
      description: "Landing page for an audio brand with WebGL dithering and smooth scroll.",
      tags: ["Next.js", "WebGL", "Motion"],
      url: "#",
      cover: "",
    },
    {
      id: "atlas",
      title: "Atlas",
      category: "Web app",
      year: "2025",
      description: "Analytics dashboard for product teams — data you can read at a glance.",
      tags: ["React", "TypeScript", "Design system"],
      url: "#",
      cover: "",
    },
    {
      id: "nord",
      title: "Nord Studio",
      category: "Identity + website",
      year: "2025",
      description: "New identity and portfolio for an architecture studio.",
      tags: ["Branding", "Next.js"],
      url: "#",
      cover: "",
    },
    {
      id: "pulse",
      title: "Pulse",
      category: "E-commerce",
      year: "2024",
      description: "Clothing store where cart and checkout never reload the page.",
      tags: ["Next.js", "Cloudflare", "UX"],
      url: "#",
      cover: "",
    },
  ],
  socials: [
    { label: "GitHub", url: "https://github.com" },
    { label: "LinkedIn", url: "https://linkedin.com" },
    { label: "Dribbble", url: "https://dribbble.com" },
    { label: "Instagram", url: "https://instagram.com" },
  ],
};
