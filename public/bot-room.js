/*
 * The test room of Kroak Code: a stand-in for Discord and for the parts of Node that small bots use. It is put into a
 * closed frame together with the bot's own files (src/lib/code/room.ts), so a bot runs in the browser without a token,
 * a server or a network. What the bot does goes out as messages; what happens in the room comes in as messages.
 *
 * It follows discord.js v14 where a bot can tell the difference: intents, the three seconds an interaction may take,
 * the limits of a message, replying twice.
 */
(() => {
  "use strict";
  const { run, files, main, later } = window.__room;
  const mods = window.__mods;
  const send = (t, more) => parent.postMessage({ krixRoom: run, t, ...more }, "*");
  const note = (text) => send("note", { text });
  let count = 0;
  const newId = () => `14${String(Date.now()).padStart(13, "0")}${String(count++ % 10000).padStart(4, "0")}`;
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));

  // ---------- small things from discord.js ----------

  class Emitter {
    #all = new Map();
    on(name, f) {
      this.#all.set(name, [...(this.#all.get(name) ?? []), { f }]);
      return this;
    }
    once(name, f) {
      this.#all.set(name, [...(this.#all.get(name) ?? []), { f, once: true }]);
      return this;
    }
    off(name, f) {
      this.#all.set(name, (this.#all.get(name) ?? []).filter((x) => x.f !== f));
      return this;
    }
    addListener(name, f) {
      return this.on(name, f);
    }
    prependListener(name, f) {
      return this.on(name, f);
    }
    removeListener(name, f) {
      return this.off(name, f);
    }
    removeAllListeners(name) {
      if (name) this.#all.delete(name);
      else this.#all.clear();
      return this;
    }
    setMaxListeners() {
      return this;
    }
    listenerCount(name) {
      return (this.#all.get(name) ?? []).length;
    }
    listeners(name) {
      return (this.#all.get(name) ?? []).map((x) => x.f);
    }
    emit(name, ...args) {
      const list = this.#all.get(name) ?? [];
      for (const x of list) {
        if (x.once) this.#all.set(name, this.#all.get(name).filter((y) => y !== x));
        try {
          x.f.apply(this, args);
        } catch (e) {
          console.error(e);
        }
      }
      return list.length > 0;
    }
  }

  class Collection extends Map {
    #from(list) {
      return new Collection(list);
    }
    first(n) {
      const all = [...this.values()];
      return n === undefined ? all[0] : all.slice(0, n);
    }
    last(n) {
      const all = [...this.values()];
      return n === undefined ? all.at(-1) : all.slice(-n);
    }
    firstKey() {
      return [...this.keys()][0];
    }
    lastKey() {
      return [...this.keys()].at(-1);
    }
    at(i) {
      return [...this.values()].at(i);
    }
    random(n) {
      const all = [...this.values()].sort(() => Math.random() - 0.5);
      return n === undefined ? all[0] : all.slice(0, n);
    }
    map(f) {
      return [...this].map(([k, v]) => f(v, k, this));
    }
    filter(f) {
      return this.#from([...this].filter(([k, v]) => f(v, k, this)));
    }
    find(f) {
      return [...this].find(([k, v]) => f(v, k, this))?.[1];
    }
    findKey(f) {
      return [...this].find(([k, v]) => f(v, k, this))?.[0];
    }
    some(f) {
      return [...this].some(([k, v]) => f(v, k, this));
    }
    every(f) {
      return [...this].every(([k, v]) => f(v, k, this));
    }
    each(f) {
      this.forEach(f);
      return this;
    }
    tap(f) {
      f(this);
      return this;
    }
    reduce(f, start) {
      return [...this].reduce((a, [k, v]) => f(a, v, k, this), start);
    }
    partition(f) {
      return [this.filter(f), this.filter((v, k) => !f(v, k, this))];
    }
    mapValues(f) {
      return this.#from([...this].map(([k, v]) => [k, f(v, k, this)]));
    }
    sort(f = (a, b) => (a > b ? 1 : -1)) {
      const all = [...this].sort((a, b) => f(a[1], b[1], a[0], b[0]));
      this.clear();
      for (const [k, v] of all) this.set(k, v);
      return this;
    }
    sorted(f) {
      return this.clone().sort(f);
    }
    toSorted(f) {
      return this.clone().sort(f);
    }
    clone() {
      return this.#from([...this]);
    }
    concat(...more) {
      return this.#from([...this, ...more.flatMap((m) => [...m])]);
    }
    ensure(k, make) {
      if (!this.has(k)) this.set(k, make(k, this));
      return this.get(k);
    }
    hasAny(...keys) {
      return keys.some((k) => this.has(k));
    }
    hasAll(...keys) {
      return keys.every((k) => this.has(k));
    }
    sweep(f) {
      let n = 0;
      for (const [k, v] of [...this]) if (f(v, k, this) && this.delete(k)) n++;
      return n;
    }
    toJSON() {
      return [...this.values()];
    }
  }
  /** Bots look for channels and roles by the ids of a real server. Here every one of those leads to the first. */
  class Lenient extends Collection {
    get(k) {
      return super.get(k) ?? (/^\d{15,21}$/.test(String(k)) ? this.first() : undefined);
    }
  }

  class DiscordAPIError extends Error {
    constructor(message, code = 50035) {
      super(message);
      this.name = `DiscordAPIError[${code}]`;
      this.code = code;
    }
  }
  const told = (name, message) => Object.assign(new Error(message), { name: `Error [${name}]`, code: name });

  // ---------- numbers with names ----------

  const list = (names, from = 0) => Object.fromEntries(names.split(" ").map((n, i) => [n, i + from]));
  const both = (o) => ({ ...o, ...Object.fromEntries(Object.entries(o).map(([k, v]) => [v, k])) });
  const INTENT = Object.fromEntries("Guilds GuildMembers GuildModeration GuildExpressions GuildIntegrations GuildWebhooks GuildInvites GuildVoiceStates GuildPresences GuildMessages GuildMessageReactions GuildMessageTyping DirectMessages DirectMessageReactions DirectMessageTyping MessageContent GuildScheduledEvents".split(" ").map((n, i) => [n, 1 << i]));
  Object.assign(INTENT, { GuildBans: 1 << 2, GuildEmojisAndStickers: 1 << 3, AutoModerationConfiguration: 1 << 20, AutoModerationExecution: 1 << 21, GuildMessagePolls: 1 << 24, DirectMessagePolls: 1 << 25 });
  const FLAG = { SuppressEmbeds: 4, Ephemeral: 64, SuppressNotifications: 4096, IsComponentsV2: 32768 };
  const COMPONENT = { ActionRow: 1, Button: 2, StringSelect: 3, SelectMenu: 3, TextInput: 4, UserSelect: 5, RoleSelect: 6, MentionableSelect: 7, ChannelSelect: 8, Section: 9, TextDisplay: 10, Thumbnail: 11, MediaGallery: 12, File: 13, Separator: 14, Container: 17, Label: 18 };
  const COLORS = { Default: 0, White: 0xffffff, Aqua: 0x1abc9c, Green: 0x57f287, Blue: 0x3498db, Yellow: 0xfee75c, Purple: 0x9b59b6, LuminousVividPink: 0xe91e63, Fuchsia: 0xeb459e, Gold: 0xf1c40f, Orange: 0xe67e22, Red: 0xed4245, Grey: 0x95a5a6, Navy: 0x34495e, DarkAqua: 0x11806a, DarkGreen: 0x1f8b4c, DarkBlue: 0x206694, DarkPurple: 0x71368a, DarkRed: 0x992d22, DarkGrey: 0x979c9f, LightGrey: 0xbcc0c0, Blurple: 0x5865f2, Greyple: 0x99aab5, DarkButNotBlack: 0x2c2f33, NotQuiteBlack: 0x23272a };
  const color = (c) => (c === "Random" ? Math.floor(Math.random() * 0xffffff) : Array.isArray(c) ? (c[0] << 16) + (c[1] << 8) + c[2] : typeof c === "string" ? (COLORS[c] ?? (parseInt(c.replace("#", ""), 16) || 0)) : (c ?? null));
  let bit = 0;
  const RIGHTS = new Proxy({}, { get: (t, k) => (typeof k === "string" ? (t[k] ??= 1n << BigInt(bit++)) : undefined) });
  const bitsOf = (v, names) => (Array.isArray(v) ? v.reduce((n, x) => n | bitsOf(x, names), 0) : typeof v === "string" ? (names[v] ?? 0) : v && typeof v === "object" ? Number(v.bitfield ?? 0) : Number(v ?? 0));
  class BitField {
    constructor(v) {
      this.bitfield = v;
    }
    has() {
      return true;
    }
    add() {
      return this;
    }
    remove() {
      return this;
    }
    toArray() {
      return [];
    }
  }
  class IntentsBitField extends BitField {
    static Flags = INTENT;
    constructor(v) {
      super(bitsOf(v, INTENT));
    }
  }
  class PermissionsBitField extends BitField {
    static Flags = RIGHTS;
  }

  // ---------- builders ----------

  const snake = (s) =>
    s
      .replace(/URL/g, "Url")
      .replace(/NSFW/g, "Nsfw")
      .replace(/DMP/g, "DmP")
      .replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`)
      .replace(/^_/, "");
  const isPlain = (v) => v !== null && typeof v === "object" && [Object.prototype, null].includes(Object.getPrototypeOf(v));
  /** What a builder holds, as Discord would be sent it. */
  const plain = (v) => (v && typeof v.toJSON === "function" ? plain(v.toJSON()) : Array.isArray(v) ? v.map(plain) : isPlain(v) ? Object.fromEntries(Object.entries(v).map(([k, x]) => [snake(k), plain(x)])) : v);

  /** Slash commands that were built, whether or not the project hands them to Discord. */
  const built = [];
  const OPTIONS = { Subcommand: 1, SubcommandGroup: 2, StringOption: 3, IntegerOption: 4, BooleanOption: 5, UserOption: 6, ChannelOption: 7, RoleOption: 8, MentionableOption: 9, NumberOption: 10, AttachmentOption: 11 };
  const LISTS = { Fields: "fields", Options: "options", Components: "components", Choices: "choices", Items: "items", ChannelTypes: "channel_types", Files: "files" };
  const SETS = {
    Color: (d, v) => (d.color = color(v)),
    AccentColor: (d, v) => (d.accent_color = color(v)),
    Image: (d, v) => (d.image = v ? { url: String(v) } : undefined),
    Timestamp: (d, v) => (d.timestamp = v === null ? undefined : new Date(v ?? Date.now()).toISOString()),
    Disabled: (d, v) => (d.disabled = v ?? true),
    Required: (d, v) => (d.required = v ?? true),
    Default: (d, v) => (d.default = v ?? true),
    Emoji: (d, v) => (d.emoji = typeof v === "string" ? { name: v } : v),
    Name: (d, v) => (d.name = d.is_command && !/^[\p{Ll}\p{Lm}\p{Lo}\p{N}_-]{1,32}$/u.test(v) ? fail(`"${v}" can't be the name of a slash command: small letters, digits, - and _, 32 at most`) : v),
  };
  const fail = (why) => {
    throw told("ValidationError", why);
  };

  /** Any setSomething and addSomething, into the data Discord knows. */
  class Builder {
    constructor(data) {
      this.data = { ...(this.constructor.kind !== undefined && { type: this.constructor.kind }), ...(data ? plain(data) : {}) };
      const me = new Proxy(this, {
        get: (t, k) => {
          if (k in t || typeof k !== "string") return Reflect.get(t, k);
          const set = /^set([A-Z]\w*)$/.exec(k)?.[1];
          const add = /^add([A-Z]\w*)$/.exec(k)?.[1];
          if (set)
            return (...a) => {
              t.put(set, a);
              return me;
            };
          if (add)
            return (...a) => {
              t.add(add, a.flat());
              return me;
            };
          // command.data.name, .description, .options: a builder has them itself.
          return t.data[k];
        },
      });
      if (this.constructor.isCommand) {
        this.data.is_command = true;
        built.push(me);
      }
      return me;
    }
    static from(x) {
      return new this(x);
    }
    toJSON() {
      return plain(Object.fromEntries(Object.entries(this.data).filter(([k]) => k !== "is_command")));
    }
    put(name, a) {
      const d = this.data;
      const type = this.constructor.kind;
      if (LISTS[name]) return void (d[LISTS[name]] = plain(a.flat().map((x) => made(x, name))));
      if (name === "URL" && (type === COMPONENT.Thumbnail || type === "item")) return void (d.media = { url: String(a[0]) });
      if (name === "Thumbnail") return void (d.thumbnail = a[0] ? { url: String(a[0]) } : undefined);
      if (/Accessory$/.test(name)) return void (d.accessory = plain(made(a[0], name.replace("Accessory", ""))));
      if (type === COMPONENT.Label && /Component$/.test(name)) return void (d.component = plain(made(a[0], name.replace("Component", ""))));
      if (SETS[name]) return void SETS[name](d, a[0]);
      d[snake(name)] = plain(a[0]);
    }
    add(name, a) {
      const d = this.data;
      const option = OPTIONS[name];
      const key = option ? "options" : (LISTS[name] ?? (/Components$/.test(name) ? "components" : snake(name)));
      const got = a.map((x) => ({ ...plain(made(x, name)), ...(option && { type: option }) }));
      d[key] = [...(d[key] ?? []), ...got];
    }
  }
  /** Builders are also filled by a function: addStringOption((o) => o.setName("text")) */
  const made = (x, name) => {
    if (typeof x !== "function") return x;
    const kind = name.replace(/Components?$/, "");
    const Type = OPTIONS[name] ? Builder : name === "Items" ? BUILDERS.MediaGalleryItemBuilder : name === "Options" ? BUILDERS.StringSelectMenuOptionBuilder : (BUILDERS[`${kind}Builder`] ?? BUILDERS[`${kind}MenuBuilder`] ?? Builder);
    const b = new Type();
    return x(b) ?? b;
  };
  const kind = (type, more) => Object.assign(class extends Builder {}, { kind: type }, more);
  const BUILDERS = {
    EmbedBuilder: kind(undefined),
    ActionRowBuilder: kind(COMPONENT.ActionRow),
    ButtonBuilder: kind(COMPONENT.Button),
    StringSelectMenuBuilder: kind(COMPONENT.StringSelect),
    SelectMenuBuilder: kind(COMPONENT.StringSelect),
    StringSelectMenuOptionBuilder: kind(undefined),
    SelectMenuOptionBuilder: kind(undefined),
    UserSelectMenuBuilder: kind(COMPONENT.UserSelect),
    RoleSelectMenuBuilder: kind(COMPONENT.RoleSelect),
    ChannelSelectMenuBuilder: kind(COMPONENT.ChannelSelect),
    MentionableSelectMenuBuilder: kind(COMPONENT.MentionableSelect),
    ModalBuilder: kind(undefined),
    TextInputBuilder: kind(COMPONENT.TextInput),
    LabelBuilder: kind(COMPONENT.Label),
    ContainerBuilder: kind(COMPONENT.Container),
    SectionBuilder: kind(COMPONENT.Section),
    TextDisplayBuilder: kind(COMPONENT.TextDisplay),
    ThumbnailBuilder: kind(COMPONENT.Thumbnail),
    MediaGalleryBuilder: kind(COMPONENT.MediaGallery),
    MediaGalleryItemBuilder: kind("item"),
    FileBuilder: kind(COMPONENT.File),
    SeparatorBuilder: kind(COMPONENT.Separator),
    SlashCommandBuilder: kind(undefined, { isCommand: true }),
    ContextMenuCommandBuilder: kind(undefined),
    SlashCommandSubcommandBuilder: kind(OPTIONS.Subcommand),
    SlashCommandSubcommandGroupBuilder: kind(OPTIONS.SubcommandGroup),
    ...Object.fromEntries(["String", "Integer", "Boolean", "User", "Channel", "Role", "Mentionable", "Number", "Attachment"].map((n) => [`SlashCommand${n}Option`, kind(OPTIONS[`${n}Option`])])),
  };
  class AttachmentBuilder {
    constructor(what, more = {}) {
      this.attachment = what;
      this.name = more.name ?? (typeof what === "string" ? what.split("/").pop() : "file");
      this.description = more.description;
    }
    setName(n) {
      this.name = n;
      return this;
    }
    setDescription(d) {
      this.description = d;
      return this;
    }
  }

  // ---------- who and what is there ----------

  const face = (name) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" fill="#fff"/><text x="32" y="43" font-family="sans-serif" font-size="30" font-weight="700" text-anchor="middle">${name[0].toUpperCase()}</text></svg>`)}`;
  const born = Date.now() - 400 * 864e5;
  class User {
    constructor(name, bot = false) {
      Object.assign(this, { id: newId(), username: name, globalName: name, displayName: name, tag: bot ? `${name}#0001` : name, discriminator: "0", bot, system: false, createdTimestamp: born, createdAt: new Date(born), avatar: "a", accentColor: null });
    }
    displayAvatarURL() {
      return face(this.username);
    }
    avatarURL() {
      return face(this.username);
    }
    bannerURL() {
      return null;
    }
    async send(p) {
      return post(p, { channel: dm(this) });
    }
    async createDM() {
      return dm(this);
    }
    async fetch() {
      return this;
    }
    equals(u) {
      return u?.id === this.id;
    }
    toString() {
      return `<@${this.id}>`;
    }
  }
  class Role {
    constructor(name, position) {
      Object.assign(this, { id: newId(), name, position, rawPosition: position, color: 0, hexColor: "#ffffff", hoist: false, mentionable: true, editable: true, managed: false, permissions: new PermissionsBitField(0n), members: new Collection() });
    }
    comparePositionTo(r) {
      return this.position - (r?.position ?? 0);
    }
    async edit(p) {
      return Object.assign(this, p);
    }
    async delete() {
      guild.roles.cache.delete(this.id);
      note(`The role ${this.name} was deleted`);
    }
    toString() {
      return `<@&${this.id}>`;
    }
  }
  class Member {
    constructor(user) {
      const has = new Collection();
      Object.assign(this, { id: user.id, user, nickname: null, permissions: new PermissionsBitField(0n), joinedTimestamp: Date.now() - 864e6, joinedAt: new Date(Date.now() - 864e6), voice: { channel: null, channelId: null }, presence: { status: "online", activities: [] }, bannable: true, kickable: true, moderatable: true, manageable: true, pending: false, premiumSince: null, communicationDisabledUntil: null });
      const roles = (list) => [list].flat().map((r) => (typeof r === "string" ? guild.roles.cache.get(r) : r)).filter(Boolean);
      this.roles = {
        cache: has,
        member: this,
        get highest() {
          return has.sorted((a, b) => b.position - a.position).first() ?? guild.roles.everyone;
        },
        add: async (r) => {
          for (const x of roles(r)) {
            has.set(x.id, x);
            x.members.set(this.id, this);
            note(`${this.displayName} got the role ${x.name}`);
          }
          return this;
        },
        remove: async (r) => {
          for (const x of roles(r)) {
            if (has.delete(x.id)) note(`${this.displayName} lost the role ${x.name}`);
            x.members.delete(this.id);
          }
          return this;
        },
        set: async (r) => {
          has.clear();
          return this.roles.add(r);
        },
      };
    }
    get guild() {
      return guild;
    }
    get displayName() {
      return this.nickname ?? this.user.displayName;
    }
    displayAvatarURL() {
      return this.user.displayAvatarURL();
    }
    async send(p) {
      return this.user.send(p);
    }
    async fetch() {
      return this;
    }
    async setNickname(n) {
      this.nickname = n;
      note(`${this.user.username} is now called ${n ?? this.user.username}`);
      return this;
    }
    async kick(why) {
      return gone(this, "was kicked", why);
    }
    async ban(o) {
      return gone(this, "was banned", typeof o === "string" ? o : o?.reason);
    }
    async timeout(ms, why) {
      this.communicationDisabledUntil = ms ? new Date(Date.now() + ms) : null;
      note(ms ? `${this.displayName} can't write for ${Math.round(ms / 1000)} s${why ? `: ${why}` : ""}` : `${this.displayName} may write again`);
      return this;
    }
    isCommunicationDisabled() {
      return Boolean(this.communicationDisabledUntil && this.communicationDisabledUntil > new Date());
    }
    async edit() {
      return this;
    }
    toString() {
      return `<@${this.id}>`;
    }
  }
  const gone = (m, what, why) => {
    guild.members.cache.delete(m.id);
    note(`${m.displayName} ${what}${why ? `: ${why}` : ""}`);
    return m;
  };

  class Channel {
    constructor(name, type = 0) {
      Object.assign(this, { id: newId(), name, type, topic: null, nsfw: false, parent: null, parentId: null, position: 0, rateLimitPerUser: 0, createdTimestamp: born, createdAt: new Date(born), lastMessageId: null, permissionOverwrites: { cache: new Collection(), edit: async () => this, create: async () => this, set: async () => this, delete: async () => this } });
      const cache = new Collection();
      this.messages = {
        cache,
        fetch: async (what) => {
          if (typeof what === "string") {
            if (!cache.has(what)) throw new DiscordAPIError("Unknown Message", 10008);
            return cache.get(what);
          }
          return new Collection([...cache].reverse().slice(0, what?.limit ?? 50));
        },
        delete: async (m) => cache.get(m?.id ?? m)?.delete(),
        fetchPinned: async () => cache.filter((m) => m.pinned),
      };
      this.threads = { cache: new Collection(), create: async (o) => makeChannel(o.name, 11) };
    }
    get guild() {
      return this.type === 1 ? null : guild;
    }
    get guildId() {
      return this.guild?.id ?? null;
    }
    get client() {
      return client;
    }
    get members() {
      return guild.members.cache;
    }
    get url() {
      return `https://discord.com/channels/${guild.id}/${this.id}`;
    }
    async send(p) {
      return post(p, { channel: this });
    }
    async sendTyping() {
      send("typing");
    }
    async bulkDelete(what) {
      const all = typeof what === "number" ? [...this.messages.cache.values()].slice(-what) : what.map ? what.map((m) => (typeof m === "string" ? this.messages.cache.get(m) : m)) : [...what.values()];
      const out = new Collection();
      for (const m of all.filter(Boolean)) {
        out.set(m.id, m);
        await m.delete();
      }
      return out;
    }
    createMessageCollector(o) {
      return new Collector("message", (m) => m.channel === this, o);
    }
    awaitMessages(o) {
      return new Collector("message", (m) => m.channel === this, o).all(o);
    }
    createMessageComponentCollector(o) {
      return new Collector("press", (i) => i.channel === this, o);
    }
    awaitMessageComponent(o) {
      return new Collector("press", (i) => i.channel === this, { ...o, max: 1 }).one();
    }
    isTextBased() {
      return this.type !== 2 && this.type !== 4;
    }
    isSendable() {
      return this.isTextBased();
    }
    isThread() {
      return this.type === 11;
    }
    isDMBased() {
      return this.type === 1;
    }
    isVoiceBased() {
      return this.type === 2;
    }
    permissionsFor() {
      return new PermissionsBitField(0n);
    }
    async setName(n) {
      this.name = n;
      return this;
    }
    async setTopic(t) {
      this.topic = t;
      return this;
    }
    async setRateLimitPerUser(s) {
      this.rateLimitPerUser = s;
      note(s ? `Slow mode in #${this.name}: one message every ${s} s` : `Slow mode in #${this.name} is off`);
      return this;
    }
    async setParent() {
      return this;
    }
    async edit(o) {
      return Object.assign(this, o);
    }
    async fetch() {
      return this;
    }
    async createWebhook(o) {
      return { id: newId(), name: o?.name, send: (p) => post(p, { channel: this }), delete: async () => {} };
    }
    async createInvite() {
      return { code: "test", url: "https://discord.gg/test" };
    }
    async delete() {
      guild.channels.cache.delete(this.id);
      note(`#${this.name} was deleted`);
      return this;
    }
    toString() {
      return `<#${this.id}>`;
    }
  }
  const dms = new Map();
  const dm = (user) => dms.get(user) ?? dms.set(user, new Channel(user.username, 1)).get(user);
  const makeChannel = (name, type = 0) => {
    const c = new Channel(name, type);
    guild.channels.cache.set(c.id, c);
    note(type === 11 ? `The thread ${name} was opened` : type === 4 ? `The category ${name} was made` : `#${name} was made`);
    return c;
  };

  const krix = new User("krix");
  const mia = new User("Mia");
  const bot = new User("Your bot", true);
  Object.assign(bot, {
    verified: true,
    presence: { status: "online", activities: [] },
    setActivity(a, o) {
      const x = typeof a === "string" ? { name: a, ...o } : (a ?? {});
      const verb = ["Playing", "Streaming", "Listening to", "Watching", "", "Competing in"][ENUMS.ActivityType[x.type] !== undefined && typeof x.type === "string" ? ENUMS.ActivityType[x.type] : (x.type ?? 0)];
      send("status", { text: `${verb} ${x.state ?? x.name ?? ""}`.trim() });
      return bot.presence;
    },
    setPresence(p) {
      if (p?.activities?.[0]) bot.setActivity(p.activities[0]);
      return bot.presence;
    },
    setStatus: () => bot.presence,
    setUsername: async (n) => Object.assign(bot, { username: n, displayName: n }),
    setAvatar: async () => bot,
  });
  const guild = { id: newId(), name: "Test server", description: null, ownerId: krix.id, createdTimestamp: born, createdAt: new Date(born), premiumSubscriptionCount: 0, premiumTier: 0, verificationLevel: 1, features: [], preferredLocale: "en-US" };
  const general = new Channel("general");
  const members = new Collection([krix, mia, bot].map((u) => [u.id, new Member(u)]));
  const roles = new Lenient(["Member", "Moderator", "Admin"].map((n, i) => new Role(n, i + 1)).map((r) => [r.id, r]));
  const everyone = new Role("@everyone", 0);
  const find = (cache, what, name) => {
    const x = cache.get(what?.id ?? what);
    if (!x) throw new DiscordAPIError(`Unknown ${name}`, 10000);
    return x;
  };
  const commandsOf = {
    cache: new Collection(),
    set: async (all) => register(all, true),
    create: async (one) => register([one]).first(),
    fetch: async () => commandsOf.cache,
    delete: async (id) => void commandsOf.cache.delete(id),
  };
  Object.assign(guild, {
    members: {
      cache: members,
      get me() {
        return members.get(bot.id);
      },
      fetch: async (w) => (w === undefined || w?.query !== undefined || w?.limit !== undefined ? members : find(members, w?.user ?? w, "Member")),
      kick: async (m, why) => find(members, m, "Member").kick(why),
      ban: async (m, o) => find(members, m, "Member").ban(o),
      unban: async () => {},
    },
    channels: { cache: new Lenient([general, ...["welcome", "rules", "logs"].map((n) => new Channel(n))].map((c) => [c.id, c])), fetch: async (id) => (id ? find(guild.channels.cache, id, "Channel") : guild.channels.cache), create: async (o, more) => makeChannel(typeof o === "string" ? o : o.name, (typeof o === "string" ? more?.type : o.type) ?? 0) },
    roles: {
      cache: roles,
      everyone,
      fetch: async (id) => (id ? find(roles, id, "Role") : roles),
      create: async (o) => {
        const r = Object.assign(new Role(o?.name ?? "new role", roles.size + 1), o);
        roles.set(r.id, r);
        note(`The role ${r.name} was made`);
        return r;
      },
    },
    commands: commandsOf,
    emojis: { cache: new Collection(), fetch: async () => new Collection() },
    stickers: { cache: new Collection() },
    bans: { cache: new Collection(), fetch: async () => new Collection(), create: async (m, o) => guild.members.ban(m, o), remove: async () => {} },
    invites: { cache: new Collection(), fetch: async () => new Collection() },
    voiceStates: { cache: new Collection() },
    systemChannel: general,
    systemChannelId: general.id,
    rulesChannel: null,
    iconURL: () => face("T"),
    bannerURL: () => null,
    fetchOwner: async () => members.get(krix.id),
    fetch: async () => guild,
    leave: async () => note("The bot left the server"),
    toString: () => guild.name,
  });
  Object.defineProperty(guild, "memberCount", { get: () => members.size, enumerable: true });

  // ---------- messages ----------

  /** Names instead of ids, as Discord shows them. */
  function pretty(v) {
    const ago = new Intl.RelativeTimeFormat("en", { numeric: "auto" });
    return String(v ?? "")
      .replace(/<@!?(\d+)>/g, (all, id) => `**@${members.get(id)?.displayName ?? "someone"}**`)
      .replace(/<@&(\d+)>/g, (all, id) => `**@${roles.get(id)?.name ?? "role"}**`)
      .replace(/<#(\d+)>/g, (all, id) => `**#${guild.channels.cache.get(id)?.name ?? "channel"}**`)
      .replace(/<\/([^:>]+):\d+>/g, "**/$1**")
      .replace(/<a?:(\w+):\d+>/g, ":$1:")
      .replace(/<t:(\d+)(?::(\w))?>/g, (all, s, how) => {
        const at = new Date(s * 1000);
        const by = (at - Date.now()) / 1000;
        if (how === "R") return Math.abs(by) < 60 ? ago.format(Math.round(by), "second") : Math.abs(by) < 3600 ? ago.format(Math.round(by / 60), "minute") : Math.abs(by) < 86400 ? ago.format(Math.round(by / 3600), "hour") : ago.format(Math.round(by / 86400), "day");
        return at.toLocaleString("en", how === "t" || how === "T" ? { timeStyle: "short" } : how === "d" || how === "D" ? { dateStyle: "long" } : { dateStyle: "medium", timeStyle: "short" });
      })
      .replace(/^-# /gm, "")
      .replace(/\|\|([\s\S]+?)\|\|/g, "$1");
  }
  const emojiOf = (e) => (typeof e === "string" ? e.replace(/<a?:(\w+):\d+>/, ":$1:") : e?.id ? `:${e.name}:` : (e?.name ?? ""));
  const people = (type) => (type === COMPONENT.RoleSelect ? roles : type === COMPONENT.ChannelSelect ? guild.channels.cache : members);

  /** Buttons, menus and the newer layout parts, in the few shapes the room draws. */
  function part(c) {
    if (!c) return null;
    const inside = (l) => (l ?? []).map(part).filter(Boolean);
    switch (c.type) {
      case COMPONENT.ActionRow:
        return { k: "row", items: inside(c.components) };
      case COMPONENT.Button:
        return { k: "button", id: c.custom_id, label: c.label ?? "", emoji: emojiOf(c.emoji), style: ENUMS.ButtonStyle[c.style] !== undefined && typeof c.style === "string" ? ENUMS.ButtonStyle[c.style] : (c.style ?? 2), url: c.url, off: c.disabled === true };
      case COMPONENT.StringSelect:
        return { k: "select", id: c.custom_id, type: c.type, label: c.placeholder ?? "Make a selection", min: c.min_values ?? 1, max: c.max_values ?? 1, off: c.disabled === true, options: (c.options ?? []).map((o) => ({ label: String(o.label), value: String(o.value), about: o.description ?? "", emoji: emojiOf(o.emoji), on: o.default === true })) };
      case COMPONENT.UserSelect:
      case COMPONENT.RoleSelect:
      case COMPONENT.MentionableSelect:
      case COMPONENT.ChannelSelect:
        return { k: "select", id: c.custom_id, type: c.type, label: c.placeholder ?? "Make a selection", min: c.min_values ?? 1, max: c.max_values ?? 1, off: c.disabled === true, options: people(c.type).map((x) => ({ label: x.displayName ?? x.name, value: x.id, about: "", emoji: "", on: false })) };
      case COMPONENT.TextDisplay:
        return { k: "text", text: pretty(c.content) };
      case COMPONENT.Container:
        return { k: "box", color: c.accent_color ?? null, items: inside(c.components) };
      case COMPONENT.Section:
        return { k: "section", items: inside(c.components), side: part(c.accessory) };
      case COMPONENT.Separator:
        return { k: "line" };
      case COMPONENT.Thumbnail:
        return { k: "pics", items: [String(c.media?.url ?? "")] };
      case COMPONENT.MediaGallery:
        return { k: "pics", items: (c.items ?? []).map((i) => String(i.media?.url ?? "")) };
      case COMPONENT.File:
        return { k: "text", text: String(c.file?.url ?? "file").replace("attachment://", "") };
      default:
        return null;
    }
  }
  const card = (e) => ({
    title: pretty(e.title),
    url: e.url,
    text: pretty(e.description),
    color: e.color ?? null,
    author: e.author?.name ?? "",
    footer: [e.footer?.text, e.timestamp && new Date(e.timestamp).toLocaleString("en", { dateStyle: "medium", timeStyle: "short" })].filter(Boolean).join("  "),
    fields: (e.fields ?? []).map((f) => ({ name: pretty(f.name), text: pretty(f.value), inline: f.inline === true })),
    image: e.image?.url ?? "",
    thumb: e.thumbnail?.url ?? "",
  });

  /** What was handed to send, reply or edit, checked the way Discord checks it. */
  function read(p, old) {
    const o = typeof p === "string" || typeof p === "number" ? { content: String(p) } : (p ?? {});
    if (typeof o !== "object") throw told("MessageContentType", "Message content must be a string.");
    const has = (k) => o[k] !== undefined;
    const flags = bitsOf(o.flags, FLAG) | (o.ephemeral ? FLAG.Ephemeral : 0);
    const next = {
      content: has("content") ? (o.content === null ? "" : String(o.content)) : (old?.content ?? ""),
      embeds: has("embeds") ? plain(o.embeds ?? []) : (old?.embeds ?? []),
      components: has("components") ? plain(o.components ?? []) : (old?.components ?? []),
      files: has("files") ? (o.files ?? []).map((f) => ({ name: String(f?.name ?? (typeof f === "string" ? f.split("/").pop() : "file")) })) : (old?.files ?? []),
      flags: flags || (old?.flags ?? 0),
    };
    if (!next.content && !next.embeds.length && !next.components.length && !next.files.length && !o.poll && !o.stickers) throw new DiscordAPIError("Cannot send an empty message", 50006);
    if (next.content.length > 2000) throw new DiscordAPIError("Invalid Form Body\ncontent[BASE_TYPE_MAX_LENGTH]: Must be 2000 or fewer in length.");
    if (next.embeds.length > 10) throw new DiscordAPIError("Invalid Form Body\nembeds[BASE_TYPE_MAX_LENGTH]: Must be 10 or fewer in length.");
    for (const e of next.embeds) {
      if ((e.description ?? "").length > 4096) throw new DiscordAPIError("Invalid Form Body\nembeds[0].description[BASE_TYPE_MAX_LENGTH]: Must be 4096 or fewer in length.");
      if ((e.fields ?? []).length > 25) throw new DiscordAPIError("Invalid Form Body\nembeds[0].fields[BASE_TYPE_MAX_LENGTH]: Must be 25 or fewer in length.");
    }
    const v2 = next.flags & FLAG.IsComponentsV2;
    if (!v2 && next.components.some((c) => c.type !== COMPONENT.ActionRow)) throw new DiscordAPIError("Invalid Form Body\ncomponents: These components need the flag MessageFlags.IsComponentsV2.");
    if (v2 && (next.content || next.embeds.length)) throw new DiscordAPIError("Invalid Form Body\nWith MessageFlags.IsComponentsV2 a message can't have content or embeds.");
    if (!v2 && next.components.length > 5) throw new DiscordAPIError("Invalid Form Body\ncomponents[BASE_TYPE_MAX_LENGTH]: Must be 5 or fewer in length.");
    for (const c of next.components) if (c.type === COMPONENT.ActionRow && (!c.components?.length || c.components.length > 5)) throw new DiscordAPIError("Invalid Form Body\ncomponents[0].components[BASE_TYPE_BAD_LENGTH]: Must be between 1 and 5 in length.");
    return next;
  }

  class Message {
    constructor(author, channel, payload, more = {}) {
      Object.assign(this, { id: newId(), author, channel, channelId: channel.id, createdTimestamp: Date.now(), createdAt: new Date(), editedAt: null, editedTimestamp: null, pinned: false, system: false, type: more.ref ? 19 : 0, webhookId: null, attachments: new Collection(), stickers: new Collection(), poll: null, tts: false, ...payload });
      Object.defineProperty(this, "extra", { value: { thinking: more.thinking, ref: more.ref, command: more.command, was: more.was } });
      this.reference = more.ref ? { messageId: more.ref.id, channelId: channel.id, guildId: guild.id } : null;
      const reactions = new Collection();
      this.reactions = {
        cache: reactions,
        resolve: (e) => reactions.get(emojiOf(e)),
        removeAll: async () => {
          reactions.clear();
          this.show();
        },
      };
      channel.messages.cache.set(this.id, this);
      channel.lastMessageId = this.id;
    }
    get member() {
      return members.get(this.author.id) ?? null;
    }
    get guild() {
      return this.channel.guild;
    }
    get guildId() {
      return this.guild?.id ?? null;
    }
    get client() {
      return client;
    }
    get deletable() {
      return true;
    }
    get editable() {
      return this.author === bot;
    }
    get cleanContent() {
      return pretty(this.content).replace(/\*\*(@|#)([^*]+)\*\*/g, "$1$2");
    }
    get url() {
      return `${this.channel.url}/${this.id}`;
    }
    get mentions() {
      const ids = [...this.content.matchAll(/<@!?(\d+)>/g)].map((m) => m[1]);
      const users = new Collection(ids.filter((id) => members.has(id)).map((id) => [id, members.get(id).user]));
      const to = this.extra.ref?.author;
      return { users, members: users.mapValues((u) => members.get(u.id)), roles: new Collection([...this.content.matchAll(/<@&(\d+)>/g)].map((m) => [m[1], roles.get(m[1])])), channels: new Collection([...this.content.matchAll(/<#(\d+)>/g)].map((m) => [m[1], guild.channels.cache.get(m[1])])), everyone: /@(everyone|here)\b/.test(this.content), repliedUser: to ?? null, has: (x) => users.has(x?.id ?? x) || to?.id === (x?.id ?? x) };
    }
    inGuild() {
      return Boolean(this.guild);
    }
    /** Puts it into the room, or changes it there. */
    show() {
      const { thinking, ref, command, was } = this.extra;
      send("message", {
        m: {
          id: this.id,
          at: this.createdTimestamp,
          name: this.author.displayName,
          bot: this.author.bot,
          me: this.author === krix,
          place: this.channel === general ? "" : this.channel.type === 1 ? `Private message to ${this.channel.name}` : this.channel.type === 11 ? `In the thread ${this.channel.name}` : `In #${this.channel.name}`,
          text: pretty(this.content),
          edited: Boolean(this.editedAt),
          thinking: thinking === true,
          onlyYou: Boolean(this.flags & FLAG.Ephemeral),
          to: command ? { name: command.user.displayName, text: `/${command.name}` } : ref ? { name: ref.author.displayName, text: pretty(was).slice(0, 90) } : null,
          cards: this.embeds.map(card),
          parts: this.components.map(part).filter(Boolean),
          files: this.files.map((f) => f.name),
          reactions: this.reactions.cache.map((r) => ({ emoji: emojiOf(r.emoji), count: r.count, me: r.users.cache.has(krix.id) })),
        },
      });
      return this;
    }
    async reply(p) {
      return post(p, { channel: this.channel, ref: this, was: this.content });
    }
    async edit(p) {
      if (this.author !== bot) throw new DiscordAPIError("Cannot edit a message authored by another user", 50005);
      Object.assign(this, read(p, this), { editedAt: new Date(), editedTimestamp: Date.now() });
      this.extra.thinking = false;
      return this.show();
    }
    async delete() {
      if (!this.channel.messages.cache.delete(this.id)) throw new DiscordAPIError("Unknown Message", 10008);
      send("delete", { id: this.id });
      hear("GuildMessages", "messageDelete", this);
      return this;
    }
    async fetch() {
      return this;
    }
    async fetchReference() {
      return this.extra.ref;
    }
    async react(e) {
      return this.reaction(e, bot);
    }
    /** `who` presses an emoji, on or off. */
    reaction(e, who, off) {
      const name = emojiOf(e);
      const r = this.reactions.cache.ensure(name, () => {
        const users = new Collection();
        const one = {
          message: this,
          emoji: { id: null, name, toString: () => name },
          get count() {
            return users.size;
          },
          get me() {
            return users.has(bot.id);
          },
          partial: false,
          fetch: async () => one,
          remove: async () => {
            this.reactions.cache.delete(name);
            this.show();
          },
          users: {
            cache: users,
            fetch: async () => users,
            remove: async (u) => {
              users.delete(u?.id ?? u ?? bot.id);
              if (!users.size) this.reactions.cache.delete(name);
              this.show();
            },
          },
        };
        return one;
      });
      if (off) r.users.cache.delete(who.id);
      else r.users.cache.set(who.id, who);
      if (!r.count) this.reactions.cache.delete(name);
      this.show();
      return r;
    }
    async pin() {
      this.pinned = true;
      note("A message was pinned");
    }
    async unpin() {
      this.pinned = false;
    }
    async crosspost() {
      return this;
    }
    async suppressEmbeds() {
      this.embeds = [];
      return this.show();
    }
    async startThread(o) {
      return makeChannel(o.name, 11);
    }
    async removeAttachments() {
      this.files = [];
      return this.show();
    }
    createMessageComponentCollector(o) {
      return new Collector("press", (i) => i.message === this, o);
    }
    awaitMessageComponent(o) {
      return new Collector("press", (i) => i.message === this, { ...o, max: 1 }).one();
    }
    createReactionCollector(o) {
      return new Collector("reaction", (r) => r.message === this, o);
    }
    awaitReactions(o) {
      return new Collector("reaction", (r) => r.message === this, o).all(o);
    }
    toString() {
      return this.content;
    }
  }
  const post = (p, { channel, ...more }) => {
    if (!alive) throw told("TokenInvalid", "The bot isn't logged in, so it can't send anything.");
    return new Message(bot, channel, read(p), more).show();
  };

  // ---------- collectors ----------

  const collectors = new Set();
  class Collector extends Emitter {
    constructor(what, mine, o = {}) {
      super();
      Object.assign(this, { what, mine, options: o, collected: new Collection(), ended: false, total: 0 });
      collectors.add(this);
      const ms = o.time;
      if (ms) this.timer = setTimeout(() => this.stop("time"), ms);
      this.rest();
    }
    rest() {
      clearTimeout(this.idle);
      if (this.options.idle) this.idle = setTimeout(() => this.stop("idle"), this.options.idle);
    }
    async take(x, ...more) {
      const { filter, max, componentType } = this.options;
      if (this.ended || !this.mine(x) || (componentType && componentType !== x.componentType)) return;
      if (filter && !(await filter(x, ...more, this.collected))) return void this.emit("ignore", x);
      this.collected.set(x.id ?? x.emoji?.name, x);
      this.total++;
      this.rest();
      this.emit("collect", x, ...more);
      if (max && this.total >= max) this.stop("limit");
    }
    stop(why = "user") {
      if (this.ended) return;
      this.ended = true;
      clearTimeout(this.timer);
      clearTimeout(this.idle);
      collectors.delete(this);
      this.emit("end", this.collected, why);
    }
    resetTimer({ time } = {}) {
      clearTimeout(this.timer);
      const ms = time ?? this.options.time;
      if (ms) this.timer = setTimeout(() => this.stop("time"), ms);
    }
    one() {
      return new Promise((yes, no) => this.on("end", (all, why) => (all.size ? yes(all.first()) : no(told("InteractionCollectorError", `Collector received no interactions before ending with reason: ${why}`)))));
    }
    all(o) {
      return new Promise((yes, no) => this.on("end", (got, why) => (o?.errors?.includes(why) ? no(got) : yes(got))));
    }
  }
  const collect = (what, ...x) => [...collectors].filter((c) => c.what === what).forEach((c) => void c.take(...x).catch((e) => console.error(e)));

  // ---------- interactions ----------

  class Interaction {
    constructor(is, more) {
      Object.assign(this, { id: newId(), is, user: krix, member: members.get(krix.id), channel: general, channelId: general.id, guild, guildId: guild.id, applicationId: bot.id, locale: "en-US", guildLocale: "en-US", createdTimestamp: Date.now(), createdAt: new Date(), replied: false, deferred: false, ephemeral: null, token: "test", memberPermissions: new PermissionsBitField(0n), appPermissions: new PermissionsBitField(0n), ...more });
      if (is === "complete") return;
      this.late = setTimeout(() => {
        note("The application did not respond");
        console.warn(`Nothing answered ${is === "command" ? `/${this.commandName}` : is === "modal" ? `the form “${this.customId}”` : `“${this.customId}”`} within 3 seconds. Discord wants reply() or deferReply() by then.`);
      }, 3000);
    }
    get client() {
      return client;
    }
    #first() {
      if (this.replied || this.deferred || this.shown) throw told("InteractionAlreadyReplied", "The reply to this interaction has already been sent or deferred.");
      clearTimeout(this.late);
    }
    #say(p, thinking) {
      const about = this.is === "command" ? { command: { user: this.user, name: this.commandName } } : this.message ? { ref: this.message, was: this.message.content || "a message" } : {};
      const m = new Message(bot, this.channel, thinking ? { content: "", embeds: [], components: [], files: [], flags: bitsOf(p?.flags, FLAG) | (p?.ephemeral ? 64 : 0) } : read(p), { ...about, thinking });
      return m.show();
    }
    async reply(p) {
      const wants = p?.withResponse;
      const checked = read(p);
      this.#first();
      this.replied = true;
      this.ephemeral = Boolean(checked.flags & 64);
      this.answer = this.#say(p);
      return wants ? { interaction: this, resource: { message: this.answer } } : this.answer;
    }
    async deferReply(p) {
      this.#first();
      this.deferred = true;
      this.answer = this.#say(p, true);
      return p?.withResponse ? { interaction: this, resource: { message: this.answer } } : this.answer;
    }
    async editReply(p) {
      if (!this.replied && !this.deferred) throw told("InteractionNotReplied", "The reply to this interaction has not been sent or deferred.");
      this.replied = true;
      return (this.answer ?? this.message).edit(p);
    }
    async followUp(p) {
      if (!this.replied && !this.deferred) throw told("InteractionNotReplied", "The reply to this interaction has not been sent or deferred.");
      if (this.deferred && !this.replied && this.answer) return this.editReply(p);
      return this.#say(p);
    }
    async deleteReply() {
      return (this.answer ?? this.message)?.delete();
    }
    async fetchReply() {
      return this.answer ?? this.message;
    }
    async update(p) {
      this.#first();
      this.replied = true;
      const m = await this.message.edit(p);
      return p?.withResponse ? { interaction: this, resource: { message: m } } : m;
    }
    async deferUpdate() {
      this.#first();
      this.deferred = true;
      return this.message;
    }
    async showModal(modal) {
      this.#first();
      this.shown = true;
      const d = plain(modal);
      const fields = (d.components ?? []).flatMap((c) => (c.type === COMPONENT.Label ? [{ ...c.component, label: c.label, about: c.description }] : (c.components ?? []))).filter((c) => c?.custom_id);
      send("modal", { modal: { id: String(d.custom_id), title: String(d.title ?? ""), fields: fields.map((f) => ({ id: String(f.custom_id), label: String(f.label ?? ""), about: String(f.about ?? f.placeholder ?? ""), long: f.style === 2, value: String(f.value ?? ""), needed: f.required !== false, max: f.max_length ?? 4000, options: f.options?.map((o) => ({ label: String(o.label), value: String(o.value) })) })) } });
      // eslint-disable-next-line @typescript-eslint/no-this-alias -- the form that opens belongs to this one
      asked = this;
    }
    awaitModalSubmit(o) {
      return new Collector("modal", () => true, { ...o, max: 1 }).one();
    }
    async respond(all) {
      send("choices", { n: this.n, list: (all ?? []).slice(0, 25).map((c) => ({ name: String(c.name), value: String(c.value) })) });
      this.replied = true;
    }
    inGuild() {
      return true;
    }
    inCachedGuild() {
      return true;
    }
    isRepliable() {
      return this.is !== "complete";
    }
    isCommand() {
      return this.is === "command";
    }
    isChatInputCommand() {
      return this.is === "command";
    }
    isAutocomplete() {
      return this.is === "complete";
    }
    isMessageComponent() {
      return this.is === "press";
    }
    isButton() {
      return this.componentType === COMPONENT.Button;
    }
    isAnySelectMenu() {
      return this.is === "press" && !this.isButton();
    }
    isStringSelectMenu() {
      return this.componentType === COMPONENT.StringSelect;
    }
    isSelectMenu() {
      return this.isStringSelectMenu();
    }
    isUserSelectMenu() {
      return this.componentType === COMPONENT.UserSelect;
    }
    isRoleSelectMenu() {
      return this.componentType === COMPONENT.RoleSelect;
    }
    isChannelSelectMenu() {
      return this.componentType === COMPONENT.ChannelSelect;
    }
    isMentionableSelectMenu() {
      return this.componentType === COMPONENT.MentionableSelect;
    }
    isModalSubmit() {
      return this.is === "modal";
    }
    isContextMenuCommand() {
      return false;
    }
    isUserContextMenuCommand() {
      return false;
    }
    isMessageContextMenuCommand() {
      return false;
    }
    toString() {
      return this.commandName ? `/${this.commandName}` : (this.customId ?? "");
    }
  }
  let asked = null;

  /** What was filled in for a command, read the way a bot reads it. */
  function optionsOf({ group = null, sub = null, values = {} }, focused) {
    const get = (name, needed) => {
      const v = values[name];
      if (v === undefined || v === "") {
        if (needed) throw told("CommandInteractionOptionNotFound", `Required option "${name}" not found.`);
        return null;
      }
      return v;
    };
    const as = (f) => (name, needed) => {
      const v = get(name, needed);
      return v === null ? null : f(v);
    };
    const user = as((v) => members.get(v)?.user ?? krix);
    return {
      getString: as(String),
      getInteger: as((v) => Math.trunc(Number(v))),
      getNumber: as(Number),
      getBoolean: as((v) => v === true || v === "true"),
      getUser: user,
      getMember: as((v) => members.get(v) ?? null),
      getChannel: as((v) => guild.channels.cache.get(v)),
      getRole: as((v) => roles.get(v)),
      getMentionable: as((v) => members.get(v) ?? roles.get(v)),
      getAttachment: () => null,
      getSubcommand: (needed = true) => (sub || !needed ? sub : get("subcommand", true)),
      getSubcommandGroup: () => group,
      getFocused: (whole) => (whole ? { name: focused, value: String(values[focused] ?? "") } : String(values[focused] ?? "")),
      get: (name, needed) => {
        const v = get(name, needed);
        return v === null ? null : { name, value: v, user: members.get(v)?.user, member: members.get(v) };
      },
      data: Object.entries(values).map(([name, value]) => ({ name, value })),
      resolved: null,
    };
  }

  function register(all, whole) {
    if (whole) commandsOf.cache.clear();
    const out = new Collection();
    for (const c of plain([...(all.values ? all.values() : all)])) {
      if (!c?.name || (c.type ?? 1) !== 1) continue;
      if (!c.description) throw new DiscordAPIError(`Invalid Form Body\n${c.name}: description[BASE_TYPE_REQUIRED]: This field is required`);
      const old = commandsOf.cache.findKey((x) => x.name === c.name);
      if (old) commandsOf.cache.delete(old);
      const one = { id: newId(), ...c };
      commandsOf.cache.set(one.id, one);
      out.set(one.id, one);
    }
    const names = (type) => (type === 6 || type === 9 ? members.map((m) => ({ name: m.displayName, value: m.id })) : type === 7 ? guild.channels.cache.map((x) => ({ name: `#${x.name}`, value: x.id })) : type === 8 ? roles.map((r) => ({ name: r.name, value: r.id })) : undefined);
    const option = (o) => ({ name: String(o.name), about: String(o.description ?? ""), type: o.type, needed: o.required === true, live: o.autocomplete === true, choices: names(o.type) ?? o.choices?.map((x) => ({ name: String(x.name), value: String(x.value) })) });
    const rows = [];
    for (const c of commandsOf.cache.values()) {
      const walk = (options, path) => {
        const deeper = (options ?? []).filter((o) => o.type === 1 || o.type === 2);
        if (deeper.length) for (const o of deeper) walk(o.options, [...path, { name: o.name, type: o.type, about: o.description }]);
        else rows.push({ name: c.name, group: path.find((x) => x.type === 2)?.name ?? null, sub: path.find((x) => x.type === 1)?.name ?? null, about: String(path.at(-1)?.about ?? c.description), options: (options ?? []).map(option) });
      };
      walk(c.options, []);
    }
    send("commands", { list: rows });
    return out;
  }

  // ---------- the client ----------

  let client = null;
  let alive = false;
  let intents = 0;
  const missing = new Set();
  /** An event reaches the bot only when it asked for that kind. The one time it didn't, the room says why nothing happens. */
  function hear(intent, name, ...args) {
    if (!client || !alive) return;
    if (!(intents & INTENT[intent])) {
      if (!missing.has(intent) && client.listenerCount(name)) console.warn(`The bot listens for ${name}, but didn't ask for the intent GatewayIntentBits.${intent}. Discord doesn't send it then.`);
      return void missing.add(intent);
    }
    client.emit(name, ...args);
  }
  class Client extends Emitter {
    constructor(o = {}) {
      super();
      if (o.intents === undefined) throw told("ClientMissingIntents", "Valid intents must be provided for the Client.");
      Object.assign(this, { options: o, token: null, user: null, application: null, readyAt: null, readyTimestamp: null, ws: { ping: 42, status: 0 }, shard: null, voice: { adapters: new Map() } });
      intents = bitsOf(o.intents, INTENT);
      this.guilds = { cache: new Lenient([[guild.id, guild]]), fetch: async () => guild };
      this.channels = { cache: guild.channels.cache, fetch: guild.channels.fetch };
      this.users = { cache: new Collection([krix, mia, bot].map((u) => [u.id, u])), fetch: async (id) => (members.get(id?.id ?? id)?.user ?? krix), send: async (id, p) => krix.send(p) };
      this.emojis = { cache: new Collection() };
      this.rest = new REST();
      // eslint-disable-next-line @typescript-eslint/no-this-alias -- there is one bot in the room
      client = this;
    }
    get uptime() {
      return this.readyTimestamp ? Date.now() - this.readyTimestamp : null;
    }
    async login(token) {
      this.token = token ?? "test";
      await wait(200);
      if (this.readyAt) return this.token;
      alive = true;
      this.user = bot;
      this.application = { id: bot.id, name: bot.username, commands: commandsOf, fetch: async () => this.application, owner: krix };
      this.readyAt = new Date();
      this.readyTimestamp = Date.now();
      send("ready", { name: bot.displayName });
      if (this.options.presence) bot.setPresence(this.options.presence);
      this.emit("ready", this);
      this.emit("clientReady", this);
      setTimeout(findCommands, 250);
      return this.token;
    }
    isReady() {
      return Boolean(this.readyAt);
    }
    async destroy() {
      if (alive) stop("The bot logged out");
    }
    generateInvite() {
      return "https://discord.com/oauth2/authorize";
    }
  }
  const stop = (why) => {
    alive = false;
    send("stopped", { text: why });
  };

  /** Commands usually go to Discord through a script of their own. The room finds them without it. */
  function findCommands() {
    if (commandsOf.cache.size) return;
    const mine = built.map((b) => b.toJSON()).filter((c) => c.name && c.description);
    if (mine.length) {
      register(mine);
      if (!later) console.warn("The slash commands work in this room, but nothing in the project hands them to Discord yet (REST.put or client.application.commands.set).");
    } else if (later) {
      deploying = true;
      setTimeout(() => (deploying = false), 2000);
      try {
        load(later);
      } catch (e) {
        console.error(e);
      }
      setTimeout(() => !commandsOf.cache.size && built.length && register(built.map((b) => b.toJSON()).filter((c) => c.name && c.description)), 600);
    }
  }

  class REST {
    setToken() {
      return this;
    }
    async put(route, o) {
      return /command/i.test(route) ? register(o?.body ?? [], true).toJSON() : {};
    }
    async post(route, o) {
      return /command/i.test(route) ? register([o?.body]).first() : {};
    }
    async get(route) {
      return /command/i.test(route) ? commandsOf.cache.toJSON() : {};
    }
    async patch() {
      return {};
    }
    async delete() {}
    on() {
      return this;
    }
  }
  const Routes = new Proxy({}, { get: (t, k) => (...a) => `/${String(k)}/${a.join("/")}` });

  // ---------- the module ----------

  const ENUMS = {
    GatewayIntentBits: INTENT,
    MessageFlags: FLAG,
    ComponentType: COMPONENT,
    PermissionFlagsBits: RIGHTS,
    Colors: COLORS,
    ButtonStyle: both(list("Primary Secondary Success Danger Link Premium", 1)),
    TextInputStyle: both(list("Short Paragraph", 1)),
    ActivityType: both(list("Playing Streaming Listening Watching Custom Competing")),
    ChannelType: both({ ...list("GuildText DM GuildVoice GroupDM GuildCategory GuildAnnouncement"), AnnouncementThread: 10, PublicThread: 11, PrivateThread: 12, GuildStageVoice: 13, GuildForum: 15 }),
    ApplicationCommandOptionType: both(list("Subcommand SubcommandGroup String Integer Boolean User Channel Role Mentionable Number Attachment", 1)),
    ApplicationCommandType: both(list("ChatInput User Message", 1)),
    InteractionType: both(list("Ping ApplicationCommand MessageComponent ApplicationCommandAutocomplete ModalSubmit", 1)),
    SeparatorSpacingSize: both(list("Small Large", 1)),
    InteractionContextType: both(list("Guild BotDM PrivateChannel")),
    ApplicationIntegrationType: both(list("GuildInstall UserInstall")),
    PresenceUpdateStatus: { Online: "online", Idle: "idle", DoNotDisturb: "dnd", Invisible: "invisible", Offline: "offline" },
    Partials: list("User Channel GuildMember Message Reaction GuildScheduledEvent ThreadMember"),
    OverwriteType: list("Role Member"),
    AuditLogEvent: new Proxy({}, { get: (t, k) => k }),
    Events: new Proxy({ ClientReady: "clientReady", MessageBulkDelete: "messageDeleteBulk", MessageReactionAdd: "messageReactionAdd" }, { get: (t, k) => (typeof k === "string" ? (t[k] ?? k[0].toLowerCase() + k.slice(1)) : undefined) }),
  };
  const mark = (a, b = a) => (text) => `${a}${text}${b}`;
  const known = {
    ...ENUMS,
    ...BUILDERS,
    AttachmentBuilder,
    Client,
    Collection,
    REST,
    Routes,
    IntentsBitField,
    PermissionsBitField,
    MessageFlagsBitField: Object.assign(class extends BitField {}, { Flags: FLAG }),
    DiscordAPIError,
    DiscordjsError: Error,
    BaseInteraction: Interaction,
    ChatInputCommandInteraction: Interaction,
    ButtonInteraction: Interaction,
    Message,
    User,
    GuildMember: Member,
    GuildChannel: Channel,
    TextChannel: Channel,
    Role,
    version: "14.25.1",
    codeBlock: (a, b) => (b === undefined ? `\`\`\`\n${a}\n\`\`\`` : `\`\`\`${a}\n${b}\n\`\`\``),
    bold: mark("**"),
    italic: mark("*"),
    underline: mark("__"),
    strikethrough: mark("~~"),
    inlineCode: mark("`"),
    spoiler: mark("||"),
    quote: mark("> ", ""),
    blockQuote: mark(">>> ", ""),
    subtext: mark("-# ", ""),
    heading: (t, n = 1) => `${"#".repeat(n)} ${t}`,
    hyperlink: (t, u) => `[${t}](${u})`,
    hideLinkEmbed: (u) => `<${u}>`,
    userMention: (id) => `<@${id}>`,
    channelMention: (id) => `<#${id}>`,
    roleMention: (id) => `<@&${id}>`,
    time: (d, how) => `<t:${Math.floor((d === undefined ? Date.now() : d instanceof Date ? d.getTime() : d * 1000) / 1000)}${how ? `:${how}` : ""}>`,
    TimestampStyles: { ShortTime: "t", LongTime: "T", ShortDate: "d", LongDate: "D", ShortDateTime: "f", LongDateTime: "F", RelativeTime: "R" },
    escapeMarkdown: (s) => s,
    resolveColor: color,
  };
  const asking = new Set();
  const discord = new Proxy(known, {
    get: (t, k) => {
      if (k in t || typeof k !== "string" || ["__esModule", "default", "then"].includes(k)) return t[k];
      if (!asking.has(k)) console.warn(`This room doesn't know “${k}” from discord.js. On a real machine it may work.`);
      asking.add(k);
      return undefined;
    },
  });

  // ---------- the parts of Node small bots use ----------

  const ROOT = "/app";
  const disk = new Map(Object.entries(files).map(([p, t]) => [`${ROOT}/${p}`, t]));
  const path = {
    sep: "/",
    normalize: (p) => {
      const out = [];
      for (const s of p.split("/")) {
        if (s === "..") out.pop();
        else if (s && s !== ".") out.push(s);
      }
      return (p.startsWith("/") ? "/" : "") + out.join("/");
    },
    join: (...a) => path.normalize(a.filter(Boolean).join("/")),
    resolve: (...a) => {
      let at = ROOT;
      for (const x of a) at = x.startsWith("/") ? x : `${at}/${x}`;
      return path.normalize(at);
    },
    dirname: (p) => p.replace(/\/[^/]*$/, "") || "/",
    basename: (p, end) => {
      const b = p.split("/").pop();
      return end && b.endsWith(end) ? b.slice(0, -end.length) : b;
    },
    extname: (p) => /[^/]\.[^./]*$/.exec(p)?.[0].slice(1) ?? "",
    isAbsolute: (p) => p.startsWith("/"),
    relative: (a, b) => (b.startsWith(`${a}/`) ? b.slice(a.length + 1) : b),
    parse: (p) => ({ root: "/", dir: path.dirname(p), base: path.basename(p), ext: path.extname(p), name: path.basename(p, path.extname(p)) }),
  };
  path.posix = path;
  const full = (p) => path.resolve(String(p?.pathname ?? p).replace(/^file:\/\//, ""));
  const lost = (what, p) => Object.assign(new Error(`ENOENT: no such file or directory, ${what} '${p}'`), { code: "ENOENT" });
  const inside = (dir) => [...disk.keys()].filter((k) => k.startsWith(`${dir}/`));
  const folders = new Set();
  const stat = (p) => {
    const at = full(p);
    const file = disk.has(at);
    if (!file && !inside(at).length && !folders.has(at) && at !== ROOT) throw lost("stat", at);
    return { isFile: () => file, isDirectory: () => !file, size: file ? disk.get(at).length : 0, mtime: new Date() };
  };
  const fs = {
    existsSync: (p) => {
      try {
        return Boolean(stat(p));
      } catch {
        return false;
      }
    },
    readFileSync: (p) => {
      const at = full(p);
      if (!disk.has(at)) throw lost("open", at);
      return disk.get(at);
    },
    writeFileSync: (p, t) => void disk.set(full(p), String(t)),
    appendFileSync: (p, t) => void disk.set(full(p), (disk.get(full(p)) ?? "") + t),
    readdirSync: (p, o) => {
      const at = full(p);
      stat(p);
      const names = [...new Set(inside(at).map((k) => k.slice(at.length + 1).split("/")[0]))];
      return o?.withFileTypes ? names.map((name) => ({ name, parentPath: at, path: at, isFile: () => disk.has(`${at}/${name}`), isDirectory: () => !disk.has(`${at}/${name}`) })) : names;
    },
    statSync: stat,
    lstatSync: stat,
    mkdirSync: (p) => void folders.add(full(p)),
    unlinkSync: (p) => {
      if (!disk.delete(full(p))) throw lost("unlink", p);
    },
    rmSync: (p) => void [full(p), ...inside(full(p))].forEach((k) => disk.delete(k)),
  };
  fs.promises = Object.fromEntries(Object.entries({ readFile: "readFileSync", writeFile: "writeFileSync", appendFile: "appendFileSync", readdir: "readdirSync", stat: "statSync", mkdir: "mkdirSync", unlink: "unlinkSync", rm: "rmSync" }).map(([k, v]) => [k, async (...a) => fs[v](...a)]));
  fs.promises.access = async (p) => void stat(p);
  for (const k of ["readFile", "writeFile", "appendFile", "readdir", "stat", "mkdir", "unlink"])
    fs[k] = (...a) => {
      const done = a.pop();
      fs.promises[k](...a).then((v) => done(null, v), done);
    };

  /** What stands in .env, and for the ids and keys of a real server something that works in this room. */
  const env = {};
  for (const name of [".env.example", ".env.sample", ".env"])
    for (const line of (files[name] ?? "").split("\n")) {
      const m = /^\s*(?:export\s+)?([\w.]+)\s*=\s*(.*?)\s*$/.exec(line);
      if (m) env[m[1]] = m[2].replace(/^(["'])(.*)\1$/, "$2");
    }
  const fits = (k) => (/TOKEN|SECRET|KEY/.test(k) ? "test" : !/ID$/.test(k) ? undefined : /GUILD|SERVER/.test(k) ? guild.id : /CHANNEL/.test(k) ? general.id : /ROLE/.test(k) ? roles.firstKey() : /OWNER|ADMIN|USER/.test(k) ? krix.id : /CLIENT|APP|BOT/.test(k) ? bot.id : undefined);
  const started = Date.now();
  let deploying = false;
  const process = Object.assign(new Emitter(), {
    env: new Proxy(env, { get: (t, k) => (typeof k === "string" ? (fits(k) ?? t[k]) : undefined) }),
    argv: ["node", `${ROOT}/${main}`],
    cwd: () => ROOT,
    exit: (code = 0) => {
      if (!deploying) stop(`The program ended${code ? ` with code ${code}` : ""}`);
    },
    uptime: () => (Date.now() - started) / 1000,
    memoryUsage: () => ({ rss: 48e6, heapUsed: 21e6, heapTotal: 32e6, external: 2e6 }),
    hrtime: Object.assign(() => [Math.floor(performance.now() / 1000), 0], { bigint: () => BigInt(Math.round(performance.now() * 1e6)) }),
    nextTick: (f, ...a) => queueMicrotask(() => f(...a)),
    platform: "linux",
    arch: "x64",
    version: "v24.0.0",
    versions: { node: "24.0.0" },
    pid: 1,
    title: "node",
    stdout: { write: (t) => console.log(String(t).replace(/\n$/, "")) },
    stderr: { write: (t) => console.error(String(t).replace(/\n$/, "")) },
  });
  const b64 = { to: (s) => btoa(String.fromCharCode(...new TextEncoder().encode(s))), from: (s) => new TextDecoder().decode(Uint8Array.from(atob(s), (c) => c.charCodeAt(0))) };
  const Buffer = { from: (v, how) => { const s = how === "base64" ? b64.from(v) : String(v); return { length: s.length, toString: (to) => (to === "base64" ? b64.to(s) : s) }; }, isBuffer: () => false };
  // setTimeout gives a number here, an object in Node: setInterval(…).unref() has to work all the same.
  for (const k of ["ref", "unref"]) Object.defineProperty(Number.prototype, k, { value() { return this; } });
  Object.assign(window, { process, Buffer, global: window, setImmediate: (f, ...a) => setTimeout(f, 0, ...a) });

  /** Colours for a terminal, which this console leaves out. */
  const paint = new Proxy(function () {}, { get: (t, k) => (k === "__esModule" || typeof k === "symbol" ? undefined : k === "default" ? paint : paint), apply: (t, me, a) => (/^(#|\d)/.test(String(a[0])) && a.length === 1 ? paint : a.join(" ")) });
  const UNITS = { ms: 1, s: 1e3, m: 6e4, h: 36e5, d: 864e5, w: 6048e5 };
  const packages = {
    "discord.js": discord,
    "@discordjs/builders": discord,
    "@discordjs/rest": discord,
    "@discordjs/collection": discord,
    "@discordjs/formatters": discord,
    dotenv: { config: () => ({ parsed: env }) },
    "dotenv/config": {},
    chalk: paint,
    colors: {},
    picocolors: paint,
    ms: (v) => {
      if (typeof v === "number") return v < 6e4 ? `${Math.round(v / 1e3)}s` : v < 36e5 ? `${Math.round(v / 6e4)}m` : v < 864e5 ? `${Math.round(v / 36e5)}h` : `${Math.round(v / 864e5)}d`;
      const m = /^\s*(-?[\d.]+)\s*(ms|[smhdw])?/i.exec(v);
      return m ? Number(m[1]) * UNITS[(m[2] ?? "ms").toLowerCase()] : undefined;
    },
    fs,
    "fs/promises": fs.promises,
    path,
    url: { fileURLToPath: (u) => String(u?.href ?? u).replace(/^file:\/\//, ""), pathToFileURL: (p) => new URL(`file://${full(p)}`), URL, URLSearchParams },
    events: Object.assign(Emitter, { EventEmitter: Emitter, once: (e, n) => new Promise((r) => e.once(n, (...a) => r(a))) }),
    util: { promisify: (f) => (...a) => new Promise((y, n) => f(...a, (e, v) => (e ? n(e) : y(v)))), inspect: (v) => { try { return JSON.stringify(v, null, 2) ?? String(v); } catch { return String(v); } }, format: (...a) => a.join(" ") },
    os: { platform: () => "linux", type: () => "Linux", arch: () => "x64", cpus: () => [{ model: "Test room" }], totalmem: () => 8e9, freemem: () => 4e9, uptime: () => performance.now() / 1000, hostname: () => "test-room", release: () => "6", loadavg: () => [0, 0, 0], EOL: "\n" },
    crypto: { randomUUID: () => crypto.randomUUID?.() ?? newId(), randomInt: (a, b) => (b === undefined ? Math.floor(Math.random() * a) : a + Math.floor(Math.random() * (b - a))), randomBytes: (n) => ({ toString: () => Array.from(crypto.getRandomValues(new Uint8Array(n)), (x) => x.toString(16).padStart(2, "0")).join("") }) },
    "timers/promises": { setTimeout: (ms, v) => wait(ms).then(() => v) },
    timers: { setTimeout: setTimeout.bind(window), setInterval: setInterval.bind(window), clearTimeout: clearTimeout.bind(window) },
    process,
    buffer: { Buffer },
    assert: (v, m) => { if (!v) throw new Error(m ?? "Assertion failed"); },
    "source-map-support/register": {},
    module: { createRequire: () => () => ({}) },
  };

  const ready = new Map();
  function locate(from, want) {
    const at = want.startsWith("file:") || want.startsWith("/") ? full(want) : path.join(path.dirname(from), want);
    const ends = ["", ".js", ".mjs", ".cjs", ".ts", ".mts", ".json", "/index.js", "/index.ts", "/index.mjs"];
    return ends.map((e) => at + e).find((p) => disk.has(p)) ?? [".ts", ".mts"].map((e) => at.replace(/\.[cm]?js$/, e)).find((p) => disk.has(p));
  }
  function load(file, from) {
    const at = `${ROOT}/${file}`;
    if (ready.has(at)) return ready.get(at).exports;
    const mod = { exports: {}, id: at, filename: at, loaded: false, children: [], parent: from };
    ready.set(at, mod);
    if (/\.json$/.test(file)) return (mod.exports = JSON.parse(disk.get(at)));
    const body = mods[file];
    if (!body) throw new Error(/\.(node|md|txt)$/.test(file) ? `${file} can't be loaded as code` : `${file} has a mistake in it and couldn't be read`);
    const require = (want) => {
      const name = String(want).replace(/^node:/, "");
      if (/^(\.|\/|file:)/.test(name)) {
        const to = locate(at, name);
        if (!to) throw Object.assign(new Error(`Cannot find module '${name}', needed in ${file}`), { code: "MODULE_NOT_FOUND" });
        return load(to.slice(ROOT.length + 1), mod);
      }
      if (name.startsWith("discord-api-types")) return discord;
      if (name in packages) return packages[name];
      throw Object.assign(new Error(`Cannot find module '${name}'. This room has discord.js and the basics of Node; other packages work once the bot runs on a real machine.`), { code: "MODULE_NOT_FOUND" });
    };
    require.main = ready.get(`${ROOT}/${main}`);
    require.cache = {};
    require.resolve = (w) => locate(at, w) ?? w;
    const meta = { url: `file://${at}`, filename: at, dirname: path.dirname(at), load: async (get) => {
      await null;
      const got = get();
      // A file may wait at its own top level.
      await [...ready.values()].find((m) => m.exports === got)?.running?.catch?.(() => {});
      return got;
    } };
    mod.running = body.call(mod.exports, mod.exports, require, mod, at, path.dirname(at), meta);
    mod.running?.catch?.((e) => console.error(e));
    mod.loaded = true;
    return mod.exports;
  }

  // ---------- what happens in the room ----------

  const byId = (id) => {
    for (const c of [...guild.channels.cache.values(), ...dms.values()]) if (c.messages.cache.has(id)) return c.messages.cache.get(id);
    return null;
  };
  const flat = (list) => (list ?? []).flatMap((c) => [c, ...flat(c.components), ...(c.accessory ? [c.accessory] : [])]);
  let joined = 0;
  const NAMES = ["Leo", "Nora", "Kai", "Zoe", "Finn", "Ada"];
  let newest = null;
  const acts = {
    say({ text, as }) {
      const who = as === "Mia" ? mia : krix;
      const said = String(text).replace(new RegExp(`@(${[bot, krix, mia].map((u) => u.displayName).join("|")})\\b`, "gi"), (all, n) => `${[bot, krix, mia].find((u) => u.displayName.toLowerCase() === n.toLowerCase())}`);
      const m = new Message(who, general, { content: said, embeds: [], components: [], files: [], flags: 0 }).show();
      if (!client || !alive) return;
      // Without this intent a bot gets the message, and an empty content.
      if (!(intents & INTENT.MessageContent) && !m.mentions.has(bot)) {
        m.content = "";
        if (!missing.has("MessageContent") && intents & INTENT.GuildMessages) console.warn("The bot didn't ask for the intent GatewayIntentBits.MessageContent, so message.content is empty.");
        if (intents & INTENT.GuildMessages) missing.add("MessageContent");
      }
      hear("GuildMessages", "messageCreate", m);
      collect("message", m);
    },
    command({ name, group, sub, values }) {
      const i = new Interaction("command", { type: 2, commandType: 1, commandName: name, commandId: commandsOf.cache.findKey((c) => c.name === name), command: commandsOf.cache.find((c) => c.name === name), options: optionsOf({ group, sub, values }) });
      client?.emit("interactionCreate", i);
    },
    complete({ name, group, sub, values, option, n }) {
      client?.emit("interactionCreate", new Interaction("complete", { type: 4, commandType: 1, commandName: name, options: optionsOf({ group, sub, values }, option), n }));
    },
    press({ message, id, values }) {
      const m = byId(message);
      const c = m && flat(m.components).find((x) => x.custom_id === id);
      if (!c) return;
      const of = (cache, f = (x) => x) => new Collection((values ?? []).map((v) => [v, f(cache.get(v))]));
      const i = new Interaction("press", { type: 3, message: m, customId: id, componentType: c.type, component: c, channel: m.channel, values: values ?? [], users: of(members, (x) => x?.user), members: of(members), roles: of(roles), channels: of(guild.channels.cache) });
      client?.emit("interactionCreate", i);
      collect("press", i);
    },
    submit({ id, values }) {
      const fields = new Collection(Object.entries(values).map(([k, v]) => [k, { customId: k, value: v }]));
      const need = (k) => {
        if (!fields.has(k)) throw told("ModalSubmitInteractionFieldNotFound", `Required field with custom id "${k}" not found.`);
        return fields.get(k).value;
      };
      const i = new Interaction("modal", { type: 5, customId: id, message: asked?.message ?? null, isFromMessage: () => Boolean(asked?.message), fields: { fields, getTextInputValue: need, getField: (k) => fields.get(k), getStringSelectValues: (k) => [need(k)] } });
      client?.emit("interactionCreate", i);
      collect("modal", i);
    },
    join() {
      const u = new User(NAMES[joined++ % NAMES.length]);
      newest = new Member(u);
      Object.assign(newest, { joinedAt: new Date(), joinedTimestamp: Date.now() });
      members.set(u.id, newest);
      note(`${u.displayName} joined the server`);
      hear("GuildMembers", "guildMemberAdd", newest);
    },
    leave() {
      const m = newest && members.has(newest.id) ? newest : members.get(mia.id);
      if (!m) return;
      members.delete(m.id);
      note(`${m.displayName} left the server`);
      hear("GuildMembers", "guildMemberRemove", m);
    },
    react({ message, emoji }) {
      const m = byId(message);
      if (!m) return;
      const off = m.reactions.cache.get(emoji)?.users.cache.has(krix.id);
      const r = m.reaction(emoji, krix, off);
      hear("GuildMessageReactions", off ? "messageReactionRemove" : "messageReactionAdd", r, krix);
      if (!off) collect("reaction", r, krix);
    },
  };
  addEventListener("message", (e) => {
    if (e.source === parent && e.data?.krixRoom === run) acts[e.data.do]?.(e.data);
  });

  window.__start = () => {
    try {
      load(main);
    } catch (e) {
      console.error(e);
    }
    send("started");
  };
})();
