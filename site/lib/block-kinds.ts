// Every block a subpage can be built from, in one table: its fields and their limits, what an empty one starts with, and
// an example. The editor's forms, the cleaning before a save, the search and Kroak's tool all read it, so a new kind of
// block is a row here and a drawing in components/site/blocks. Safe to import in the browser.

import { EFFECT_LIST } from "./code/effects/list";

type Line = { as: "line"; label: string; max: number; hint?: string; like?: string };
type Area = { as: "area"; label: string; max: number; rows: number; hint?: string; /** Markdown, or code in a fixed-width face. */ kind?: "md" | "code" };
type Link = { as: "link"; label: string; /** Without it the part makes no sense. */ must?: boolean; hint?: string };
type Picture = { as: "picture"; label: string; wide?: boolean };
type Pick<O extends Record<string, string>> = { as: "pick"; label: string; /** The first is what it starts with. */ options: O };
type Flag = { as: "flag"; label: string; hint: string; on?: boolean };
type Num = { as: "number"; label: string; min: number; max: number; step: number; start: number };
type When = { as: "when"; label: string };
type Simple = Line | Area | Link | Picture | Pick<Record<string, string>> | Flag | Num | When;
type Items<F extends Record<string, Simple>> = { as: "items"; /** One of them: "card". */ one: string; max: number; fields: F; /** How many an empty block starts with. */ start: number };
export type FieldSpec = Simple | Items<Record<string, Simple>>;
export type Fields = Record<string, FieldSpec>;

type Value<F> = F extends { as: "flag" } ? boolean : F extends { as: "number" } ? number : F extends { as: "pick"; options: infer O } ? keyof O & string : F extends { as: "items"; fields: infer G } ? { [K in keyof G]: Value<G[K]> }[] : string;
export type Values<F> = { [K in keyof F]: Value<F[K]> };

const line = (label: string, max = 80, more: Partial<Line> = {}): Line => ({ as: "line", label, max, ...more });
const area = (label: string, max = 400, rows = 3, more: Partial<Area> = {}): Area => ({ as: "area", label, max, rows, ...more });
const md = (label: string, max = 2000, rows = 5): Area => area(label, max, rows, { kind: "md" });
const link = (label = "Link, if it leads somewhere", more: Partial<Link> = {}): Link => ({ as: "link", label, ...more });
const picture = (label = "Picture", wide = false): Picture => ({ as: "picture", label, wide });
const pick = <O extends Record<string, string>>(label: string, options: O): Pick<O> => ({ as: "pick", label, options });
const flag = (label: string, hint: string, on = false): Flag => ({ as: "flag", label, hint, on });
const num = (label: string, min: number, max: number, start: number, step = 1): Num => ({ as: "number", label, min, max, start, step });
const when = (label: string): When => ({ as: "when", label });
const items = <F extends Record<string, Simple>>(one: string, fields: F, max = 12, start = 1): Items<F> => ({ as: "items", one, max, fields, start });
const alt = line("What is in it", 200);

export const GROUPS = { words: "Words", pictures: "Pictures", cards: "Cards", numbers: "Numbers and facts", play: "To play with", motion: "In motion", reach: "Links and media" } as const;
export type Group = keyof typeof GROUPS;

type Kind<F extends Fields> = { name: string; group: Group; note: string; fields: F; /** What the picker shows it with. A new block starts with it too, unless `empty`. */ like: Partial<Values<F>>; empty?: boolean };
const kind = <F extends Fields>(name: string, group: Group, note: string, fields: F, like: Partial<Values<F>>, empty = false): Kind<F> => ({ name, group, note, fields, like, empty });

const LOREM = "Two or three sentences that say it plainly. What it is, who it is for, and why it matters to them.";
const three = (title: string) => [1, 2, 3].map((n) => ({ title: `${title} ${n}`, text: "What someone gets.", url: "" }));

