// address: in app.glide. A page for each screen, so search engines and link previews can read it before the app starts.

import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Page } from "@glide-dev/flash";

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

/** One screen's page: the app's own page, with this screen's title, line, address and words. */
export function pageFor(html: string, p: Page, all: Page[], address: string, settings: Record<string, string>): string {
  const url = address + p.path, about = esc(p.about);
  const head = [
    `<title>${esc(p.title)}</title>`,
    p.about && `<meta name="description" content="${about}">`,
    `<link rel="canonical" href="${esc(url)}">`,
    `<meta property="og:type" content="website">`,
    `<meta property="og:site_name" content="${esc(settings.name || "My Glide App")}">`,
    `<meta property="og:title" content="${esc(p.title)}">`,
    p.about && `<meta property="og:description" content="${about}">`,
    `<meta property="og:url" content="${esc(url)}">`,
    `<meta property="og:image" content="${esc(new URL(settings.icon || "icon-512.png", address + "/").href)}">`,
    `<meta name="twitter:card" content="summary">`,
    // the name search engines show above the address; they read it from the first page only
    p.path === "/" && `<script type="application/ld+json">${JSON.stringify({ "@context": "https://schema.org", "@type": "WebSite", name: settings.name || "My Glide App", alternateName: new URL(address).host, url }).replace(/</g, "\\u003c")}</script>`,
  ].filter(Boolean).join("\n  ");
  // The words, for anything that reads a page without running it. The app takes over everywhere else.
  const words = p.words.map((w, i) => { const tag = w.big ? (p.words.findIndex((x) => x.big) === i ? "h1" : "h2") : "p"; return `<${tag}>${esc(w.text)}</${tag}>`; }).join("\n");
  const folder = new URL(address).pathname.replace(/\/+$/, "");
  const links = all.filter((x) => x !== p).map((x) => `<li><a href="${esc(folder + x.path)}">${esc(x.title)}</a></li>`).join("");
  const body = `<noscript><div style="max-width:720px;margin:auto;padding:24px;color:var(--g-text)">\n${words}\n${links && `<ul>${links}</ul>\n`}</div></noscript>`;
  return html.replace(/ *<meta name="description"[^>]*>\n?/, "").replace(/<title>[^<]*<\/title>/, () => head).replace(/<\/body>/, () => `${body}</body>`);
}

/** Adds the pages, sitemap.xml, robots.txt and a 404 page to a finished build. A file of your own in public/ is kept. */
export function addPages(dist: string, all: Page[], settings: Record<string, string>, folder?: string): void {
  const address = (settings.address ?? "").replace(/\/+$/, "");
  if (!address && folder === undefined) return;
  const html = readFileSync(join(dist, "index.html"), "utf8");
  const top = `${(folder ?? new URL(address).pathname).replace(/\/+$/, "")}/`;
  const mine = all.filter((p) => !p.given);
  const add = (file: string, text: string) => { if (!existsSync(join(dist, file))) writeFileSync(join(dist, file), text); };
  // An address that isn't a page: the host says "not found", and people still get the app. Its files are asked for
  // from the top, because the address can be any number of folders deep.
  add("404.html", html.replace(/(src|href)="\.\//g, (_, at) => `${at}="${top}`).replace("<title>", () => `<meta name="robots" content="noindex">\n  <title>`));
  if (!address) return; // GitHub needs that page even when the app has no address: of its own
  for (const p of mine) {
    if (p.path === "/") writeFileSync(join(dist, "index.html"), pageFor(html, p, mine, address, settings));
    else add(`${p.path.slice(1)}.html`, pageFor(html, p, mine, address, settings));
  }
  add("sitemap.xml", `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${mine.map((p) => `  <url><loc>${esc(address + p.path)}</loc></url>`).join("\n")}\n</urlset>\n`);
  add("robots.txt", `User-agent: *\nAllow: /\n\nSitemap: ${address}/sitemap.xml\n`);
}
