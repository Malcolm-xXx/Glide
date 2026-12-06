// npm run studio: start Glide Sandbox, or point to the copy that's already running.
// Sandbox always uses port 5173. Starting it a second time used to fail with "port in use";
// now it notices the running one and says where to open it.
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const PORT = 5173, URL = `http://localhost:${PORT}/`;
const here = dirname(fileURLToPath(import.meta.url));

/** What is answering on the port: "studio", "other", or nothing. */
async function whoIsThere() {
  try {
    const page = await (await fetch(URL, { signal: AbortSignal.timeout(1500) })).text();
    return page.includes("Glide Sandbox") ? "studio" : "other";
  } catch { return null; }
}

const there = await whoIsThere();
if (there === "studio") {
  console.log(`◈ Glide Sandbox is already running. Open ${URL}`);
  process.exit(0);
}
if (there === "other") {
  console.log(`✗ Another program is using port ${PORT}, so Sandbox can't start there. Close it, then run npm run studio again.`);
  process.exit(1);
}
const viteBin = join(dirname(createRequire(import.meta.url).resolve("vite/package.json")), "bin", "vite.js");
const vite = spawn(process.execPath, [viteBin, "--port", String(PORT), "--strictPort"], { cwd: join(here, ".."), stdio: "inherit" });
vite.on("exit", (code) => process.exit(code ?? 0));