export const KINDS = {
  // ---------- words ----------
  heading: kind("Heading", "words", "A big or a small one", { text: line("Heading", 140), size: pick("Size", { big: "Big", small: "Small" }) }, { text: "What I make", size: "big" }, true),
  text: kind("Text", "words", "Paragraphs, links and lists", { text: md("Text", 12000, 9) }, { text: `${LOREM}\n\n- **Bold** and *italic*\n- [Links](/) and lists` }, true),
  lead: kind("Statement", "words", "Lights up word by word as you scroll", { text: area("Text", 400, 4) }, { text: "I build small things for the web, and I care about how they feel in your hand." }),
  columns: kind("Two columns", "words", "Text side by side", { left: md("On the left"), right: md("On the right") }, { left: `**Before**\n\n${LOREM}`, right: `**After**\n\n${LOREM}` }),
  quote: kind("Quote", "words", "Somebody’s words, large", { text: area("Quote", 600, 4), by: line("Who said it") }, { text: "A sentence worth repeating.", by: "Who said it" }, true),
  note: kind("Note", "words", "A box that stands out", { look: pick("Kind", { tip: "Tip", info: "Good to know", warning: "Careful" }), title: line("Title"), text: md("Text", 1000, 3) }, { look: "tip", title: "One thing first", text: "Say what the reader should know before they go on." }),
  checks: kind("Ticks and crosses", "words", "What is in and what isn’t", { items: items("line", { text: line("Text", 160), yes: flag("Included", "Off: a cross instead of a tick", true) }, 24, 3) }, { items: [{ text: "Works on a phone", yes: true }, { text: "A month of fixes", yes: true }, { text: "Hosting", yes: false }] }),
  terms: kind("Terms", "words", "Words and what they mean", { items: items("term", { term: line("Term"), text: area("Meaning", 500) }, 24, 2) }, { items: [{ term: "Draft", text: "A version to talk about. Nothing in it is final." }, { term: "Launch", text: "The day everybody can see it." }] }),
  letters: kind("Huge word", "words", "One word from edge to edge", { text: line("Word", 24) }, { text: "Hello" }),
  code: kind("Code", "words", "One piece of code", { text: area("Code", 8000, 10, { kind: "code" }) }, { text: 'const hello = (name) => `Hi, ${name}`;\nhello("you");' }, true),
  files: kind("Code in tabs", "words", "Several files, with a copy button", { items: items("file", { name: line("Name of the file", 40), text: area("Code", 6000, 7, { kind: "code" }) }, 6) }, { items: [{ name: "index.js", text: 'import { run } from "./app";\nrun();' }, { name: "app.js", text: "export const run = () => {\n  console.log(\"on\");\n};" }] }),
  divider: kind("Divider", "words", "Between two parts", { look: pick("Look", { dots: "Dots", line: "Line", space: "Only room" }) }, {}),

  // ---------- pictures ----------
  image: kind("Picture", "pictures", "One, with a caption", { src: picture("Picture", true), alt: line("What is in it", 200, { hint: "Read aloud to people who can’t see it" }), caption: line("Caption", 200), wide: flag("Full width", "From edge to edge of the page") }, { caption: "What this shows" }, true),
  gallery: kind("Gallery", "pictures", "A grid of pictures", { items: items("picture", { src: picture(), alt }, 12, 0) }, { items: [{ src: "", alt: "" }, { src: "", alt: "" }, { src: "", alt: "" }] }, true),
  beside: kind("Picture and text", "pictures", "Side by side", { src: picture(), alt, title: line("Title"), text: md("Text"), side: pick("Picture on the", { left: "Left", right: "Right" }) }, { title: "How it started", text: LOREM }),
  cover: kind("Picture with words", "pictures", "Words over a wide picture", { src: picture("Picture", true), alt, title: line("Title"), text: area("Text", 300), label: line("Button", 40), url: link("Where the button leads") }, { title: "Look closer", text: "One line that belongs to this picture.", label: "See more", url: "/" }),
  slides: kind("Slideshow", "pictures", "Swipe from one to the next", { items: items("picture", { src: picture(), alt, caption: line("Caption", 200) }, 16, 3) }, { items: [{ src: "", alt: "", caption: "First" }, { src: "", alt: "", caption: "Second" }, { src: "", alt: "", caption: "Third" }] }),
  compare: kind("Before and after", "pictures", "Drag the line between two pictures", { before: picture("Before"), after: picture("After"), left: line("Name of the first", 30), right: line("Name of the second", 30) }, { left: "Before", right: "After" }),
  strip: kind("Film strip", "pictures", "Pictures passing by", { items: items("picture", { src: picture(), alt }, 16, 3) }, { items: [1, 2, 3, 4].map(() => ({ src: "", alt: "" })) }),
  pile: kind("Pile of pictures", "pictures", "Throw the top one aside to see the next", { items: items("picture", { src: picture(), alt }, 12, 3) }, { items: [1, 2, 3].map(() => ({ src: "", alt: "" })) }),
  points: kind("Picture with points", "pictures", "Press a point to read about it", { src: picture("Picture", true), alt, items: items("point", { title: line("Title"), text: area("Text", 300, 2), x: num("From the left, %", 0, 100, 50), y: num("From the top, %", 0, 100, 50) }, 12) }, { items: [{ title: "Here", text: "What this part does.", x: 30, y: 40 }, { title: "And here", text: "What that part does.", x: 68, y: 62 }] }),
  window: kind("In a window", "pictures", "A picture as if in a browser", { src: picture("Picture", true), alt, url: line("Address in the bar", 80) }, { url: "krixishere.org" }),
  phone: kind("On a phone", "pictures", "A picture on a phone, text beside it", { src: picture("Picture, tall"), alt, title: line("Title"), text: md("Text") }, { title: "In your pocket", text: LOREM }),

  // ---------- cards ----------
  cards: kind("Cards", "cards", "Titles with a line of text", { items: items("card", { title: line("Title"), text: area("Text"), url: link() }) }, { items: three("Card") }, true),
  flip: kind("Cards that turn", "cards", "Press one to read its back", { items: items("card", { title: line("Front"), text: area("Back", 300), }, 12, 3) }, { items: [{ title: "Fast", text: "Pages open before you notice." }, { title: "Small", text: "Nothing in it that isn’t used." }, { title: "Yours", text: "You get the code and keep it." }] }),
  tilt: kind("Leaning cards", "cards", "They lean after the pointer", { items: items("card", { title: line("Title"), text: area("Text", 300), url: link() }, 9, 3) }, { items: three("Card") }),
  lit: kind("Lit cards", "cards", "Dots light up near the pointer", { items: items("card", { title: line("Title"), text: area("Text", 300), url: link() }, 12, 3) }, { items: three("Card") }),
  posters: kind("Picture cards", "cards", "Pictures with a title", { items: items("card", { src: picture(), alt, title: line("Title"), text: area("Text", 200, 2), url: link() }, 12, 3) }, { items: [1, 2, 3].map((n) => ({ src: "", alt: "", title: `Project ${n}`, text: "One line about it", url: "" })) }),
  tiles: kind("Tiles", "cards", "Boxes of different sizes", { items: items("tile", { title: line("Title"), text: area("Text", 300), src: picture("Picture behind, if any"), size: pick("Size", { small: "Small", wide: "Wide", tall: "Tall" }) }, 12, 4) }, { items: [{ title: "Wide", text: "The one that matters.", src: "", size: "wide" }, { title: "Small", text: "A fact.", src: "", size: "small" }, { title: "Small", text: "Another.", src: "", size: "small" }, { title: "Wide", text: "The rest of it.", src: "", size: "wide" }] }),
  plans: kind("Plans", "cards", "Prices side by side", { items: items("plan", { title: line("Name", 40), price: line("Price", 20), per: line("For", 30, { like: "a month" }), text: area("What is in it, one thing per line", 600, 4), label: line("Button", 40), url: link("Where the button leads"), best: flag("Stands out", "For the one most people should take") }, 4, 2) }, { items: [{ title: "Small", price: "$—", per: "once", text: "One page\nTwo rounds of changes", label: "Ask about it", url: "/#links", best: false }, { title: "Whole", price: "$—", per: "once", text: "Up to six pages\nAn admin panel\nA month of fixes", label: "Ask about it", url: "/#links", best: true }] }),
  people: kind("People", "cards", "Faces, names and what they do", { items: items("person", { src: picture("Photo"), name: line("Name", 60), role: line("What they do", 80), url: link() }, 16, 3) }, { items: [{ src: "", name: "First Name", role: "Design", url: "" }, { src: "", name: "Second Name", role: "Code", url: "" }, { src: "", name: "Third Name", role: "Sound", url: "" }] }),
  reviews: kind("Reviews", "cards", "What people said, with stars", { items: items("review", { text: area("What they said", 500), by: line("Who", 60), stars: num("Stars", 0, 5, 5) }, 12, 2) }, { items: [{ text: "[What they said, word for word]", by: "[Name]", stars: 5 }, { text: "[Another one]", by: "[Name]", stars: 5 }] }),
  deck: kind("Deck of cards", "cards", "Swipe through them one by one", { items: items("card", { title: line("Title"), text: area("Text", 300) }, 16, 3) }, { items: [{ title: "Swipe me", text: "Left or right, or press the arrows." }, { title: "Then me", text: "Each card holds one thought." }, { title: "And me", text: "After the last comes the first." }] }),
  panels: kind("Unfolding panels", "cards", "One opens, the others make room", { items: items("panel", { title: line("Title", 40), text: area("Text", 300), src: picture("Picture behind, if any") }, 6, 3) }, { items: [{ title: "Plan", text: "We talk, I draw.", src: "" }, { title: "Build", text: "You watch it grow.", src: "" }, { title: "Launch", text: "It goes live.", src: "" }] }),

  // ---------- numbers ----------
  stats: kind("Numbers", "numbers", "They count up when they come into view", { items: items("number", { value: line("Number", 16, { like: "120+" }), label: line("What it counts", 60) }, 8, 3) }, { items: [{ value: "12", label: "projects" }, { value: "3", label: "years" }, { value: "99%", label: "uptime" }] }),
  bars: kind("Bar chart", "numbers", "Bars that grow, longest at full width", { title: line("Title"), unit: line("Unit", 12, { like: "%" }), items: items("bar", { label: line("Name", 40), value: num("Value", 0, 1e9, 0, 0.01) }, 12, 3) }, { title: "Hours a week", unit: " h", items: [{ label: "Code", value: 22 }, { label: "Design", value: 12 }, { label: "Coffee", value: 5 }] }),
  rings: kind("Percentages", "numbers", "Rings that fill", { items: items("ring", { label: line("Name", 40), value: num("Percent", 0, 100, 50) }, 8, 3) }, { items: [{ label: "Done", value: 80 }, { label: "Tested", value: 55 }, { label: "Written", value: 30 }] }),
  goal: kind("Goal", "numbers", "How far along something is", { title: line("What for"), now: num("So far", 0, 1e9, 0, 0.01), goal: num("Goal", 1, 1e9, 100, 0.01), unit: line("Unit", 12) }, { title: "Towards version 2", now: 64, goal: 100, unit: "%" }),
  table: kind("Table", "numbers", "Press a column to sort by it", { text: area("Rows", 6000, 6, { hint: "One row per line, the columns with | between. The first row names them." }) }, { text: "Name | Size | Year\nFirst | 12 kB | 2024\nSecond | 8 kB | 2025\nThird | 20 kB | 2026" }),
  versus: kind("Comparison", "numbers", "Two things, line by line", { left: line("First", 40), right: line("Second", 40), items: items("line", { what: line("What", 80), a: line("First", 60, { hint: "yes, no, or a few words" }), b: line("Second", 60) }, 20, 3) }, { left: "By hand", right: "With this", items: [{ what: "Setup", a: "an hour", b: "a minute" }, { what: "Updates by itself", a: "no", b: "yes" }, { what: "Works offline", a: "yes", b: "yes" }] }),
  steps: kind("Steps", "numbers", "In order, numbered", { items: items("step", { title: line("Title"), text: area("Text") }, 12, 3) }, { items: [{ title: "Write to me", text: "Say what you need in two sentences." }, { title: "We talk", text: "You get a plan and a price." }, { title: "I build it", text: "You see it from the first day." }] }),
  timeline: kind("Timeline", "numbers", "What happened when", { items: items("moment", { when: line("When", 30), title: line("Title"), text: area("Text") }, 24, 3) }, { items: [{ when: "2024", title: "The first one", text: "It was small and it worked." }, { when: "2025", title: "More people", text: "" }, { when: "2026", title: "This page", text: "" }] }),
  countdown: kind("Countdown", "numbers", "Days, hours, minutes and seconds to a moment", { title: line("To what"), when: when("When"), after: line("What it says afterwards") }, { title: "The new version", after: "It’s out." }),
  clocks: kind("Clocks", "numbers", "The time in other places", { items: items("place", { city: line("Place", 40), zone: line("Time zone", 40, { like: "Europe/Warsaw" }) }, 6, 2) }, { items: [{ city: "Warsaw", zone: "Europe/Warsaw" }, { city: "New York", zone: "America/New_York" }, { city: "Tokyo", zone: "Asia/Tokyo" }] }),
  hours: kind("Opening hours", "numbers", "Says by itself whether it’s open now", { zone: line("Time zone", 40, { like: "Europe/Warsaw" }), mon: line("Monday", 40, { hint: "9:00–17:00, or empty when closed" }), tue: line("Tuesday", 40), wed: line("Wednesday", 40), thu: line("Thursday", 40), fri: line("Friday", 40), sat: line("Saturday", 40), sun: line("Sunday", 40) }, { zone: "Europe/Warsaw", mon: "9:00–17:00", tue: "9:00–17:00", wed: "9:00–17:00", thu: "9:00–17:00", fri: "9:00–15:00" }),
  rows: kind("Prices", "numbers", "A list with prices, like a menu", { items: items("line", { title: line("Name"), text: line("A few words more", 160), price: line("Price", 24) }, 40, 3) }, { items: [{ title: "First thing", text: "What it includes", price: "$—" }, { title: "Second thing", text: "", price: "$—" }] }),

  // ---------- to play with ----------
  questions: kind("Questions", "play", "Answers that fold out", { items: items("question", { q: line("Question", 160), a: md("Answer", 2000, 4) }, 24) }, { items: [{ q: "How long does it take?", a: "Say it in days." }, { q: "What does it cost?", a: "A number." }, { q: "Can I change it later?", a: "Yes." }] }, true),
  tabs: kind("Tabs", "play", "Several texts in one place", { items: items("tab", { title: line("Tab", 30), text: md("Text", 3000, 5) }, 8, 2) }, { items: [{ title: "For you", text: LOREM }, { title: "For a team", text: "The same, with more people." }] }),
  more: kind("Read more", "play", "A long text that opens on a press", { text: md("Always there", 2000, 4), more: md("After a press", 8000, 6), label: line("Button", 40) }, { text: LOREM, more: "And here is the rest of it, for whoever wants to know.", label: "Read more" }),
  price: kind("Price calculator", "play", "Visitors pick what they want and see the price", { title: line("Title"), money: line("Currency", 6), base: num("Price to begin with", 0, 1e7, 0, 0.01), each: num("For every piece", 0, 1e7, 0, 0.01), piece: line("What a piece is", 30, { like: "page" }), least: num("Fewest pieces", 0, 1000, 1), most: num("Most pieces", 1, 1000, 10), items: items("extra", { label: line("Extra", 60), price: num("Price", 0, 1e7, 0, 0.01) }, 12, 1) }, { title: "What would it cost?", money: "$", base: 100, each: 40, piece: "page", least: 1, most: 12, items: [{ label: "An admin panel", price: 150 }, { label: "Animations", price: 80 }] }),
  quiz: kind("Quiz", "play", "Questions with one right answer", { items: items("question", { q: line("Question", 160), right: line("The right answer", 100), wrong: area("Wrong answers, one per line", 400), why: line("Why, afterwards", 200) }, 12, 1) }, { items: [{ q: "Which of these is a shade of grey?", right: "Dots of black on white", wrong: "Blue\nGreen", why: "From far enough away, dots are grey." }] }),
  todo: kind("Checklist", "play", "Visitors tick things off; their browser remembers", { items: items("thing", { text: line("Text", 160) }, 30, 3) }, { items: [{ text: "Pick a name" }, { text: "Write one sentence about it" }, { text: "Send it to me" }] }),
  finder: kind("List to search", "play", "A long list with a search field", { items: items("line", { title: line("Title"), text: line("A few words more", 200), url: link() }, 60, 3) }, { items: [{ title: "Apple", text: "A fruit", url: "" }, { title: "Anchor", text: "Holds a boat", url: "" }, { title: "Bridge", text: "Goes over", url: "" }] }),
  draw: kind("Pick one for me", "play", "A press draws one at random", { label: line("Button", 40), items: items("thing", { text: line("Text", 80) }, 40, 3) }, { label: "Pick one", items: ["Make tea", "Go for a walk", "Write that mail", "Sleep"].map((text) => ({ text })) }),
  hidden: kind("Under the dots", "play", "Wipe the dots away to read it", { text: line("What is under them", 60), hint: line("What it says on top", 60) }, { text: "HELLO-10", hint: "Wipe here" }),
  pairs: kind("Memory game", "play", "Find the pairs", { items: items("pair", { text: line("Word or emoji", 12) }, 10, 4) }, { items: ["★", "●", "▲", "♥", "♣", "◆"].map((text) => ({ text })) }),
  board: kind("Drawing board", "play", "Draw with dots and save the picture", { title: line("Title") }, { title: "Draw something" }),

  // ---------- in motion ----------
  marquee: kind("Moving words", "motion", "A line that never ends", { items: items("word", { text: line("Text", 40) }, 16, 3), look: pick("Speed", { slow: "Slow", fast: "Fast" }) }, { items: ["Design", "Code", "Motion", "Sound"].map((text) => ({ text })), look: "slow" }),
  turning: kind("Changing word", "motion", "One word in a sentence keeps changing", { before: line("Before it", 60), items: items("word", { text: line("Word", 30) }, 10, 3), after: line("After it", 60) }, { before: "I make", items: ["websites", "games", "bots"].map((text) => ({ text })), after: "" }),
  typing: kind("Typing", "motion", "Lines that are typed and wiped out", { items: items("line", { text: line("Text", 80) }, 10, 2) }, { items: [{ text: "Hi, I’m building something." }, { text: "Want to see?" }] }),
  decode: kind("Deciphered", "motion", "Signs that turn into words", { text: line("Text", 80) }, { text: "Made with care" }),
  effect: kind("Effect", "motion", "Silk, stars, drops: one of Kroak Code’s effects", { effect: pick("Effect", Object.fromEntries(EFFECT_LIST.map((e) => [e.id, e.name]))), size: pick("Height", { middle: "Middle", low: "Low", high: "High" }), words: line("Words inside, for the ones made of text", 90), title: line("Title over it", 80), text: area("Text over it", 300, 2) }, { effect: "silk", size: "middle", title: "Said over silk" }),
  field: kind("Field of dots", "motion", "Waves run from the pointer", { look: pick("Height", { low: "Low", high: "High" }) }, {}),

  // ---------- links and media ----------
  buttons: kind("Buttons", "reach", "Up to four", { items: items("button", { label: line("Label", 40), url: link("Link", { must: true }), solid: flag("Filled", "For the one that matters most") }, 4), look: pick("Together", { row: "Side by side", column: "One under another" }) }, { items: [{ label: "Write to me", url: "/#links", solid: true }, { label: "See the work", url: "/#work", solid: false }] }),
  call: kind("Call to act", "reach", "A big last word with a button", { title: line("Title"), text: area("Text", 300), label: line("Button", 40), url: link("Where the button leads", { must: true }) }, { title: "Want one?", text: "Say what you need in two sentences.", label: "Write to me", url: "/#links" }),
  links: kind("Rows of links", "reach", "Large lines that lead somewhere", { items: items("link", { title: line("Title"), text: line("A few words more", 120), url: link("Link", { must: true }) }, 20, 2) }, { items: [{ title: "The code", text: "On GitHub", url: "/" }, { title: "The licenses", text: "Yours, by key", url: "/licenses" }] }),
  contact: kind("Contact", "reach", "Mail, phone and place, to press or copy", { mail: line("Mail", 100), phone: line("Phone", 40), discord: line("Discord name", 40), place: line("Place", 120) }, { mail: "you@example.com", discord: "yourname", place: "Warsaw, Poland" }),
  downloads: kind("Files", "reach", "Things to download", { items: items("file", { title: line("Name"), text: line("Size or kind", 60), url: link("Link to the file", { must: true }) }, 20) }, { items: [{ title: "Press kit", text: "ZIP, 4 MB", url: "/" }] }),
  copy: kind("Line to copy", "reach", "A command or a code, copied with a press", { label: line("What it is", 60), text: line("What gets copied", 300) }, { label: "Install it", text: "npm install something" }),
  qr: kind("QR code", "reach", "Leads a phone to a link", { url: link("Link", { must: true }), label: line("Under it") }, { url: "https://krixishere.org", label: "Scan me" }),
  share: kind("Share", "reach", "Sends this page to somebody", { label: line("Button", 40) }, { label: "Share this page" }),
  contents: kind("On this page", "reach", "Links to the headings below", { title: line("Title", 40) }, { title: "On this page" }),
  video: kind("Video", "reach", "From YouTube, loaded when somebody presses play", { url: link("Link to the video", { must: true, hint: "https://www.youtube.com/watch?v=…" }), title: line("Title") }, { title: "The video" }),
  music: kind("Music", "reach", "A song, an album or a playlist from Spotify", { url: link("Link from Spotify", { must: true, hint: "https://open.spotify.com/track/…" }), title: line("Title") }, { title: "What I listen to" }),
};

