// Water seen from above: a field of short strokes that lie down along the swell, and rings that run out from the pointer.
// Every stroke is worked out by itself from its place and the time, so there is nothing to keep between two pictures.

export type WavesLook = {
  /** Stands in the water: its strokes are upright and bright. */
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

/** From stroke to stroke, in CSS pixels. */
const GAP = 11;
const RINGS = 10;
const RING_LASTS = 2.2;
/** The pointer drops a ring each time it has come this far. */
const RING_EVERY = 46;
const OPENS_IN = 1.3;

const VERTEX = `#version 300 es
precision highp float;
uniform vec2 uSize;
uniform vec2 uGrid;
uniform float uGap;
uniform float uTime;
uniform float uOpen;
uniform vec2 uHeart;
uniform vec4 uRings[${RINGS}];
uniform sampler2D uSign;
out vec2 vAt;
flat out vec2 vShape;
flat out float vLight;

/** The slope of a long wave and how high it stands, added up over five of them that never meet the same way again. */
vec3 swell(vec2 p) {
  vec3 sum = vec3(0.0);
  float turn = 0.55, len = 0.0105, tall = 0.42;
  for (int i = 0; i < 5; i++) {
    vec2 way = vec2(cos(turn), sin(turn));
    float a = dot(p, way) * len + uTime * (0.55 + 0.17 * float(i)) + sum.z * 1.3;
    sum += tall * vec3(way * cos(a), sin(a));
    turn += 2.1;
    len *= 1.47;
    tall *= 0.68;
  }
  return sum;
}

void main() {
  vec2 cell = vec2(float(gl_InstanceID % int(uGrid.x)), float(gl_InstanceID / int(uGrid.x)));
  vec2 at = (cell + 0.5) * uGap + (uSize - uGrid * uGap) * 0.5;
  vec3 s = swell(at);
  float flash = 0.0;
  for (int i = 0; i < ${RINGS}; i++) {
    vec4 r = uRings[i];
    if (r.w <= 0.0) continue;
    vec2 off = at - r.xy;
    float far = length(off);
    float edge = (far - r.z * 190.0) / 26.0;
    float power = r.w * exp(-edge * edge) * pow(1.0 - r.z / ${RING_LASTS.toFixed(1)}, 2.0);
    s.xy += off / max(far, 1.0) * power * 2.4;
    flash = max(flash, power);
  }
  float sign = texelFetch(uSign, ivec2(cell), 0).r;
  float high = smoothstep(-0.75, 0.95, s.z);

  // Along the crest, not across it. In the sign they all stand up.
  vec2 along = normalize(vec2(-s.y, s.x) + vec2(1e-4, 0.0));
  if (along.y < 0.0) along = -along;
  along = normalize(mix(along, vec2(0.0, 1.0), sign));
  float half_ = uGap * mix(0.11 + 0.36 * high * high + 0.1 * flash, 0.4, sign);
  float thick = uGap * mix(0.085 + 0.045 * high + 0.05 * flash, 0.2, sign);

  // It opens from the sign outwards.
  float when = length(at - uHeart) / length(uSize) * 0.9;
  float open = smoothstep(when, when + 0.22, uOpen);
  half_ *= open;
  thick *= open;

  vec2 corner = vec2(float(gl_VertexID & 1), float(gl_VertexID >> 1)) * 2.0 - 1.0;
  vAt = corner * vec2(half_ + thick + 1.0, thick + 1.0);
  vShape = vec2(half_, thick);
  vLight = mix(0.24 + 0.46 * high + 0.6 * flash, 1.0, sign);
  vec2 p = at + along * vAt.x + vec2(-along.y, along.x) * vAt.y;
  gl_Position = vec4(p / uSize * vec2(2.0, -2.0) + vec2(-1.0, 1.0), 0.0, 1.0);
  if (thick < 0.05) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}`;

const FRAGMENT = `#version 300 es
precision mediump float;
uniform float uSharp;
in vec2 vAt;
flat in vec2 vShape;
flat in float vLight;
out vec4 color;
void main() {
  float d = length(vec2(max(abs(vAt.x) - vShape.x, 0.0), vAt.y)) - vShape.y;
  color = vec4(clamp(0.5 - d * uSharp, 0.0, 1.0) * min(vLight, 1.0));
}`;

export function createWaves(canvas: HTMLCanvasElement, look: WavesLook): Waves | null {
  const gl = canvas.getContext("webgl2", { antialias: false, depth: false, powerPreference: "low-power" });
  if (!gl) return null;
  const program = gl.createProgram();
  for (const [kind, source] of [
    [gl.VERTEX_SHADER, VERTEX],
    [gl.FRAGMENT_SHADER, FRAGMENT],
  ] as const) {
    const shader = gl.createShader(kind);
    if (!shader) return null;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  gl.useProgram(program);
  gl.bindVertexArray(gl.createVertexArray());
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  for (const side of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, side, gl.NEAREST);
  const u = (name: string) => gl.getUniformLocation(program, name);
  const at = { size: u("uSize"), grid: u("uGrid"), gap: u("uGap"), time: u("uTime"), open: u("uOpen"), heart: u("uHeart"), rings: u("uRings"), sharp: u("uSharp") };

  let now = { ...look };
  let [cols, rows] = [1, 1];
  // Not at zero, where all the waves begin together.
  let time = 40;
  let open = now.still ? 1 : 0;
  let frame = 0;
  let before = 0;
  let visible = true;
  let gone = false;
  let place: DOMRect | null = null;
  let lastRing: { x: number; y: number } | null = null;
  const rings: { x: number; y: number; age: number; power: number }[] = [];
  const packed = new Float32Array(RINGS * 4);

  /** The sign, written small: one dot of it for each stroke. */
  const write = () => {
    const dots = new Uint8Array(cols * rows);
    const paper = now.text ? new OffscreenCanvas(cols, rows).getContext("2d") : null;
    if (paper) {
      const family = getComputedStyle(canvas).fontFamily;
      const room = cols * 0.74;
      let size = rows * now.textSize;
      paper.font = `800 ${size}px ${family}`;
      size *= Math.min(1, room / paper.measureText(now.text).width);
      paper.font = `800 ${size}px ${family}`;
      paper.textAlign = "center";
      const { actualBoundingBoxAscent: up, actualBoundingBoxDescent: down } = paper.measureText(now.text);
      paper.fillText(now.text, cols / 2, rows * now.textAt + (up - down) / 2);
      const ink = paper.getImageData(0, 0, cols, rows).data;
      for (let i = 0; i < dots.length; i++) dots[i] = ink[i * 4 + 3] > 110 ? 255 : 0;
    }
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, cols, rows, 0, gl.RED, gl.UNSIGNED_BYTE, dots);
  };

  const measure = () => {
    const [w, h] = [canvas.clientWidth, canvas.clientHeight];
    const dots = Math.min(devicePixelRatio || 1, now.light ? 1 : 2);
    canvas.width = Math.max(1, Math.round(w * dots));
    canvas.height = Math.max(1, Math.round(h * dots));
    cols = Math.max(1, Math.ceil(w / GAP));
    rows = Math.max(1, Math.ceil(h / GAP));
    place = null;
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform2f(at.size, w, h);
    gl.uniform2f(at.grid, cols, rows);
    gl.uniform1f(at.gap, GAP);
    gl.uniform1f(at.sharp, dots);
    gl.uniform2f(at.heart, w / 2, h * now.textAt);
    write();
  };

  const paint = () => {
    packed.fill(0);
    rings.forEach((r, i) => packed.set([r.x, r.y, r.age, r.power], i * 4));
    gl.uniform4fv(at.rings, packed);
    gl.uniform1f(at.time, time);
    gl.uniform1f(at.open, open * 1.2);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, cols * rows);
  };

  const step = (t: number) => {
    frame = 0;
    if (gone) return;
    // Under a window nobody looks at them, and glass over something that moves has to be made anew for every picture.
    if (open === 1 && document.querySelector("dialog[open]")) {
      before = 0;
      setTimeout(next, 250);
      return;
    }
    const lively = rings.length > 0 || open < 1;
    // The swell alone is slow enough for half the pictures.
    if (!lively && before && t - before < (now.light ? 45 : 28)) return next();
    const passed = before ? Math.min((t - before) / 1000, 0.1) : 0;
    before = t;
    if (!now.still) time += passed * 0.5 * now.speed;
    open = now.still ? 1 : Math.min(1, open + passed / OPENS_IN);
    for (const r of rings) r.age += passed;
    while (rings.length && rings[0].age >= RING_LASTS) rings.shift();
    paint();
    if (visible && !document.hidden && !(now.still && !rings.length)) next();
    else before = 0;
  };
  const next = () => {
    if (!frame && !gone) frame = requestAnimationFrame(step);
  };

  const stop = new AbortController();
  const { signal } = stop;
  addEventListener(
    "pointermove",
    (e) => {
      if (now.still || !visible) return;
      place ??= canvas.getBoundingClientRect();
      const [x, y] = [e.clientX - place.left, e.clientY - place.top];
      if (x < 0 || y < 0 || x > place.width || y > place.height) return void (lastRing = null);
      const way = lastRing ? Math.hypot(x - lastRing.x, y - lastRing.y) : RING_EVERY;
      if (way < RING_EVERY) return;
      lastRing = { x, y };
      if (rings.length === RINGS) rings.shift();
      rings.push({ x, y, age: 0, power: Math.min(0.75, 0.35 + way / 400) });
      next();
    },
    { passive: true, signal },
  );
  addEventListener("scroll", () => (place = null), { capture: true, passive: true, signal });
  document.addEventListener("visibilitychange", next, { signal });
  canvas.addEventListener("webglcontextlost", () => (gone = true), { signal });
  const size = new ResizeObserver(() => {
    if (gone || !canvas.clientWidth) return;
    measure();
    // A canvas is empty after its size has changed.
    paint();
    next();
  });
  const sight = new IntersectionObserver(([e]) => {
    visible = e.isIntersecting;
    if (visible) next();
  });
  size.observe(canvas);
  sight.observe(canvas);

  return {
    set(change) {
      const old = now;
      now = { ...now, ...change };
      if (gone || !canvas.clientWidth) return;
      if (old.light !== now.light || old.textAt !== now.textAt) measure();
      else if (old.text !== now.text || old.textSize !== now.textSize) write();
      next();
    },
    dispose() {
      gone = true;
      cancelAnimationFrame(frame);
      stop.abort();
      size.disconnect();
      sight.disconnect();
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    },
  };
}
