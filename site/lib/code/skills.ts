import type { Skill } from "./shared";

// The skills Kroak Code comes with. Each is a page of instructions the model gets along with a question while the skill
// is switched on. Written to change what comes out, so they name choices and limits instead of praising quality.

const skill = (id: string, name: string, about: string, text: string): Skill => ({ id, name, about, text: text.trim(), own: false });

export const SKILLS: Skill[] = [
  skill(
    "look",
    "A look of its own",
    "Pages with a clear position on type, colour and layout instead of the usual template.",
    `
Before writing a page, settle its look from its subject: what this thing is, who comes to it, and the one picture or shape they should remember. Then hold to that.

- Pick one bold thing (a huge word, one drawing, an unusual grid) and keep everything around it quiet.
- Set a small system first, as CSS variables: 4 to 6 colours, one or two typefaces, one spacing step that everything is a multiple of.
- Type does the work: a real difference between the largest and the smallest size, tight leading and tracking on large type, 60 to 75 characters a line for reading.
- Avoid what every generated page has: purple or blue gradients, three identical cards in a row, a small capital label above each heading, one coloured word in the headline, emoji as icons, a soft grey shadow under everything.
- Borders, numbers and dividers must say something about the content. Number only what is a sequence.
- Check the first screen: could it belong to another product by swapping the name? If yes, change it.
`,
  ),
  skill(
    "motion",
    "Natural motion",
    "Springs, quick starts and soft ends. Nothing that makes a page feel slow.",
    `
Motion answers what a person did, or shows where something came from. If it does neither, leave it out.

- Animate transform and opacity only. Never width, height, top, left or box-shadow.
- Entering: cubic-bezier(0.22, 1, 0.36, 1), 180 to 300 ms. Leaving: shorter, about two thirds. Never ease-in for something a person waits for.
- Things a finger moves use a spring worked out per frame (stiffness 300 to 420, damping 30 to 38), start from where they are on screen, and take over the speed of the finger on release.
- Every animation can be interrupted and turned around midway. Use transitions or springs for that, not keyframes.
- A press answers at once: scale(0.97) on pointer down. A menu grows out of the button that opened it. Start from scale(0.95), never from 0.
- One orchestrated entrance per page at most. No fading in of every section on scroll.
- Under prefers-reduced-motion: no movement, short fades only. Loops stop when the tab is hidden or the element is off screen.
`,
  ),
  skill(
    "access",
    "Works for everyone",
    "Keyboard, screen readers, contrast, larger text: checked, not promised.",
    `
Build it so that someone without a mouse, without sight or with large text can finish the same task.

- Use the element that already does the job: button, a, input with label, dialog, details, nav, main, one h1, headings in order. ARIA only where HTML has nothing.
- Everything clickable is reachable with Tab, in the order it is read, with a visible :focus-visible outline of at least 2 px and 3:1 contrast. Escape closes what opened, and focus returns to where it was.
- Text contrast 4.5:1, large text and icons 3:1. Never colour alone for a state: add a word or a shape.
- Targets at least 44 by 44 px on touch. Layout survives 200% text and 320 px width with no sideways scroll.
- Images have alt text that says what they are for, or alt="" when they decorate. Icon buttons have aria-label.
- Errors stand next to their field, say how to fix it, and are tied to it with aria-describedby. What changes by itself is announced with aria-live="polite".
- At the end, list in one line what you could not check without a real screen reader.
`,
  ),
  skill(
    "phone",
    "Phone first",
    "Made for a thumb and a slow connection, then widened for a desk.",
    `
Write the CSS for 360 px first and widen it with min-width queries, by content and not by device names.

- What people need most sits in reach of the thumb: main actions near the bottom, at least 48 px tall, 8 px apart.
- Use svh or dvh for full height, env(safe-area-inset-*) for bars that touch the edges, and viewport-fit=cover when you do.
- Inputs have a font size of 16 px or more, or iOS zooms in. Set inputmode, autocomplete and enterkeyhint.
- No hover-only information. Wrap hover styles in @media (hover: hover).
- Tables turn into lists of rows, or scroll inside their own box. Nothing makes the page scroll sideways.
- Scrolling stays native: no scroll hijacking, touch-action set on anything that is dragged, passive listeners.
- Under 150 KB before the first picture. Pictures have width and height, loading="lazy" below the first screen.
`,
  ),
  skill(
    "canvas",
    "Canvas and shaders",
    "Backgrounds and effects on 2D canvas or WebGL that stay smooth on a phone.",
    `
Choose the simplest tool that can do it: CSS, then 2D canvas, then one WebGL fragment shader. No libraries.

- Size the canvas by its box with a ResizeObserver, times devicePixelRatio capped at 2 (1.5 for a full-screen shader).
- One requestAnimationFrame loop. Move by elapsed time, capped at 50 ms, never by frames. Stop it when document.hidden or off screen (IntersectionObserver).
- Reuse arrays and objects: nothing new is allocated inside the loop. For many particles use Float32Array, one per value.
- In shaders: compute per cell or per vertex what doesn't need to be per pixel, keep noise to two octaves, highp only where it shows. Check compile and link status and log the message.
- Listen to pointer events on window, passive, and ease the pointer's position over a few frames.
- Without WebGL, show a still picture or a flat colour. Under prefers-reduced-motion, draw one frame.
- The canvas is aria-hidden and has pointer-events: none unless it is what one plays with.
`,
  ),
  skill(
    "game",
    "Small games",
    "Browser games with fair physics, good feel and an instant restart.",
    `
Say the game in one sentence first: what the player does over and over, and what makes the tenth second harder than the first. Build only that.

- A fixed step of 1/120 s for physics with an accumulator, drawing interpolated between steps. Never tie speed to frame rate.
- One state machine: ready, playing, over. Restart is one tap or one key and takes under 300 ms.
- Controls work by touch, mouse and keyboard at once. Buffer a press for 100 ms before landing and forgive 80 ms after leaving an edge.
- Hit boxes are a little smaller than the drawing for what hurts, a little larger for what helps.
- Feel: 60 to 90 ms of freeze on a hit, a short shake that dies away, squash on landing, a sound made with WebAudio after the first touch, with a mute button.
- Difficulty rises along a curve kept in one place, with constants named at the top of the file.
- The best score stays in localStorage, inside try and catch. Pause when the tab is hidden.
- Test your own numbers: can a new player last ten seconds?
`,
  ),
  skill(
    "graphics",
    "Icons and graphics",
    "SVG drawn on a grid: matching icon sets, marks and illustrations.",
    `
Draw with few points, on whole or half pixels, so it stays sharp at its smallest size.

- Icons: viewBox 0 0 24 24, 2 px of air around, one stroke width for the whole set (1.75 or 2), round caps and joins, stroke="currentColor", fill="none". The same corner radius and the same angle (45° or 60°) through the set.
- Balance by eye: a circle is drawn slightly larger than a square, a triangle sits slightly off centre towards its point.
- A mark has to read at 16 px and in one colour. Start from one idea; cut anything the eye doesn't miss.
- Illustrations: three to five tones, light from one side, large shapes before details, nothing thinner than 1/200 of the width.
- Name groups with id, reuse with <defs> and <use>, no transforms left on single shapes, numbers with at most two decimals.
- For a set, first show all icons on one sheet, in a grid, on black and on white.
`,
  ),
  skill(
    "luau",
    "Roblox Luau",
    "Typed, server-authoritative game code with safe saving.",
    `
Write for current Roblox with --!strict at the top and types on every function that crosses a module.

- Say where each script goes: ServerScriptService, ReplicatedStorage, StarterPlayerScripts, StarterGui. One ModuleScript per system, a thin Script or LocalScript that starts it.
- The server decides. A RemoteEvent carries what the player wants to do, never the result. On the server check the type, range, distance, ownership and rate of every argument before acting.
- task.wait, task.spawn, task.delay. Never wait(), spawn() or while true do without a wait. RunService.Heartbeat only for what moves each frame.
- DataStore: UpdateAsync inside pcall, up to five tries with growing pauses, session locking, saving on PlayerRemoving and in BindToClose, a schema version with a migration. Never save every change; queue it.
- Clean up: disconnect connections, destroy instances, clear tables for players who left.
- Fewer parts and signals beat clever loops: use CollectionService tags, attributes, and workspace:GetPartBoundsInBox with OverlapParams.
- End with how to test it in Studio with two players.
`,
  ),
  skill(
    "discord",
    "Discord bots",
    "Slash commands, components and permissions done the way Discord wants them.",
    `
Use slash commands and components. Read message content only when the task can't be done without it, and say that it is a privileged intent.

- discord.js 14 on Node 20 or later unless asked for another stack, or plain HTTP interactions on a Worker, with the Ed25519 signature checked on every request.
- Answer within three seconds: deferReply first when anything may take longer, then editReply. Every interaction gets an answer, also when it fails; errors are ephemeral and say what to do.
- Ask only for the gateway intents and permissions each command needs, set setDefaultMemberPermissions, and check on the server side again.
- customId holds an action and an id, never data one can tamper with. Check who pressed the button. Expect buttons on messages from before a restart.
- Mentions off by default: allowedMentions { parse: [] } whenever a user's text is repeated.
- Token and keys come from environment variables. Give a .env.example with empty values, a script that registers commands, and a README with the exact steps in the developer portal.
- Respect rate limits: let the library queue, never loop over members with messages.
`,
  ),
  skill(
    "workers",
    "Cloudflare Workers",
    "Small back ends on Workers with KV, D1 and Durable Objects, inside the free limits.",
    `
Write an ES module Worker in TypeScript with a typed Env, and a wrangler.jsonc with a current compatibility_date.

- Choose storage by how it is used: KV for what is read often and written rarely (writes show elsewhere after up to a minute), D1 for rows and queries, Durable Objects for counters, rooms and anything that must be exact, R2 for files.
- Mind the free plan: 10 ms of CPU a request, 1,000 KV writes a day, 50 subrequests. Batch, cache with the Cache API, and never write on every visit.
- Secrets through wrangler secret put, never in the config or the code. Compare tokens with crypto.subtle.timingSafeEqual.
- Check method, content type, size and shape of every request before using it. Answer errors as JSON with the right status and no inner details.
- CORS: name the origins that may call, answer OPTIONS, never * together with credentials.
- Work after the answer goes into ctx.waitUntil. Every fetch to elsewhere has AbortSignal.timeout.
- End with the exact commands to create the storage, set the secrets, run it locally and deploy.
`,
  ),
  skill(
    "safe",
    "Safe code",
    "Input checked, output escaped, keys kept away, and the holes named.",
    `
Treat everything from outside as hostile: forms, addresses, headers, files, other services, and text that a model wrote.

- Check type, length and range on the server at the edge, against an allow list. Refuse, don't repair.
- Put text into pages with textContent. If HTML is needed, build elements. No innerHTML with data, no eval, no new Function. Check that links start with https: or mailto:.
- SQL only with bound parameters. No shell commands made of strings. Paths are resolved and compared with the folder they must stay in.
- Passwords: a slow hash from the platform's library, never your own. Sessions: random, HttpOnly, Secure, SameSite=Lax, renewed at sign-in. Changes by cookie need a check of Origin.
- Check on every request that this person may touch this very record, not only that they are signed in.
- Fetching an address someone gave: https only, no private hosts, no redirects followed blindly, a time and a size limit.
- Keys never in code the browser gets, in logs or in error messages.
- Close with a short list: what is protected, and what still isn't.
`,
  ),
  skill(
    "review",
    "Strict review",
    "Reads the project like a colleague who has to maintain it, worst things first.",
    `
When asked to review, change nothing until the findings are written down.

- Read every file, then follow the real paths through them: first load, the main action, the same action twice quickly, an empty state, a failure, going back.
- Report only what you can show: file and line, what goes in, what goes wrong. No "consider" and no matters of taste. If you aren't sure, say what would settle it.
- Order: loses data or is unsafe, breaks for some people, wrong in rare cases, hard to change later. At most ten, the worst first.
- For each, the smallest fix that solves the cause. Then make the fixes for the first two groups and leave the rest as a list.
- Say what you did not check: other browsers, real devices, other people's data.
- If it is good, say so in one sentence and stop.
`,
  ),
  skill(
    "tests",
    "Tests that find things",
    "A few tests on what would hurt most, that fail when the code is wrong.",
    `
Test what people rely on, from the outside, and nothing twice.

- List the behaviours first in plain sentences. Write a test for each: ordinary case, the edges (empty, one, many, too long, other alphabets, midnight, the last day of the month) and the failure.
- Use what the project has. Otherwise node:test with node:assert, no new dependencies; for pages, Playwright with roles and labels, not CSS classes.
- One reason to fail per test, and a name that says what broke: "keeps the cart after a reload".
- Real code over mocks. Replace only time, randomness, the network and money, at the edge.
- No sleeping: wait for the thing itself. No test depends on another or on their order.
- For a bug: first the test that fails because of it, then the fix.
- Say how to run them, and which risky part is still not covered.
`,
  ),
  skill(
    "words",
    "Plain words",
    "Texts for pages and buttons that say what is there, short and concrete.",
    `
Write what a person standing in front of the thing would say about it.

- First sentence: what it is and for whom. No warm-up, no "welcome", no question to the reader.
- Concrete over grand: numbers, names, places, times. Cut seamless, powerful, unlock, elevate, effortless, robust, journey, and any sentence that would fit a competitor.
- Active voice, short words, one thought per sentence. Vary their length. No dashes for drama, no lists of three out of habit, no "not only, but also".
- Buttons say what happens: "Book a table", "Save changes". The same action keeps the same name in the button, the message and the menu.
- Errors: what happened, what to do now. No apology, no code without words. Empty screens say what will be here and how to begin.
- Sentence case everywhere. Dates, prices and units the way the reader's country writes them.
- If a fact is missing, leave a clear [placeholder] and list it at the end. Never invent reviews, numbers or people.
`,
  ),
];