export type BlockType = keyof typeof KINDS;
/** Where words stand on a page. */
export const SIDES = { left: "On the left", center: "In the middle", right: "On the right" } as const;
export type Side = keyof typeof SIDES;
export const isSide = (v: unknown): v is Side => typeof v === "string" && Object.hasOwn(SIDES, v);

/** `white`: the block lies on the white sheet. `position`: its own place, where it isn't the one the page gives it. */
type Base = { id: string; white: boolean; position?: Side; /** In one row with the block before it. */ beside?: boolean } & Partial<Record<keyof typeof PLACE, number>>;
/** Where the mouse put a block: the first of the row's twelve columns (`x`), how many it takes (`w`), the room above it in
 *  pixels (`up`) and how far it is turned, in degrees (`turn`). Without them it stands where its kind stands. */
export const PLACE = { x: { min: 0, max: 10 }, w: { min: 2, max: 12 }, up: { min: 0, max: 320 }, turn: { min: -180, max: 180 } } as const;
export type BlockOf<T extends BlockType> = { [K in T]: Base & { type: K } & Values<(typeof KINDS)[K]["fields"]> }[T];
export type Block = BlockOf<BlockType>;

export const TYPES = Object.keys(KINDS) as BlockType[];
export const isType = (t: unknown): t is BlockType => typeof t === "string" && Object.hasOwn(KINDS, t);
export const fieldsOf = (t: BlockType) => KINDS[t].fields as Fields;
/** What moves only as a box: its words are rows, code or fields, which read from the left. */
const BOXES = new Set<BlockType>(["note", "checks", "terms", "code", "files", "tabs", "questions", "price", "todo", "finder", "downloads", "rows", "copy", "hours", "contact", "contents", "timeline", "table", "versus", "bars", "goal", "quiz", "music", "hidden", "pile", "deck", "pairs"]);
/** What takes the page's whole width and has no words to move, or has them in a place of their own. */
const FIXED = new Set<BlockType>(["divider", "letters", "gallery", "slides", "compare", "strip", "points", "window", "tiles", "flip", "panels", "plans", "rings", "clocks", "links", "board", "marquee", "field", "video"]);
/** What a position does to this kind of block: its words move, the box moves, or nothing does. */
export const movesAs = (t: BlockType) => (FIXED.has(t) ? null : BOXES.has(t) ? "box" : "words");
export const nameOf = (t: BlockType) => KINDS[t].name;

