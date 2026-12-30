import { createElement, type ReactNode } from "react";

/*
 * Formulas: TeX, as it is written between $ signs, into the MathML every browser draws by itself. It covers what turns up
 * in notes and answers (fractions, roots, powers, Greek, sums, matrices, cases); a command it doesn't know stays as its name.
 */

const pairs = (s: string) => Object.fromEntries(s.split(" ").map((p) => [p.slice(0, p.indexOf("=")), p.slice(p.indexOf("=") + 1)]));
/** Letters. */
const LETTER = pairs(
  "alpha=α beta=β gamma=γ delta=δ epsilon=ϵ varepsilon=ε zeta=ζ eta=η theta=θ vartheta=ϑ iota=ι kappa=κ lambda=λ mu=μ nu=ν xi=ξ pi=π varpi=ϖ rho=ρ varrho=ϱ sigma=σ varsigma=ς tau=τ upsilon=υ phi=ϕ varphi=φ chi=χ psi=ψ omega=ω Gamma=Γ Delta=Δ Theta=Θ Lambda=Λ Xi=Ξ Pi=Π Sigma=Σ Upsilon=Υ Phi=Φ Psi=Ψ Omega=Ω infty=∞ partial=∂ nabla=∇ hbar=ℏ ell=ℓ Re=ℜ Im=ℑ aleph=ℵ emptyset=∅ varnothing=∅ angle=∠ degree=° triangle=△ square=□ top=⊤ bot=⊥ imath=ı jmath=ȷ",
);
/** Signs between things. */
const SIGN = pairs(
  "times=× cdot=⋅ div=÷ pm=± mp=∓ ast=∗ star=⋆ circ=∘ bullet=∙ oplus=⊕ ominus=⊖ otimes=⊗ odot=⊙ le=≤ leq=≤ ge=≥ geq=≥ ne=≠ neq=≠ approx=≈ equiv=≡ sim=∼ simeq=≃ cong=≅ propto=∝ ll=≪ gg=≫ in=∈ notin=∉ ni=∋ subset=⊂ supset=⊃ subseteq=⊆ supseteq=⊇ cup=∪ cap=∩ setminus=∖ wedge=∧ land=∧ vee=∨ lor=∨ neg=¬ lnot=¬ forall=∀ exists=∃ nexists=∄ to=→ rightarrow=→ leftarrow=← gets=← leftrightarrow=↔ Rightarrow=⇒ implies=⟹ Leftarrow=⇐ Leftrightarrow=⇔ iff=⟺ mapsto=↦ longrightarrow=⟶ uparrow=↑ downarrow=↓ ldots=… dots=… cdots=⋯ vdots=⋮ ddots=⋱ mid=∣ parallel=∥ perp=⊥ prime=′ therefore=∴ because=∵ colon=: langle=⟨ rangle=⟩ lfloor=⌊ rfloor=⌋ lceil=⌈ rceil=⌉ lvert=| rvert=| vert=| lVert=‖ rVert=‖ Vert=‖ |=‖ {={ }=} lbrace={ rbrace=} %=% $=$ &=& #=# _=_ vdash=⊢ models=⊨ prec=≺ succ=≻",
);
/** Large ones, with their limits above and below. */
const BIG = pairs("sum=∑ prod=∏ coprod=∐ bigcup=⋃ bigcap=⋂ bigoplus=⨁ bigotimes=⨂ bigvee=⋁ bigwedge=⋀");
const INT = pairs("int=∫ iint=∬ iiint=∭ oint=∮");
const NAMED = new Set("sin cos tan cot sec csc arcsin arccos arctan sinh cosh tanh log ln lg exp deg dim ker arg hom gcd Pr".split(" "));
const LIMIT = new Set("lim max min sup inf limsup liminf det argmax argmin".split(" "));
const ACCENT = pairs("hat=^ widehat=^ bar=¯ overline=¯ vec=→ overrightarrow=→ dot=˙ ddot=¨ tilde=~ widetilde=~ check=ˇ overbrace=⏞");
const UNDER = pairs("underline=_ underbrace=⏟");
const SPACE = pairs(",=0.17em :=0.22em ;=0.28em !=-0.17em  =0.25em quad=1em qquad=2em enspace=0.5em thinspace=0.17em");
/** Letters in another hand, as Unicode has them. */
const HAND: Record<string, [upper: number, lower: number, digit: number, odd?: Record<string, string>]> = {
  mathbb: [0x1d538, 0x1d552, 0x1d7d8, { C: "ℂ", H: "ℍ", N: "ℕ", P: "ℙ", Q: "ℚ", R: "ℝ", Z: "ℤ" }],
  mathbf: [0x1d400, 0x1d41a, 0x1d7ce],
  boldsymbol: [0x1d468, 0x1d482, 0x1d7ce],
  mathcal: [0x1d49c, 0x1d4b6, 0, { B: "ℬ", E: "ℰ", F: "ℱ", H: "ℋ", I: "ℐ", L: "ℒ", M: "ℳ", R: "ℛ", e: "ℯ", g: "ℊ", o: "ℴ" }],
  mathfrak: [0x1d504, 0x1d51e, 0, { C: "ℭ", H: "ℌ", I: "ℑ", R: "ℜ", Z: "ℨ" }],
};
const FENCES: Record<string, [string, string]> = { matrix: ["", ""], smallmatrix: ["", ""], pmatrix: ["(", ")"], bmatrix: ["[", "]"], Bmatrix: ["{", "}"], vmatrix: ["|", "|"], Vmatrix: ["‖", "‖"], cases: ["{", ""], array: ["", ""] };

