// What Kroak Code answers with AI_MOCK=1: real files, edits, drawings and teams, so every part of the page can be
// tried without a key. It never runs when a provider is set.
import type { CodeFile, Kind, Makes } from "./shared";

const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Tide clock</title>
  <link rel="stylesheet" href="style.css">
</head>
<body>
  <main>
    <canvas id="tide" aria-label="Water rising and falling"></canvas>
    <h1 id="time">--:--</h1>
    <button id="turn" type="button">Turn the tide</button>
  </main>
  <script src="app.js"></script>
</body>
</html>`;
const css = `:root { color-scheme: dark; }
* { box-sizing: border-box; }
body { margin: 0; background: #000; color: #fff; font: 500 16px/1.4 system-ui, sans-serif; }
main { position: relative; display: grid; place-content: center; justify-items: center; gap: 24px; min-height: 100vh; overflow: hidden; }
canvas { position: absolute; inset: 0; width: 100%; height: 100%; }
h1 { position: relative; margin: 0; font-size: clamp(72px, 22vw, 200px); line-height: 1; letter-spacing: -0.06em; mix-blend-mode: difference; }
button { position: relative; padding: 12px 20px; border: 0; border-radius: 99px; background: #fff; color: #000; font: inherit; cursor: pointer; }
button:active { transform: scale(0.97); }`;
const js = `const canvas = document.getElementById("tide");
const ctx = canvas.getContext("2d");
let up = 1;

function draw(t) {
  // One dot every ten pixels, larger towards the water line
  const w = (canvas.width = innerWidth);
  const h = (canvas.height = innerHeight);
  ctx.fillStyle = "#fff";
  for (let y = 5; y < h; y += 10) {
    for (let x = 5; x < w; x += 10) {
      const line = h * (0.6 - 0.1 * up) + Math.sin(x / 90 + t / 900) * 18;
      const size = Math.max(0, Math.min(8, (y - line) / 22));
      if (size > 0.5) ctx.fillRect(x - size / 2, y - size / 2, size, size);
    }
  }
  requestAnimationFrame(draw);
}
requestAnimationFrame(draw);

document.getElementById("turn").addEventListener("click", () => { up = -up; });
setInterval(() => {
  document.getElementById("time").textContent = new Date().toTimeString().slice(0, 5);
}, 250);
console.log("The tide is in");`;

const bot = `const { Client, GatewayIntentBits, Events, SlashCommandBuilder, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, MessageFlags } = require("discord.js");
require("dotenv").config();

const client = new Client({ intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMembers, GatewayIntentBits.GuildMessages, GatewayIntentBits.MessageContent] });

const commands = [
  new SlashCommandBuilder()
    .setName("poll")
    .setDescription("Ask everyone a question")
    .addStringOption((o) => o.setName("question").setDescription("What do you want to know?").setRequired(true)),
  new SlashCommandBuilder()
    .setName("roll")
    .setDescription("Roll some dice")
    .addIntegerOption((o) => o.setName("sides").setDescription("How many sides, 6 if you leave it out")),
];

const polls = new Map();
const show = (poll) => ({
  embeds: [
    new EmbedBuilder()
      .setTitle(poll.question)
      .addFields({ name: "Yes", value: String(poll.yes.size), inline: true }, { name: "No", value: String(poll.no.size), inline: true })
      .setFooter({ text: "One vote each, you can change it" }),
  ],
  components: [
    new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId("yes").setLabel("Yes").setStyle(ButtonStyle.Success),
      new ButtonBuilder().setCustomId("no").setLabel("No").setStyle(ButtonStyle.Danger),
    ),
  ],
});