type Bag = Record<string, unknown>;
const blank = (f: FieldSpec): unknown => {
  if (f.as === "flag") return f.on === true;
  if (f.as === "number") return f.start;
  if (f.as === "pick") return Object.keys(f.options)[0];
  if (f.as === "items") return Array.from({ length: f.start }, () => blankItem(f.fields));
  return "";
};
export const blankItem = (fields: Record<string, FieldSpec>): Bag => Object.fromEntries(Object.entries(fields).map(([k, f]) => [k, blank(f)]));

const id = () => crypto.randomUUID().slice(0, 8);
/** A new block: with its example, or empty where one starts writing at once. */
export function newBlock(type: BlockType, example = !KINDS[type].empty): Block {
  const like = example ? structuredClone(KINDS[type].like) : {};
  // One button: a second one can stand beside it, or at the other side of the page
  if (example && type === "buttons") (like as Bag).items = structuredClone(KINDS.buttons.like.items!.slice(0, 1));
  // Seven days from now, to the hour
  const soon = example && type === "countdown" ? { when: new Date(Date.now() + 7 * 864e5).toISOString().slice(0, 14) + "00Z" } : {};
  return { id: id(), white: false, type, ...blankItem(fieldsOf(type)), ...like, ...soon } as unknown as Block;
}