const inHand = (s: string, hand: string) =>
  [...s]
    .map((c) => {
      const [up, low, num, odd] = HAND[hand];
      if (odd?.[c]) return odd[c];
      const n = c.charCodeAt(0);
      return n >= 65 && n <= 90 ? String.fromCodePoint(up + n - 65) : n >= 97 && n <= 122 ? String.fromCodePoint(low + n - 97) : num && n >= 48 && n <= 57 ? String.fromCodePoint(num + n - 48) : c;
    })
    .join("");

let made = 0;
const el = (name: string, props: object | null, ...of: ReactNode[]) => createElement(name, { key: `m${made++}`, ...props }, ...of);
const row = (of: ReactNode[]) => (of.length === 1 ? of[0] : el("mrow", null, ...of));
const fence = (c: string) => el("mo", { fence: "true", stretchy: "true" }, c);

export function tex(src: string, big = false): ReactNode {
  made = 0;
  // Comments go, and nothing is read further than this.
  const parts = src.slice(0, 4000).replace(/(?<!\\)%.*$/gm, "").match(/\\[a-zA-Z]+\*?|\\[\s\S]|[0-9]+(?:[.,][0-9]+)*|\s+|[\s\S]/g) ?? [];
  let i = 0;
  let deep = 0;
  const skip = () => {
    while (parts[i] !== undefined && !parts[i].trim()) i++;
  };
  /** The letters of {…} as they stand, for \text and the names of environments. */
  const raw = () => {
    skip();
    if (parts[i] !== "{") return parts[i++] ?? "";
    let open = 1;
    let s = "";
    i++;
    while (i < parts.length) {
      if (parts[i] === "{") open++;
      else if (parts[i] === "}" && !--open) break;
      s += parts[i++];
    }
    i++;
    return s;
  };
  const group = (): ReactNode => {
    skip();
    if (parts[i] === "{") {
      i++;
      const of = many((t) => t === "}");
      i++;
      return row(of);
    }
    return atom()?.node ?? el("mrow", null);
  };
  /** A bracket after \left, \right or \big. */
  const side = () => {
    skip();
    const t = parts[i++] ?? "";
    return t === "." ? "" : t.startsWith("\\") ? (SIGN[t.slice(1)] ?? t.slice(1)) : t;
  };
  type Atom = { node: ReactNode; limits?: boolean };

  function atom(): Atom | null {
    skip();
    const t = parts[i];
    if (t === undefined) return null;
    if (t === "{") return { node: group() };
    i++;
    if (/^\d/.test(t)) return { node: el("mn", null, t) };
    if (/^\p{L}$/u.test(t)) return { node: el("mi", null, t) };
    if (!t.startsWith("\\")) return { node: el("mo", "()[]|".includes(t) ? { stretchy: "false" } : null, t === "-" ? "−" : t === "*" ? "∗" : t === "'" ? "′" : t === "~" ? "\u00a0" : t) };
    const name = t.slice(1).replace(/\*$/, "");
    const has = (o: object) => Object.hasOwn(o, name);
    if (has(LETTER)) return { node: el("mi", /^[A-Z]/.test(name) ? { mathvariant: "normal" } : null, LETTER[name]) };
    if (has(SIGN)) return { node: el("mo", "|⟨⟩⌊⌋⌈⌉‖{}".includes(SIGN[name]) ? { stretchy: "false" } : null, SIGN[name]) };
    if (has(BIG)) return { node: el("mo", { largeop: "true", movablelimits: "false" }, BIG[name]), limits: big };
    if (has(INT)) return { node: el("mo", { largeop: "true" }, INT[name]) };
    if (NAMED.has(name)) return { node: el("mi", { mathvariant: "normal" }, name) };
    if (LIMIT.has(name)) return { node: el("mi", { mathvariant: "normal" }, name.replace(/^(lim|arg)(sup|inf|max|min)$/, "$1 $2")), limits: big };
    if (has(SPACE)) return { node: el("mspace", { width: SPACE[name] }) };
    if (has(ACCENT)) return { node: el("mover", { accent: "true" }, group(), el("mo", { stretchy: /^(wide|over)/.test(name) ? "true" : "false" }, ACCENT[name])), limits: name === "overbrace" };
    if (has(UNDER)) return { node: el("munder", null, group(), el("mo", { stretchy: "true" }, UNDER[name])), limits: name === "underbrace" };
    if (has(HAND)) return { node: el("mi", { mathvariant: "normal" }, inHand(raw().replace(/\\[a-zA-Z]+/g, (c) => LETTER[c.slice(1)] ?? c), name)) };
    switch (name) {
      case "frac":
      case "cfrac":
        return { node: el("mfrac", null, group(), group()) };
      case "dfrac":
      case "tfrac":
        return { node: el("mstyle", { displaystyle: name === "dfrac" ? "true" : "false" }, el("mfrac", null, group(), group())) };
      case "binom":
        return { node: el("mrow", null, fence("("), el("mfrac", { linethickness: "0" }, group(), group()), fence(")")) };
      case "sqrt": {
        skip();
        if (parts[i] !== "[") return { node: el("msqrt", null, group()) };
        i++;
        const n = row(many((x) => x === "]"));
        i++;
        return { node: el("mroot", null, group(), n) };
      }
      case "text":
      case "textbf":
      case "textit":
      case "textrm":
      case "mbox":
        return { node: el("mtext", null, raw().replace(/^ | $/g, "\u00a0")) };
      case "mathrm":
      case "operatorname":
      case "mathsf":
      case "mathtt":
        return { node: el("mi", { mathvariant: "normal" }, raw().replace(/\\[,;! ]/g, " ")), limits: big && t.endsWith("*") };
      case "overset":
      case "stackrel": {
        const over = group();
        return { node: el("mover", null, group(), over) };
      }
      case "underset": {
        const under = group();
        return { node: el("munder", null, group(), under) };
      }
      case "left": {
        const open = side();
        const of = many((x) => x === "\\right");
        i++;
        const close = side();
        return { node: el("mrow", null, open && fence(open), ...of, close && fence(close)) };
      }
      case "not":
        return { node: el("mo", null, `${side()}\u0338`) };
      case "pmod":
        return { node: el("mrow", null, el("mspace", { width: "0.5em" }), el("mo", null, "("), el("mi", { mathvariant: "normal" }, "mod"), el("mspace", { width: "0.3em" }), group(), el("mo", null, ")")) };
      case "bmod":
      case "mod":
        return { node: el("mo", { lspace: "0.25em", rspace: "0.25em" }, "mod") };
      case "begin":
        return { node: table(raw()) };
      case "displaystyle":
      case "textstyle":
      case "limits":
      case "nolimits":
      case "nonumber":
      case "tag":
      case "label":
        if (name === "tag" || name === "label") raw();
        return { node: null };
    }
    if (/^([bB]ig+)[lrm]?$/.test(name)) return { node: el("mo", { stretchy: "false", minsize: { big: "1.2em", Big: "1.6em", bigg: "2.1em", Bigg: "2.6em" }[/^[bB]ig+/.exec(name)![0]] }, side()) };
    return { node: el("mtext", null, t) };
  }

  /** One thing with what hangs at it: x_i^2 */
  function one(): ReactNode {
    const a = atom();
    if (!a) return null;
    let low: ReactNode = null;
    let high: ReactNode = null;
    for (;;) {
      skip();
      if (parts[i] === "\\limits" || parts[i] === "\\nolimits") a.limits = parts[i++] === "\\limits";
      else if (parts[i] === "_" && !low) low = (i++, group());
      else if (parts[i] === "^" && !high) high = (i++, group());
      else if (parts[i] === "'" && !high) {
        let n = 0;
        while (parts[i] === "'") (n++, i++);
        high = el("mo", null, "′".repeat(n));
      } else break;
    }
    const [sub, sup, both] = a.limits ? ["munder", "mover", "munderover"] : ["msub", "msup", "msubsup"];
    const base = a.node ?? el("mrow", null);
    return low && high ? el(both, null, base, low, high) : low ? el(sub, null, base, low) : high ? el(sup, null, base, high) : a.node;
  }

  function many(end: (t: string) => boolean): ReactNode[] {
    const out: ReactNode[] = [];
    if (++deep > 40) i = parts.length;
    for (;;) {
      skip();
      const t = parts[i];
      if (t === undefined || end(t)) break;
      if (t === "}" || t === "&" || t === "\\right" || t === "\\end") {
        // Without its other half it is only passed over.
        i++;
        if (t === "\\end") raw();
        continue;
      }
      if (t === "\\\\") {
        i++;
        out.push(el("mspace", { linebreak: "newline" }));
        continue;
      }
      const n = one();
      if (n !== null) out.push(n);
    }
    deep--;
    return out;
  }

  function table(full: string): ReactNode {
    const name = full.replace(/\*$/, "");
    if (name === "array") raw();
    const rows: ReactNode[][] = [[]];
    const stop = (t: string) => t === "&" || t === "\\\\" || t === "\\end";
    while (i < parts.length) {
      skip();
      if (parts[i] === "\\hline") {
        i++;
        continue;
      }
      rows[rows.length - 1].push(row(many(stop)));
      const t = parts[i++];
      if (t === "\\\\") rows.push([]);
      else if (t !== "&") {
        if (t) raw();
        break;
      }
    }
    if (rows.length > 1 && rows[rows.length - 1].length < 2 && !parts[i - 2]?.trim()) rows.pop();
    // Lines that stand under each other at their = sign: right, left, right, left.
    const lined = /^(align|aligned|split|eqnarray|alignat)/.test(name);
    const [open, close] = FENCES[name] ?? ["", ""];
    const made = el(
      "mtable",
      { displaystyle: lined || name === "gathered" ? "true" : undefined, className: lined ? "md-lined" : name === "cases" ? "md-cases" : undefined },
      ...rows.map((r) => el("mtr", null, ...r.map((c) => el("mtd", null, c)))),
    );
    return open || close ? el("mrow", null, open && fence(open), made, close && fence(close)) : made;
  }

  // \\ outside of a table: every line is one of its own.
  const lines: ReactNode[][] = [];
  do {
    lines.push(many((t) => t === "\\\\"));
  } while (parts[i++] === "\\\\");
  return createElement("math", { display: big ? "block" : undefined, "aria-label": src }, lines.length > 1 ? el("mtable", { displaystyle: "true" }, ...lines.map((l) => el("mtr", null, el("mtd", null, row(l))))) : el("mrow", null, ...lines[0]));
}