client.once(Events.ClientReady, async (c) => {
  await c.application.commands.set(commands);
  console.log(\`Signed in as \${c.user.tag}\`);
});

client.on(Events.InteractionCreate, async (i) => {
  if (i.isChatInputCommand() && i.commandName === "roll") {
    const sides = i.options.getInteger("sides") ?? 6;
    if (sides < 2) return i.reply({ content: "A die needs at least two sides.", flags: MessageFlags.Ephemeral });
    return i.reply(\`You rolled **\${1 + Math.floor(Math.random() * sides)}** of \${sides}\`);
  }
  if (i.isChatInputCommand() && i.commandName === "poll") {
    const poll = { question: i.options.getString("question"), yes: new Set(), no: new Set() };
    const sent = await i.reply({ ...show(poll), withResponse: true });
    polls.set(sent.resource.message.id, poll);
    return;
  }
  if (i.isButton()) {
    const poll = polls.get(i.message.id);
    if (!poll) return i.reply({ content: "This poll is over.", flags: MessageFlags.Ephemeral });
    poll.yes.delete(i.user.id);
    poll.no.delete(i.user.id);
    poll[i.customId].add(i.user.id);
    await i.update(show(poll));
  }
});

client.on(Events.GuildMemberAdd, (m) => m.guild.systemChannel?.send(\`Welcome, \${m}! Say hello.\`));

client.on(Events.MessageCreate, async (m) => {
  if (m.author.bot || m.content !== "ping") return;
  await m.reply("pong");
});

client.login(process.env.DISCORD_TOKEN);`;
const readme = `# Poll bot

A small Discord bot that asks questions and rolls dice.

| Command | What it does |
| --- | --- |
| \`/poll\` | Asks a question with two buttons and counts live |
| \`/roll\` | Rolls a die with as many sides as you like |

## Run it

1. Make an application at [discord.com/developers](https://discord.com/developers/applications) and copy its bot token.
2. Switch on **Server Members** and **Message Content** there.
3. Copy [.env.example](.env.example) to \`.env\` and put the token in.

\`\`\`bash
npm install
npm start
\`\`\`

- [x] Counts votes
- [ ] Remembers polls after a restart`;

const block = (info: string, text: string) => `\`\`\`${info}\n${text}\n\`\`\``;
const drawing = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" fill="none">
  <rect id="body" x="22" y="22" width="76" height="76" rx="22" fill="#fff"/>
  <path id="wave" d="M22 64c13 0 13-10 25-10s13 10 26 10 13-10 25-10v22a22 22 0 0 1-22 22H44a22 22 0 0 1-22-22z" fill="#000"/>
  <circle id="moon" cx="74" cy="42" r="8" fill="#000"/>
</svg>`;

export function mockThought(kind: Kind) {
  return kind === "agent" ? "**Reading what came before**\nThe task is clear. I take my part and leave the rest." : "**Looking at the project**\nWhat is there, what is asked for, and what has to stay as it is.\n\n**Choosing the shape**\nThree files are enough: the page, its look and what moves.";
}

export function mockAnswer(kind: Kind, question: string, files: CodeFile[], makes: Makes, own: string, look = false): string {
  if (kind === "svg") return `${block("svg drawing.svg", drawing)}\n\nA demo drawing: a wave and a moon in a rounded square.`;
  if (kind === "prompt") return `${question.replace(/\.$/, "")}, seen straight on and filling two thirds of the frame, lit from the upper left by one soft lamp, matte black background, fine film grain, deep shadows, crisp edges, quiet and precise mood.`;
  if (kind === "team")
    return JSON.stringify({
      agents: [
        { id: "p", name: "Planner", role: "Break the task into parts and say what the page holds, in what order and why.", makes: "text", after: [] },
        { id: "w", name: "Writer", role: "Write every word on the page, short and plain.", makes: "text", after: ["p"] },
        { id: "d", name: "Artist", role: "Draw one graphic that carries the idea.", makes: "svg", after: ["p"] },
        { id: "b", name: "Builder", role: "Build the page from the plan, the words and the drawing.", makes: "code", after: ["p", "w", "d"] },
      ],
    });
  if (kind === "agent") {
    if (makes === "svg") return block("svg art.svg", drawing);
    if (makes === "code") return `${block("html index.html", html)}\n\n${block("css style.css", css)}\n\n${block("js app.js", js)}`;
    return `**${own.split(/[.,]/)[0].slice(0, 60)}**\n\n- One screen, one idea: the time standing in water.\n- One button, and it changes something you can see.\n- Black, white, and dots between them.`;
  }
  if (look)
    return files.some((f) => f.path === "style.css" && f.text.includes("clamp(72px, 22vw, 200px)"))
      ? `On the phone the digits run close to both edges, so they are a little smaller there now. This is a demo answer.\n\n${block("edit style.css", "<<<<<<< FIND\nfont-size: clamp(72px, 22vw, 200px);\n=======\nfont-size: clamp(64px, 19vw, 200px);\n>>>>>>> REPLACE")}`
      : "The page starts, fits both screens and reads well. This is a demo answer.";
  if (question.startsWith("[The studio took the picture")) return "The digits stand in the middle and the water comes up to them, so the page does what it should. This is a demo answer.";
  if (/\b(look at|picture of|screenshot)\b/i.test(question) && files.length) return "I take a look at it.\n\n```look```";
  if (/\bbot\b/i.test(question) && !files.length)
    return `A bot that asks and counts. Try it in the test room next to this chat. This is a demo answer: add an AI key and it builds what you ask for.\n\n${block("plan", "- The commands and the poll | src/index.js\n- What it needs to run | package.json, .env.example\n- How to start it | README.md")}\n\n\`\`\`folder poll-bot\`\`\`\n\n${block("js src/index.js", bot)}\n\n${block("json package.json", JSON.stringify({ name: "poll-bot", version: "1.0.0", main: "src/index.js", scripts: { start: "node src/index.js" }, dependencies: { "discord.js": "^14.25.1", dotenv: "^17.2.3" } }, null, 2))}\n\n${block("text .env.example", "DISCORD_TOKEN=")}\n\n\`\`\`${block("md README.md", readme).slice(0, -3)}\`\`\`\`\`\``;
  if (files.some((f) => f.path === "style.css" && f.text.includes("background: #fff; color: #000; font: inherit")))
    return `The button is an outline now, so the water shows through it.\n\n${block("edit style.css", "<<<<<<< FIND\nborder-radius: 99px; background: #fff; color: #000;\n=======\nborder-radius: 99px; background: none; color: #fff; box-shadow: inset 0 0 0 2px #fff;\n>>>>>>> REPLACE")}`;
  return `A clock that stands in moving water, drawn in dots. This is a demo answer: add an AI key and it builds what you ask for.\n\n${block("plan", "- The page and its words | index.html\n- Black, white and the size of things | style.css\n- The water that moves, the time and the button | app.js")}\n\n\`\`\`folder tide-clock\`\`\`\n\n${block("html index.html", html)}\n\n${block("css style.css", css)}\n\n${block("js app.js", js)}\n\nThat is how it starts:\n\n\`\`\`look\`\`\`\n\nThe button changes how fast the water moves.\n\n\`\`\`test\`\`\``;
}

/** A stand-in picture: the prompt's own pattern of dots. */
export function mockPicture(prompt: string, w: number, h: number, seed: number): string {
  let n = [...prompt].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, seed || 7);
  const next = () => (n = (n * 1664525 + 1013904223) >>> 0) / 2 ** 32;
  const cx = w * (0.3 + 0.4 * next());
  const cy = h * (0.3 + 0.4 * next());
  const r = Math.min(w, h) * (0.25 + 0.2 * next());
  const step = 24;
  const dots: string[] = [];
  for (let y = step / 2; y < h; y += step)
    for (let x = step / 2; x < w; x += step) {
      const d = Math.hypot(x - cx, y - cy) / r;
      const s = d < 1 ? 20 * (0.35 + 0.65 * Math.max(0, 1 - Math.hypot(x - cx + r * 0.35, y - cy + r * 0.35) / (r * 1.5))) : 5 * Math.max(0, y / h - 0.35);
      if (s > 1) dots.push(`M${x - s / 2} ${y - s / 2}h${s}v${s}h${-s}z`);
    }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><rect width="${w}" height="${h}"/><path fill="#fff" d="${dots.map((d) => d.replace(/\d+\.\d+/g, (v) => String(Math.round(Number(v) * 10) / 10))).join("")}"/></svg>`;
}

/** The demo tidies up what needs no model: fillers, repeats, a capital and a full stop. */
export function mockDictation(said: string): string {
  const text = said
    .replace(/(^|\s)(?:um+|uh+|yyy+|eee+|you know|like|wiesz|no więc)(?=[\s,.]|$)/gi, " ")
    .replace(/(^|\s)(\S+)(?:\s+\2)+(?=\s|$)/gi, "$1$2")
    .replace(/\s+/g, " ")
    .trim();
  return text && text[0].toUpperCase() + text.slice(1) + (/[.!?]$/.test(text) ? "" : ".");
}