/** Goes through every simple value of a block, the ones in its items too. */
export function eachValue(b: Block, see: (value: unknown, field: Simple, holder: Bag, key: string) => void) {
  const walk = (holder: Bag, fields: Fields) => {
    for (const [k, f] of Object.entries(fields)) {
      if (f.as === "items") (Array.isArray(holder[k]) ? (holder[k] as Bag[]) : []).forEach((i) => walk(i, f.fields));
      else see(holder[k], f, holder, k);
    }
  };
  walk(b as unknown as Bag, fieldsOf(b.type));
}
/** The addresses of its pictures. */
export function picturesIn(b: Block): string[] {
  const out: string[] = [];
  eachValue(b, (v, f) => f.as === "picture" && v && out.push(v as string));
  return out;
}
/** Everything a person wrote into it. */
export function wordsIn(b: Block): string {
  const out: string[] = [];
  eachValue(b, (v, f) => (f.as === "line" || f.as === "area") && v && out.push(v as string));
  return out.join(" ");
}

/** A block as plain text to read, with its code and its numbers: for a model that is asked about the page. */
export function proseOf(b: Block): string {
  const { group } = KINDS[b.type];
  const facts = group !== "motion" && group !== "reach";
  const out: string[] = [];
  eachValue(b, (v, f) => {
    if (f.as === "line" || f.as === "area") {
      if (v) out.push(f.as === "area" && f.kind === "code" ? `\`\`\`\n${v}\n\`\`\`` : String(v));
    } else if (facts && (f.as === "number" || f.as === "when") && v !== "") out.push(`${f.label}: ${v}`);
    else if (facts && f.as === "flag") out.push(`${f.label}: ${v ? "yes" : "no"}`);
  });
  return b.type === "heading" ? `## ${b.text}` : out.join("\n");
}

/** The table in words, for the model that builds pages with it. */
export const KINDS_FOR_AI = (Object.keys(GROUPS) as Group[])
  .map((g) => {
    const say = (fields: Fields): string =>
      Object.entries(fields)
        .map(([k, f]) => (f.as === "items" ? `items(max ${f.max})[{${say(f.fields)}}]` : f.as === "pick" ? `${k}: ${Object.keys(f.options).join("|")}` : f.as === "flag" ? `${k}: true|false` : f.as === "number" ? `${k}: ${f.min}-${f.max}` : f.as === "when" ? `${k}: 2027-01-31T18:00Z (UTC)` : k))
        .join(", ");
    return `${GROUPS[g]}:\n${TYPES.filter((t) => KINDS[t].group === g)
      .map((t) => `- ${t} (${KINDS[t].note}): ${say(fieldsOf(t)) || "nothing to fill in"}`)
      .join("\n")}`;
  })
  .join("\n");
