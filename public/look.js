/*
 * The eyes of Kroak Code. It stands first in a second, hidden run of a project (lib/code/look.ts) and does there what it is
 * asked: takes pictures of the page, films it, measures it and presses its buttons. A browser won't hand out a picture of
 * a frame, so the page is copied into an SVG as it stands at that moment, and that is drawn.
 */
(() => {
  const { run, live } = document.currentScript.dataset;
  document.currentScript.remove();
  const later = window.setTimeout.bind(window);
  const wait = (ms) => new Promise((r) => later(r, ms));
  const root = document.documentElement;

  const context = HTMLCanvasElement.prototype.getContext;
  const frame = window.requestAnimationFrame.bind(window);
  // In a preview somebody has open, the page is left as it is.
  if (!live) unseen();
  function unseen() {
    // A frame nobody sees is drawn seldom or never. Here the page goes on as if somebody looked.
    let count = 0;
    const asked = new Map();
    window.requestAnimationFrame = (f) => {
      if (!asked.size)
        later(() => {
          const all = [...asked.values()];
          asked.clear();
          for (const g of all)
            try {
              g(performance.now());
            } catch (e) {
              reportError(e);
            }
        }, 16);
      asked.set(++count, f);
      return count;
    };
    window.cancelAnimationFrame = (n) => void asked.delete(n);
    // What appears once it scrolls into view: measured by the size this page has, not by the window around it.
    window.IntersectionObserver = class {
      constructor(tell, { root = null, rootMargin = "0px", threshold = 0 } = {}) {
        this.root = root;
        this.rootMargin = rootMargin;
        this.thresholds = [threshold].flat().sort((a, b) => a - b);
        this.on = new Map();
        this.tell = tell;
      }
      observe(el) {
        if (!this.on.has(el)) this.on.set(el, -1);
        this.look ??= setInterval(() => this.see(), 60);
      }
      unobserve(el) {
        this.on.delete(el);
      }
      disconnect() {
        this.on.clear();
        clearInterval(this.look);
        this.look = undefined;
      }
      takeRecords() {
        return [];
      }
      see() {
        const box = this.root instanceof Element ? this.root.getBoundingClientRect() : { top: 0, left: 0, right: innerWidth, bottom: innerHeight };
        const m = this.rootMargin.trim().split(/\s+/).map((v) => (v.endsWith("%") ? (parseFloat(v) / 100) * (box.bottom - box.top) : parseFloat(v) || 0));
        const [t, r = t, b = t, l = r] = m;
        const out = [];
        for (const [el, was] of this.on) {
          const at = el.getBoundingClientRect();
          const w = Math.min(at.right, box.right + r) - Math.max(at.left, box.left - l);
          const h = Math.min(at.bottom, box.bottom + b) - Math.max(at.top, box.top - t);
          const hit = w >= 0 && h >= 0 && el.isConnected && getComputedStyle(el).display !== "none";
          const part = hit ? (at.width * at.height ? (Math.max(0, w) * Math.max(0, h)) / (at.width * at.height) : 1) : 0;
          const step = hit ? 1 + this.thresholds.filter((x) => x > 0 && part >= x - 0.001).length : 0;
          if (step === was) continue;
          this.on.set(el, step);
          out.push({ target: el, isIntersecting: hit && (this.thresholds[0] === 0 || part >= this.thresholds[0] - 0.001), intersectionRatio: Math.min(1, part), boundingClientRect: at, intersectionRect: at, rootBounds: null, time: performance.now() });
        }
        if (out.length) this.tell.call(this, out, this);
      }
    };
    // WebGL forgets its picture once it is shown.
    HTMLCanvasElement.prototype.getContext = function (kind, opts) {
      return context.call(this, kind, /webgl/.test(kind) ? { ...opts, preserveDrawingBuffer: true } : opts);
    };
  }

  // ---------- a picture ----------

  const media = (css) =>
    css.replace(/\((prefers-color-scheme|prefers-reduced-motion)\s*:\s*[\w-]+\)/g, (m) => (matchMedia(m).matches ? "(min-width:0px)" : "(max-width:0px)")).replace(/:root\b/g, ":is(html,.kl-r)");
  function styles() {
    const out = [];
    const take = (sheet) => {
      try {
        const own = sheet.ownerNode;
        // Its own words where there are any: a browser loses some of them when it says the rules back.
        const text = own?.tagName?.toLowerCase() === "style" && own.textContent.trim() ? own.textContent : [...sheet.cssRules].map((r) => r.cssText).join("\n");
        out.push(sheet.media?.mediaText ? `@media ${sheet.media.mediaText}{${text}}` : text);
      } catch {
        /* not to be read */
      }
    };
    for (const s of document.styleSheets) if (!s.disabled) take(s);
    for (const s of document.adoptedStyleSheets ?? []) take(s);
    return media(out.join("\n"));
  }
  const put = (el, name, value) => el.style?.setProperty(name, value, "important");
  const asPicture = (what, w, h) => {
    const c = document.createElement("canvas");
    c.width = Math.max(1, w);
    c.height = Math.max(1, h);
    context.call(c, "2d").drawImage(what, 0, 0, c.width, c.height);
    return c.toDataURL();
  };

  function copy() {
    const page = root.cloneNode(true);
    const from = [root, ...root.querySelectorAll("*")];
    const to = [page, ...page.querySelectorAll("*")];
    const twin = new Map(from.map((el, i) => [el, to[i]]));
    let extra = "*,*::before,*::after{animation:none!important;transition:none!important;caret-color:transparent!important}";
    // Moving things stand where they are now.
    let n = 0;
    for (const a of document.getAnimations()) {
      const { target, pseudoElement: pseudo } = a.effect ?? {};
      const at = target && twin.get(target);
      if (!at) continue;
      const now = getComputedStyle(target, pseudo || undefined);
      const names = new Set(a.effect.getKeyframes().flatMap(Object.keys));
      for (const k of ["offset", "computedOffset", "easing", "composite"]) names.delete(k);
      const css = [...names].map((k) => [k.startsWith("--") ? k : k === "cssFloat" ? "float" : k.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)]).map(([k]) => [k, now.getPropertyValue(k)]);
      if (pseudo) {
        at.setAttribute("data-kl", (at.dataset.kl ??= String(++n)));
        extra += `[data-kl="${at.dataset.kl}"]${pseudo}{${css.map(([k, v]) => `${k}:${v}!important`).join(";")}}`;
      } else for (const [k, v] of css) put(at, k, v);
    }
    const down = window.scrollY;
    for (let i = 0; i < from.length; i++) {
      const [a, b] = [from[i], to[i]];
      const tag = a.tagName.toLowerCase();
      try {
        if (tag === "canvas" || tag === "video") {
          const src = tag === "canvas" ? (a.width && a.height ? a.toDataURL() : "") : a.videoWidth ? asPicture(a, a.videoWidth, a.videoHeight) : "";
          if (tag === "canvas") {
            // Without scripts it is a box like any other, which takes its size from around it.
            const s = getComputedStyle(a);
            if (s.display === "inline") put(b, "display", "inline-block");
            for (const [k, v] of [["box-sizing", "border-box"], ["width", `${a.offsetWidth}px`], ["height", `${a.offsetHeight}px`], ["flex", "none"]]) put(b, k, v);
          }
          if (src) {
            put(b, "background-image", `url("${src}")`);
            put(b, "background-size", "100% 100%");
          }
        } else if (tag === "img") {
          b.removeAttribute("loading");
          if (/^blob:/.test(a.currentSrc) && a.naturalWidth) {
            b.removeAttribute("srcset");
            b.setAttribute("src", asPicture(a, a.naturalWidth, a.naturalHeight));
          }
        } else if (tag === "textarea") b.textContent = a.value;
        else if (tag === "option") b.toggleAttribute("selected", a.selected);
        else if (tag === "input") {
          if (a.type !== "file") b.setAttribute("value", a.value);
          b.toggleAttribute("checked", a.checked);
        } else if (tag === "dialog" && a.matches(":modal")) for (const [k, v] of [["position", "fixed"], ["inset", "0"], ["margin", "auto"], ["z-index", "2147483647"]]) put(b, k, v);
      } catch {
        /* left out of the picture */
      }
      if (a !== root && a !== document.body && (a.scrollTop || a.scrollLeft)) for (const k of b.children) put(k, "translate", `${-a.scrollLeft}px ${-a.scrollTop}px`);
      if (down && getComputedStyle(a).position === "sticky") {
        const here = a.getBoundingClientRect();
        const was = a.getAttribute("style");
        put(a, "position", "static");
        const there = a.getBoundingClientRect();
        if (was === null) a.removeAttribute("style");
        else a.setAttribute("style", was);
        for (const [k, v] of [["position", "relative"], ["inset", "auto"], ["top", `${here.top - there.top}px`], ["left", `${here.left - there.left}px`]]) put(b, k, v);
      }
    }
    for (const el of page.querySelectorAll("script,noscript,style,link,meta,base,iframe,object,embed,title")) el.remove();
    const body = page.querySelector("body");
    // The colour behind everything belongs to the window, not to the page's own box.
    const none = (s) => s.backgroundImage === "none" && /^(transparent|rgba\(0, 0, 0, 0\))$/.test(s.backgroundColor);
    const by = none(getComputedStyle(root)) && document.body ? document.body : root;
    const ground = getComputedStyle(by).background;
    put(by === root ? page : body, "background", "none");
    for (const el of [page, body]) if (el) put(el, "overflow", "visible");
    return { page, css: styles() + extra, ground };
  }

  let drawer;
  /** What the window shows now, as a JPEG. */
  async function shot({ scale = 1, quality = 0.8 } = {}) {
    const [w, h] = [innerWidth, innerHeight];
    // Right after the page has drawn, while a WebGL picture is still there.
    if (live) await Promise.race([new Promise(frame), wait(200)]);
    const { page, css, ground } = copy();
    const tall = Math.max(root.scrollHeight, h);
    const X = "http://www.w3.org/1999/xhtml";
    const wrap = document.createElementNS(X, "div");
    wrap.style.cssText = `isolation:isolate;position:absolute;left:${-scrollX}px;top:${-scrollY}px;width:${w}px;height:${h}px`;
    const back = document.createElementNS(X, "div");
    // Under everything, also what the page itself puts under its words.
    back.style.cssText = `z-index:-1;position:absolute;left:0;top:0;width:${Math.max(root.scrollWidth, w)}px;height:${tall}px`;
    back.style.background = ground;
    const style = document.createElementNS(X, "style");
    style.textContent = css;
    wrap.append(style, back, page);
    const own = getComputedStyle(root);
    const inside = new XMLSerializer().serializeToString(wrap).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, "");
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" style="font-size:${own.fontSize};color-scheme:${own.colorScheme}"><foreignObject x="0" y="0" width="${w}" height="${h}">${inside}</foreignObject></svg>`;
    const img = new Image();
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
    await img.decode();
    // Pictures inside it may need a moment more.
    if (page.querySelector("img") || css.includes("url(")) await wait(40);
    drawer ??= document.createElement("canvas");
    drawer.width = Math.round(w * scale);
    drawer.height = Math.round(h * scale);
    const g = context.call(drawer, "2d");
    g.fillStyle = /dark/.test(own.colorScheme) ? "#121212" : "#fff";
    g.fillRect(0, 0, drawer.width, drawer.height);
    g.drawImage(img, 0, 0, drawer.width, drawer.height);
    return drawer.toDataURL("image/jpeg", quality);
  }

  // ---------- measuring ----------

  const name = (el) => {
    const words = (el.innerText || el.getAttribute("aria-label") || el.getAttribute("placeholder") || "").trim().replace(/\s+/g, " ").slice(0, 40);
    const kind = typeof el.className === "string" && el.className.trim().split(/\s+/)[0];
    return `${el.tagName.toLowerCase()}${el.id ? `#${el.id}` : kind ? `.${kind}` : ""}${words ? ` “${words}”` : ""}`;
  };
  const seen = (el) => {
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0 && el.checkVisibility({ opacityProperty: true, visibilityProperty: true, contentVisibilityAuto: true });
  };
  const pen = context.call(Object.assign(document.createElement("canvas"), { width: 1, height: 1 }), "2d", { willReadFrequently: true });
  const known = new Map();
  /** Any colour CSS can write, as four numbers. */
  const colour = (c) => {
    if (!known.has(c)) {
      pen.clearRect(0, 0, 1, 1);
      pen.fillStyle = "#000";
      pen.fillStyle = c;
      pen.fillRect(0, 0, 1, 1);
      const [r, g, b, a] = pen.getImageData(0, 0, 1, 1).data;
      known.set(c, [r, g, b, a / 255]);
    }
    return known.get(c);
  };
  const over = (a, b) => [0, 1, 2].map((i) => a[i] * a[3] + b[i] * (1 - a[3])).concat(1);
  const light = (c) => {
    const [r, g, b] = c.slice(0, 3).map((v) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  /** What stands behind an element, or null where only an eye can tell: a picture, a gradient, something laid under it. */
  const behind = (el) => {
    const layers = [];
    for (let e = el; e; e = e.parentElement) {
      const s = getComputedStyle(e);
      if (s.backgroundImage !== "none" || s.mixBlendMode !== "normal" || s.backgroundClip === "text" || s.filter !== "none" || +s.opacity < 1) return null;
      const c = colour(s.backgroundColor);
      if (c[3] > 0) layers.push(c);
      if (c[3] === 1) break;
      if (s.position === "absolute" || s.position === "fixed" || (e !== el && e.querySelector(":scope > canvas, :scope > video, :scope > img"))) return null;
    }
    return layers.reduceRight((under, c) => over(c, under), /dark/.test(getComputedStyle(root).colorScheme) ? [18, 18, 18, 1] : [255, 255, 255, 1]);
  };

  /** `of`: which line of the test it belongs to. `say` has gaps that `with` fills. */
  function measure(phone) {
    const out = [];
    const add = (of, say, ...fill) => out.push({ of, say, with: fill.map(String) });
    const all = [...document.body.querySelectorAll("*")].slice(0, 4000);
    const extra = root.scrollWidth - innerWidth;
    if (extra > 1) {
      const wide = all.filter((el) => el.getBoundingClientRect().right + scrollX > innerWidth + 1 && seen(el) && getComputedStyle(el).position !== "fixed");
      // The innermost of them: the others are only stretched.
      const first = wide.find((el) => !wide.some((x) => x !== el && el.contains(x))) ?? wide[0];
      add("fit", "The page is {0} pixels wider than the screen of {1}. It is pushed out by {2}", extra, innerWidth, first ? name(first) : "?");
    }
    if (phone) {
      const small = all.filter((el) => el.matches("button,[role=button],input:not([type=hidden]),select") && seen(el)).filter((el) => {
        const r = (el.closest("label") ?? el).getBoundingClientRect();
        return Math.min(r.width, r.height) < 24;
      });
      if (small.length) add("fit", "Too small for a finger, {0} in all: {1}", small.length, name(small[0]));
      return out;
    }
    const pale = [];
    const done = new Set();
    for (const el of all) {
      if (![...el.childNodes].some((t) => t.nodeType === 3 && t.data.trim()) || el.closest("[aria-hidden=true],:disabled,svg,script,style") || !seen(el)) continue;
      const s = getComputedStyle(el);
      const ground = behind(el);
      if (!ground || s.webkitTextFillColor !== s.color || s.textShadow !== "none") continue;
      const [a, b] = [light(over(colour(s.color), ground)), light(ground)].sort((x, y) => y - x);
      const ratio = (a + 0.05) / (b + 0.05);
      const size = parseFloat(s.fontSize);
      const need = size >= 24 || (size >= 18.6 && +s.fontWeight >= 700) ? 3 : 4.5;
      const kind = `${s.color}/${ground}`;
      if (ratio < need - 0.05 && !done.has(kind)) {
        done.add(kind);
        pale.push([ratio, need, el]);
      }
    }
    for (const [ratio, need, el] of pale.sort((a, b) => a[0] - b[0]).slice(0, 3)) add("colour", "Hard to read: {0} has a contrast of {1}, it needs {2}", name(el), ratio.toFixed(1), need);
    const lost = all.filter((el) => el.tagName === "IMG" && el.getAttribute("src") && el.complete && !el.naturalWidth);
    if (lost.length) add("colour", "A picture is missing: {0}", (lost[0].getAttribute("alt") || lost[0].getAttribute("src")).slice(0, 80));
    const mute = all.filter((el) => el.matches("button,a[href],input:not([type=hidden],[type=submit],[type=button]),select,textarea") && seen(el) && !el.closest("[aria-hidden=true]") && !(el.innerText?.trim() || el.getAttribute("aria-label") || el.getAttribute("aria-labelledby") || el.title || el.getAttribute("placeholder") || el.labels?.length || el.querySelector("img[alt]:not([alt='']),svg title,[aria-label]")));
    if (mute.length) add("press", "Without a name for screen readers, {0} in all: {1}", mute.length, name(mute[0]));
    for (const a of all) {
      const to = a.tagName === "A" && a.getAttribute("href");
      if (!to || !/^#[^/]/.test(to)) continue;
      let id = to.slice(1);
      try {
        id = decodeURIComponent(id);
      } catch {
        /* as it stands */
      }
      if (id !== "top" && !document.getElementById(id) && !document.getElementsByName(id).length) {
        add("press", "A link leads nowhere: {0}", to.slice(0, 60));
        break;
      }
    }
    return out;
  }

  const empty = () => !document.body || (!document.body.innerText.trim() && ![...document.body.querySelectorAll("canvas,svg,img,video,input,button")].some(seen));

  /** Until it has something on it and has stopped building itself. */
  async function ready(most) {
    const end = performance.now() + most;
    let still = performance.now();
    const watch = new MutationObserver(() => (still = performance.now()));
    watch.observe(root, { childList: true, subtree: true });
    while (performance.now() < end && (document.readyState !== "complete" || empty() || performance.now() - still < 250)) await wait(50);
    watch.disconnect();
    return !empty();
  }

  const acts = {
    ready: ({ most = 7000 }) => ready(most),
    /** Lets what comes in once finish: words that fade in, a counter that runs up. */
    async calm({ most = 1600 }) {
      const end = performance.now() + most;
      const busy = () => document.getAnimations().some((a) => a.playState === "running" && Number.isFinite(a.effect?.getComputedTiming().endTime));
      await wait(350);
      while (performance.now() < end && busy()) await wait(80);
    },
    shot,
    async film({ ms = 3000, scale = 0.5, most = 16 }) {
      const frames = [];
      const at = [];
      const from = performance.now();
      while (performance.now() - from < ms && frames.length < most) {
        const t = performance.now();
        const f = await shot({ scale, quality: 0.72 });
        if (f !== frames.at(-1)) {
          frames.push(f);
          at.push(Math.round(t - from));
        }
        await wait(Math.max(20, (live ? 90 : 190) - (performance.now() - t)));
      }
      return { frames, at, ms: Math.round(performance.now() - from) };
    },
    async scroll({ to }) {
      scrollTo({ top: to, behavior: "instant" });
      await wait(420);
      return { y: scrollY, tall: root.scrollHeight };
    },
    measure: ({ phone }) => measure(phone),
    async press({ most = 12 }) {
      const list = [...document.querySelectorAll("button,[role=button],summary,[role=tab],[role=switch]")].filter((el) => seen(el) && !el.disabled && !el.closest("a[href]") && !(el.type === "submit" && el.form)).slice(0, most);
      let n = 0;
      for (const el of list) {
        if (!el.isConnected || !seen(el)) continue;
        for (const kind of ["pointerdown", "pointerup"]) el.dispatchEvent(new PointerEvent(kind, { bubbles: true, cancelable: true, pointerId: 1, isPrimary: true, button: 0 }));
        el.click();
        n++;
        await wait(90);
      }
      return n;
    },
  };
  addEventListener("message", async (e) => {
    const d = e.data;
    if (e.source !== parent || !d || d.krixLook !== run || !acts[d.act]) return;
    // The page's own listeners have no business with it.
    e.stopImmediatePropagation();
    let v, bad;
    try {
      v = await acts[d.act](d);
    } catch (x) {
      bad = String(x?.message ?? x).slice(0, 300);
    }
    parent.postMessage({ krixLook: run, id: d.id, v, bad }, "*");
  });
  const quiet = document.createElement("style");
  quiet.textContent = "html{scrollbar-width:none}";
  if (!live) (document.head ?? root).append(quiet);
})();
