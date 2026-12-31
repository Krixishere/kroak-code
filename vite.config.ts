import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import fs from "node:fs";
import path from "node:path";
import { defineConfig, type Plugin } from "vite";

const root = import.meta.dirname;
const [app, site] = [path.join(root, "app"), path.join(root, "site")];
const file = (base: string) => ["", ".ts", ".tsx", ".json", "/index.ts", "/index.tsx"].map((e) => base + e).find((f) => fs.existsSync(f) && fs.statSync(f).isFile());

/** app/ lies over site/: a file of the app stands in for the site's file of the same path. "@site/" asks for the site's own. */
const layers = (): Plugin => ({
  name: "layers",
  enforce: "pre",
  resolveId(name, from) {
    if (name.startsWith("@site/")) return file(path.join(site, name.slice(6)));
    let to: string | undefined;
    if (name.startsWith("@/")) to = name.slice(2);
    else if (name.startsWith(".") && from) {
      const at = path.resolve(path.dirname(from.split("?")[0]), name);
      const base = [app, site].find((b) => at.startsWith(b + path.sep));
      if (base) to = path.relative(base, at);
    }
    return to === undefined || /\.css\?/.test(to) ? undefined : (file(path.join(app, to)) ?? file(path.join(site, to)));
  },
});

export default defineConfig({
  plugins: [layers(), tailwindcss(), react()],
  resolve: {
    alias: [{ find: /^@anthropic-ai\/sdk$/, replacement: path.join(app, "shims/anthropic.ts") }],
  },
  clearScreen: false,
  server: { port: 1420, strictPort: true, watch: { ignored: ["**/src-tauri/**"] } },
  // WebView2 is always new; the oldest engine is the Safari of macOS 15.
  build: { target: ["chrome120", "safari18"], chunkSizeWarningLimit: 900 },
});
