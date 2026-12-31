// Both of them side by side, each with a display and a session bus of its own, so that the app may run twice:
// npm test -- [folder for pictures]
import { spawn } from "node:child_process";
import path from "node:path";

const run = (file, port) =>
  new Promise((done) => {
    let said = "";
    const p = spawn("xvfb-run", ["-a", "-s", "-screen 0 1400x1100x24", "dbus-run-session", "--", process.execPath, path.join(import.meta.dirname, file), ...process.argv.slice(2)], { env: { ...process.env, KROAK_PORT: String(port) } });
    for (const s of [p.stdout, p.stderr]) s.on("data", (d) => (said += d));
    p.on("close", (code) => {
      console.log(said.split("\n").filter((l) => !/WARNING|^$|fallback 'C'|libEGL|dbus-daemon|pw\.conf|max threads/.test(l)).join("\n"));
      done(code);
    });
  });
const codes = await Promise.all([run("ui.mjs", 4445), run("account.mjs", 4446)]);
process.exit(codes.some(Boolean) ? 1 : 0);
