// A field of small squares and triangles that waves run through, and that ripples under the pointer. After
// React Bits' <ShapeWaves /> (reactbits.dev, inspired by vercel.com/labs), drawn with WebGL 2 instead of WebGPU, so it
// needs no library and shows in every browser. The noise is worked out once per cell, not per pixel.

export type WavesLook = {
  /** Cut out of the field: the waves flow around it. */
  text: string;
  /** Where its middle is and how tall it is, as shares of the height. */
  textAt: number;
  textSize: number;
  speed: number;
  /** One picture, no motion. */
  still: boolean;
  /** Fewer pixels and fewer frames. */
  light: boolean;
};
export type Waves = { set: (next: Partial<WavesLook>) => void; dispose: () => void };

const CELL = 10;
const TIME_RATE = 0.1;
const STEP = 1 / 60;
const INTRO_S = 1.6;
const INTRO_END = 1.76;
const SPLASH_RADIUS = 40;
const SPLASH = 0.4;

const VERTEX = `#version 300 es
void main() {
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

/** One pixel per cell: r its tone, g when the first wave gets there, b how long that takes, a cut out by the text. */
const CELLS = `#version 300 es
precision highp float;
uniform vec2 uGrid;
uniform float uTime;
uniform sampler2D uText;
out vec4 color;
vec3 mod289(vec3 x) { return x - floor(x / 289.0) * 289.0; }
vec4 mod289(vec4 x) { return x - floor(x / 289.0) * 289.0; }
vec4 permute(vec4 x) { return mod289(((x * 34.0) + 10.0) * x); }
vec4 invSqrt(vec4 r) { return 1.79284291400159 - 0.85373472095314 * r; }
float cnoise(vec3 P) {
  vec3 Pi0 = mod289(floor(P)), Pi1 = mod289(floor(P) + 1.0);
  vec3 Pf0 = fract(P), Pf1 = Pf0 - 1.0;
  vec4 ix = vec4(Pi0.x, Pi1.x, Pi0.x, Pi1.x), iy = vec4(Pi0.yy, Pi1.yy);
  vec4 ixy = permute(permute(ix) + iy), ixy0 = permute(ixy + Pi0.z), ixy1 = permute(ixy + Pi1.z);
  vec4 gx0 = ixy0 / 7.0, gy0 = fract(floor(gx0) / 7.0) - 0.5;
  gx0 = fract(gx0);
  vec4 gz0 = 0.5 - abs(gx0) - abs(gy0), sz0 = step(gz0, vec4(0.0));
  gx0 -= sz0 * (step(0.0, gx0) - 0.5);
  gy0 -= sz0 * (step(0.0, gy0) - 0.5);
  vec4 gx1 = ixy1 / 7.0, gy1 = fract(floor(gx1) / 7.0) - 0.5;
  gx1 = fract(gx1);
  vec4 gz1 = 0.5 - abs(gx1) - abs(gy1), sz1 = step(gz1, vec4(0.0));
  gx1 -= sz1 * (step(0.0, gx1) - 0.5);
  gy1 -= sz1 * (step(0.0, gy1) - 0.5);
  vec3 g000 = vec3(gx0.x, gy0.x, gz0.x), g100 = vec3(gx0.y, gy0.y, gz0.y), g010 = vec3(gx0.z, gy0.z, gz0.z), g110 = vec3(gx0.w, gy0.w, gz0.w);
  vec3 g001 = vec3(gx1.x, gy1.x, gz1.x), g101 = vec3(gx1.y, gy1.y, gz1.y), g011 = vec3(gx1.z, gy1.z, gz1.z), g111 = vec3(gx1.w, gy1.w, gz1.w);
  vec4 n0 = invSqrt(vec4(dot(g000, g000), dot(g010, g010), dot(g100, g100), dot(g110, g110)));
  vec4 n1 = invSqrt(vec4(dot(g001, g001), dot(g011, g011), dot(g101, g101), dot(g111, g111)));
  vec4 lo = vec4(dot(g000 * n0.x, Pf0), dot(g100 * n0.z, vec3(Pf1.x, Pf0.yz)), dot(g010 * n0.y, vec3(Pf0.x, Pf1.y, Pf0.z)), dot(g110 * n0.w, vec3(Pf1.xy, Pf0.z)));
  vec4 hi = vec4(dot(g001 * n1.x, vec3(Pf0.xy, Pf1.z)), dot(g101 * n1.z, vec3(Pf1.x, Pf0.y, Pf1.z)), dot(g011 * n1.y, vec3(Pf0.x, Pf1.yz)), dot(g111 * n1.w, Pf1));
  vec3 f = Pf0 * Pf0 * Pf0 * (Pf0 * (Pf0 * 6.0 - 15.0) + 10.0);
  vec4 nz = mix(lo, hi, f.z);
  vec2 ny = mix(nz.xy, nz.zw, f.y);
  return 2.2 * mix(ny.x, ny.y, f.x);
}
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
const vec2 SEED = vec2(12.9898, 78.233);
void main() {
  vec2 cell = floor(gl_FragCoord.xy);
  vec2 at = (cell + 0.5) / 32.0 + SEED;
  float noise = (cnoise(vec3(at, uTime)) + 0.5 * cnoise(vec3(at, uTime) * 2.0)) / 1.5;
  float tone = clamp((noise * 0.5 + 0.5 - 0.54) * 2.8 + 0.5, 0.0, 1.0);
  vec2 uv = (cell + 0.5) / uGrid;
  float far = length(uv * 2.0 - 1.0) * 0.70710678;
  float when = far + cnoise(vec3(uv * vec2(3.2, 2.4) + SEED, 4.7)) * 0.3 + hash(cell) * 0.16 + 0.3;
  float takes = 0.2 * (0.6 + 0.8 * hash(cell + vec2(17.0, 9.0)));
  color = vec4(tone, when / 2.0, takes, step(0.5, texelFetch(uText, ivec2(cell), 0).r));
}`;

const SCENE = `#version 300 es
precision highp float;
uniform sampler2D uCells;
uniform sampler2D uCharges;
uniform float uCell;
uniform vec2 uOrigin;
uniform ivec2 uGrid;
uniform float uIntro;
out vec4 color;
const float BASE = 0.573;
float triangle(vec2 at, vec2 q) {
  vec2 p = vec2(abs(at.x), at.y);
  vec2 a = p - q * clamp(dot(p, q) / dot(q, q), 0.0, 1.0);
  vec2 b = p - q * vec2(clamp(p.x / q.x, 0.0, 1.0), 1.0);
  float s = -sign(q.y);
  vec2 d = min(vec2(dot(a, a), s * (p.x * q.y - p.y * q.x)), vec2(dot(b, b), s * (p.y - q.y)));
  return -sqrt(d.x) * sign(d.y);
}
void main() {
  color = vec4(0.0, 0.0, 0.0, 0.0);
  vec2 on = (gl_FragCoord.xy - uOrigin) / uCell;
  ivec2 cell = ivec2(floor(on));
  if (any(lessThan(cell, ivec2(0))) || any(greaterThanEqual(cell, uGrid))) return;
  vec4 c = texelFetch(uCells, cell, 0);
  if (c.a > 0.5) return;
  float charge = texelFetch(uCharges, cell, 0).r;
  bool square = (c.r >= 0.5) != (charge >= 0.5);
  float size = 0.75;
  float front = 0.0;
  if (uIntro < ${INTRO_END}) {
    float when = c.g * 2.0;
    float t = clamp((uIntro - when) / c.b, 0.0, 1.0);
    if (t <= 0.0) return;
    float back = t - 1.0;
    size = max(size * (1.0 + 2.70158 * back * back * back + 1.70158 * back * back), 0.02);
    front = 1.0 - smoothstep(0.0, 1.0, abs(uIntro - when) / c.b);
  }
  vec2 p = (fract(on) - 0.5) * vec2(2.0, -2.0);
  float d = square ? max(abs(p.x), abs(p.y)) - size : triangle(vec2(p.x, p.y + size), vec2(size, 2.0 * size));
  float aa = 2.0 / uCell;
  float tint = mix(BASE, 1.0, max(smoothstep(0.15, 0.85, charge), front * 0.35));
  float cover = smoothstep(aa, -aa, d);
  color = vec4(vec3(tint * cover), max(0.0, (tint - 0.6) / 0.4) * cover);
}`;

const BLUR = `#version 300 es
precision highp float;
uniform sampler2D uFrom;
uniform vec2 uBy;
uniform bool uFirst;
out vec4 color;
void main() {
  vec2 uv = gl_FragCoord.xy / vec2(textureSize(uFrom, 0)) * (uFirst ? 2.0 : 1.0);
  float sum = 0.0, weight = 0.0;
  for (int i = -10; i <= 10; i++) {
    float w = exp(-float(i * i) / 32.0);
    vec4 s = textureLod(uFrom, uv + float(i) * uBy, 0.0);
    sum += (uFirst ? s.r * s.a : s.r) * w;
    weight += w;
  }
  color = vec4(vec3(sum / weight), 1.0);
}`;

const LAST = `#version 300 es
precision highp float;
uniform sampler2D uScene;
uniform sampler2D uGlow;
uniform float uStrength;
out vec4 color;
void main() {
  ivec2 at = ivec2(gl_FragCoord.xy);
  float glow = uStrength > 0.0 ? textureLod(uGlow, gl_FragCoord.xy / vec2(textureSize(uScene, 0)), 0.0).r * uStrength : 0.0;
  vec3 light = min(texelFetch(uScene, at, 0).rgb + glow, 1.0);
  color = vec4(light, max(light.r, max(light.g, light.b)));
}`;

export function createWaves(canvas: HTMLCanvasElement, look: WavesLook): Waves | null {
  const gl = canvas.getContext("webgl2", { alpha: true, antialias: false, depth: false, powerPreference: "low-power" });
  if (!gl) return null;
  const build = (source: string) => {
    const program = gl.createProgram();
    for (const [type, text] of [
      [gl.VERTEX_SHADER, VERTEX],
      [gl.FRAGMENT_SHADER, source],
    ] as const) {
      const shader = gl.createShader(type)!;
      gl.shaderSource(shader, text);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
      gl.deleteShader(shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
    const at: Record<string, WebGLUniformLocation | null> = {};
    return { program, at: (name: string) => (at[name] ??= gl.getUniformLocation(program, name)) };
  };
  const programs = [CELLS, SCENE, BLUR, LAST].map(build);
  if (programs.some((p) => !p)) return null;
  const [cellsP, sceneP, blurP, lastP] = programs.map((p) => p!);
  gl.bindVertexArray(gl.createVertexArray());
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);

  const picture = (smooth: boolean) => {
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, smooth ? gl.LINEAR : gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, smooth ? gl.LINEAR : gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  };
  /** Something to draw into and read from. */
  const board = (smooth: boolean) => {
    const texture = picture(smooth);
    const into = gl.createFramebuffer();
    return {
      texture,
      into,
      w: 0,
      h: 0,
      size(w: number, h: number) {
        if (this.w === w && this.h === h) return;
        this.w = w;
        this.h = h;
        gl.bindTexture(gl.TEXTURE_2D, texture);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
        gl.bindFramebuffer(gl.FRAMEBUFFER, into);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
      },
    };
  };
  const cells = board(false);
  const scene = board(true);
  const glowA = board(true);
  const glowB = board(true);
  const chargesT = picture(false);
  const textT = picture(false);
  const pen = document.createElement("canvas").getContext("2d", { willReadFrequently: true });

  let now = { ...look };
  let dpr = 1;
  let cols = 1;
  let rows = 1;
  let cellPx = CELL;
  let originY = 0;
  let heights = new Float32Array(1);
  let before = new Float32Array(1);
  let charges = new Uint8Array(1);
  /** Ripples are running. */
  let stirred = false;
  let backlog = 0;
  let time = 0;
  let intro = look.still ? INTRO_END : 0;
  let frame = 0;
  let last = 0;
  let seen = true;
  let over = false;
  let box: DOMRect | null = null;
  const pointer = { x: 0, y: 0, at: 0, inside: false };

  const layout = () => {
    box = null;
    dpr = Math.min(window.devicePixelRatio || 1, now.light ? 1 : 2);
    const w = Math.max(1, Math.round(canvas.clientWidth * dpr));
    const h = Math.max(1, Math.round(canvas.clientHeight * dpr));
    if (canvas.width !== w) canvas.width = w;
    if (canvas.height !== h) canvas.height = h;
    const c = Math.max(1, Math.round(w / (CELL * dpr)));
    cellPx = w / c;
    const r = Math.max(1, Math.floor(h / cellPx));
    originY = (h - r * cellPx) / 2;
    scene.size(w, h);
    glowA.size(Math.ceil(w / 2), Math.ceil(h / 2));
    glowB.size(Math.ceil(w / 2), Math.ceil(h / 2));
    if (c !== cols || r !== rows || heights.length !== c * r) {
      cols = c;
      rows = r;
      cells.size(c, r);
      heights = new Float32Array(c * r);
      before = new Float32Array(c * r);
      charges = new Uint8Array(c * r);
      stirred = false;
      gl.bindTexture(gl.TEXTURE_2D, chargesT);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, c, r, 0, gl.RED, gl.UNSIGNED_BYTE, charges);
    }
    write();
  };

  /** The text, one dot per cell. */
  const write = () => {
    const mask = new Uint8Array(cols * rows);
    if (pen && now.text) {
      pen.canvas.width = cols;
      pen.canvas.height = rows;
      const font = (px: number) => `700 ${px}px ${getComputedStyle(canvas).fontFamily}`;
      let px = rows * now.textSize;
      pen.font = font(px);
      const wide = pen.measureText(now.text).width;
      if (wide > cols * 0.8) pen.font = font((px *= (cols * 0.8) / wide));
      pen.fillStyle = "#fff";
      pen.textAlign = "center";
      const m = pen.measureText(now.text);
      pen.fillText(now.text, cols / 2, rows * now.textAt + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2);
      const { data } = pen.getImageData(0, 0, cols, rows);
      for (let i = 0; i < mask.length; i++) mask[(rows - 1 - Math.floor(i / cols)) * cols + (i % cols)] = data[i * 4 + 3];
    }
    gl.bindTexture(gl.TEXTURE_2D, textT);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, cols, rows, 0, gl.RED, gl.UNSIGNED_BYTE, mask);
  };

  const splash = (x: number, y: number, strength: number) => {
    const sigma = Math.max(0.5, ((SPLASH_RADIUS * dpr) / cellPx) * 0.5);
    const reach = Math.ceil(sigma * 2.5);
    const cx = (x * dpr) / cellPx - 0.5;
    const cy = (canvas.height - y * dpr - originY) / cellPx - 0.5;
    for (let row = Math.max(0, Math.floor(cy - reach)); row <= Math.min(rows - 1, Math.ceil(cy + reach)); row++)
      for (let col = Math.max(0, Math.floor(cx - reach)); col <= Math.min(cols - 1, Math.ceil(cx + reach)); col++) {
        const i = row * cols + col;
        heights[i] = Math.min(1.2, heights[i] + strength * Math.exp(-((col - cx) ** 2 + (row - cy) ** 2) / (2 * sigma * sigma)));
      }
    stirred = true;
  };

  const ripple = () => {
    let peak = 0;
    for (let row = 0; row < rows; row++) {
      const up = (row === 0 ? 0 : row - 1) * cols;
      const down = (row === rows - 1 ? row : row + 1) * cols;
      const base = row * cols;
      for (let col = 0; col < cols; col++) {
        const i = base + col;
        const h = heights[i];
        const around = heights[base + (col ? col - 1 : 0)] + heights[base + (col === cols - 1 ? col : col + 1)] + heights[up + col] + heights[down + col] - 4 * h;
        const next = (h + (h - before[i]) * 0.94 + 0.42 * around) * 0.972;
        before[i] = next;
        if (next > peak) peak = next;
      }
    }
    [heights, before] = [before, heights];
    return peak;
  };

  const settle = (dt: number) => {
    if (!stirred) return;
    backlog = Math.min(backlog + dt, STEP * 4);
    let peak = 1;
    while (backlog >= STEP) {
      backlog -= STEP;
      peak = ripple();
    }
    if (peak < 0.01) {
      heights.fill(0);
      before.fill(0);
      stirred = false;
    }
    for (let i = 0; i < charges.length; i++) charges[i] = Math.min(1, Math.max(0, heights[i])) * 255;
    gl.bindTexture(gl.TEXTURE_2D, chargesT);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, cols, rows, gl.RED, gl.UNSIGNED_BYTE, charges);
  };

  const bind = (p: typeof cellsP, into: WebGLFramebuffer | null, w: number, h: number, ...textures: [string, WebGLTexture][]) => {
    gl.useProgram(p.program);
    gl.bindFramebuffer(gl.FRAMEBUFFER, into);
    gl.viewport(0, 0, w, h);
    textures.forEach(([name, t], i) => {
      gl.activeTexture(gl.TEXTURE0 + i);
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.uniform1i(p.at(name), i);
    });
    gl.activeTexture(gl.TEXTURE0);
  };
  const fill = () => gl.drawArrays(gl.TRIANGLES, 0, 3);

  const draw = () => {
    bind(cellsP, cells.into, cols, rows, ["uText", textT]);
    gl.uniform2f(cellsP.at("uGrid"), cols, rows);
    gl.uniform1f(cellsP.at("uTime"), time);
    fill();
    bind(sceneP, scene.into, scene.w, scene.h, ["uCells", cells.texture], ["uCharges", chargesT]);
    gl.uniform1f(sceneP.at("uCell"), cellPx);
    gl.uniform2f(sceneP.at("uOrigin"), 0, originY);
    gl.uniform2i(sceneP.at("uGrid"), cols, rows);
    gl.uniform1f(sceneP.at("uIntro"), intro);
    fill();
    // At rest nothing is bright enough to glow.
    const glows = !now.light && (stirred || intro < INTRO_END);
    if (glows) {
      bind(blurP, glowA.into, glowA.w, glowA.h, ["uFrom", scene.texture]);
      gl.uniform2f(blurP.at("uBy"), 2 / scene.w, 0);
      gl.uniform1i(blurP.at("uFirst"), 1);
      fill();
      bind(blurP, glowB.into, glowB.w, glowB.h, ["uFrom", glowA.texture]);
      gl.uniform2f(blurP.at("uBy"), 0, 1 / glowA.h);
      gl.uniform1i(blurP.at("uFirst"), 0);
      fill();
    }
    bind(lastP, null, canvas.width, canvas.height, ["uScene", scene.texture], ["uGlow", glowB.texture]);
    gl.uniform1f(lastP.at("uStrength"), glows ? 0.7 : 0);
    fill();
  };

  const tick = (t: number) => {
    frame = 0;
    if (over) return;
    const busy = stirred || intro < INTRO_END;
    // The slow drift alone needs no more than this.
    if (!busy && last && t - last < (now.light ? 48 : 30)) return wake();
    const dt = last ? Math.min(0.1, (t - last) / 1000) : 0;
    last = t;
    if (!now.still) time += dt * TIME_RATE * now.speed;
    if (intro < INTRO_END) intro = Math.min(INTRO_END, intro + (dt / INTRO_S) * INTRO_END);
    settle(dt);
    draw();
    if (seen && !document.hidden && (!now.still || stirred)) wake();
    else last = 0;
  };
  const wake = () => {
    if (!frame && !over) frame = requestAnimationFrame(tick);
  };

  const onMove = (e: PointerEvent) => {
    if (!seen || now.still) return;
    box ??= canvas.getBoundingClientRect();
    const x = e.clientX - box.left;
    const y = e.clientY - box.top;
    const inside = x >= 0 && y >= 0 && x <= box.width && y <= box.height;
    if (inside) {
      const gap = pointer.inside ? Math.max(8, e.timeStamp - pointer.at) : 16;
      const way = pointer.inside ? Math.hypot(x - pointer.x, y - pointer.y) : 0;
      splash(x, y, Math.min(1, 0.22 + (way / gap) * 0.6) * SPLASH);
      wake();
    }
    Object.assign(pointer, { x, y, at: e.timeStamp, inside });
  };
  const forget = () => (box = null);
  const onShow = () => !document.hidden && wake();
  const onLost = (e: Event) => {
    e.preventDefault();
    over = true;
  };
  const sizes = new ResizeObserver(() => {
    if (over || !canvas.clientWidth) return;
    layout();
    // Drawn at once: a canvas that has just changed its size is empty.
    draw();
    wake();
  });
  const sight = new IntersectionObserver((list) => {
    seen = list.at(-1)!.isIntersecting;
    if (seen) wake();
  });
  sizes.observe(canvas);
  sight.observe(canvas);
  document.addEventListener("visibilitychange", onShow);
  addEventListener("pointermove", onMove, { passive: true });
  addEventListener("scroll", forget, { capture: true, passive: true });
  canvas.addEventListener("webglcontextlost", onLost);

  return {
    set(next) {
      const was = now;
      now = { ...now, ...next };
      if (over || !canvas.clientWidth) return;
      if (was.light !== now.light) layout();
      else if (was.text !== now.text || was.textAt !== now.textAt || was.textSize !== now.textSize) write();
      if (now.still) intro = INTRO_END;
      wake();
    },
    dispose() {
      over = true;
      cancelAnimationFrame(frame);
      sizes.disconnect();
      sight.disconnect();
      document.removeEventListener("visibilitychange", onShow);
      removeEventListener("pointermove", onMove);
      removeEventListener("scroll", forget, { capture: true });
      canvas.removeEventListener("webglcontextlost", onLost);
      programs.forEach((p) => gl.deleteProgram(p!.program));
      [cells, scene, glowA, glowB].forEach((b) => {
        gl.deleteTexture(b.texture);
        gl.deleteFramebuffer(b.into);
      });
      [chargesT, textT].forEach((t) => gl.deleteTexture(t));
    },
  };
}
