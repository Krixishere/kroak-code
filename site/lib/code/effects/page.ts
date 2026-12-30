/** One effect as a whole page, the way it is copied and opened. */
export const page = (title: string, css: string, body: string, js = "") => `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title}</title>
<style>
${css.trim()}
</style>
</head>
<body>
${body.trim()}
${js ? `<script>\n${js.trim()}\n</script>\n` : ""}</body>
</html>
`;

/** A page that is one shader: `light` is the body of a function that gives the light (0 to 1) at p, where p.y runs from
 *  -1 to 1, t is in seconds and m is where the pointer is, in the same measure as p. */
export const shader = (title: string, light: string, fine = 1) =>
  page(
    title,
    `
body { margin: 0; height: 100vh; background: #000; overflow: hidden; }
canvas { display: block; width: 100%; height: 100%; }
`,
    `
<canvas></canvas>
<script id="light" type="x-shader">
precision highp float;
uniform vec2 size, m;
uniform float t;

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
float cloud(vec2 p) {
  float v = 0.0, a = 0.5;
  for (int i = 0; i < 4; i++) { v += a * noise(p); p = p * 2.03 + 17.0; a *= 0.5; }
  return v;
}

float light(vec2 p) {
${light.trim().replace(/^/gm, "  ")}
}

void main() {
  vec2 p = (gl_FragCoord.xy * 2.0 - size) / size.y;
  // A little grain, or the dark parts would show steps
  gl_FragColor = vec4(vec3(light(p) + (hash(gl_FragCoord.xy + t) - 0.5) * 0.025), 1.0);
}
</script>
`,
    `
const canvas = document.querySelector("canvas");
const gl = canvas.getContext("webgl", { antialias: false });
const FINE = ${fine}; // 1 is one pixel of light for every pixel of the page, less is faster
const still = matchMedia("(prefers-reduced-motion: reduce)").matches;

const program = gl.createProgram();
for (const [type, text] of [
  [gl.VERTEX_SHADER, "attribute vec2 a; void main() { gl_Position = vec4(a, 0, 1); }"],
  [gl.FRAGMENT_SHADER, document.getElementById("light").textContent],
]) {
  const s = gl.createShader(type);
  gl.shaderSource(s, text.trim());
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(s));
  gl.attachShader(program, s);
}
gl.linkProgram(program);
gl.useProgram(program);
gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
const corner = gl.getAttribLocation(program, "a");
gl.enableVertexAttribArray(corner);
gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0);
const at = (name) => gl.getUniformLocation(program, name);
const [size, m, t] = [at("size"), at("m"), at("t")];

// The pointer is followed softly
const to = { x: 0, y: 0 }, now = { x: 0, y: 0 };
addEventListener("pointermove", (e) => {
  to.x = (e.clientX * 2 - innerWidth) / innerHeight;
  to.y = 1 - (e.clientY * 2) / innerHeight;
});

function fit() {
  canvas.width = innerWidth * FINE;
  canvas.height = innerHeight * FINE;
  gl.viewport(0, 0, canvas.width, canvas.height);
  if (still) draw(6000);
}
function draw(ms) {
  now.x += (to.x - now.x) * 0.06;
  now.y += (to.y - now.y) * 0.06;
  gl.uniform2f(size, canvas.width, canvas.height);
  gl.uniform2f(m, now.x, now.y);
  gl.uniform1f(t, ms / 1000);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  if (!still) requestAnimationFrame(draw);
}
addEventListener("resize", fit);
fit();
if (!still) requestAnimationFrame(draw);
`,
  );
