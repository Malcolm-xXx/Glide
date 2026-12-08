// vite-plugin-glide: lets Vite run a Glide project. It turns the .glide files into
// one JavaScript module (virtual:glide-app), and reloads the page when you save one.

import type { Plugin } from "vite";
import { resolve, sep } from "node:path";
import { buildProject, type Built } from "./project";

const ID = "virtual:glide-app";
const RESOLVED = "\0" + ID;

export function glide(dir: string, opts: { dev?: boolean; onBuild?: (b: Built) => void } = {}): Plugin {
  let last: Built | null = null;
  return {
    name: "glide",
    resolveId(id) {
      if (id === ID) return RESOLVED;
      // Action(Confetti, from: "plugins/confetti/confetti.js"): a file in the project, and never outside it
      if (id.startsWith("glide-file:")) {
        const file = resolve(dir, id.slice("glide-file:".length));
        if (!file.startsWith(resolve(dir) + sep)) throw new Error(`${id.slice(11)} is outside your app's folder. A plugin's JavaScript has to be inside it, like plugins/confetti/confetti.js.`);
        return file;
      }
    },
    load(id) {
      if (id !== RESOLVED) return;
      last = buildProject(dir, opts.dev);
      opts.onBuild?.(last);
      for (const f of last.files) this.addWatchFile(`${dir}/${f}`);
      const errors = last.problems.filter((p) => p.level === "error");
      if (!last.code) {
        const err = new Error(errors.map((p) => p.message).join("\n") || "Something in your Glide code stopped Flash.");
        err.stack = ""; // the message says it all; no JavaScript stack for Glide mistakes
        throw err;
      }
      return last.code;
    },
    configureServer(server) {
      // A new or changed .glide file: rebuild and reload the page.
      server.watcher.add(dir);
      // The page asks for the mistakes in plain English when your code can't start.
      server.middlewares.use("/__glide/problems", (_req, res) => {
        res.setHeader("content-type", "application/json");
        res.end(JSON.stringify(buildProject(dir).problems.filter((p) => p.level === "error")));
      });
      const changed = (file: string) => {
        if (!file.endsWith(".glide")) return;
        const mod = server.moduleGraph.getModuleById(RESOLVED);
        if (mod) server.moduleGraph.invalidateModule(mod);
        server.ws.send({ type: "full-reload" });
      };
      server.watcher.on("change", changed);
      server.watcher.on("add", changed);
      server.watcher.on("unlink", changed);
    },
  };
}
