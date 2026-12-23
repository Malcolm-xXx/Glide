// The install prompt: every built Glide app offers, once and politely, to live on the home screen.
// Android and desktop Chrome/Edge: we catch the browser's own install offer and show ours instead, with an Install button.
// iPhone and iPad Safari have no install button for web pages, so we show the two steps to do it by hand.
// Already installed, or the person said "Not now" in the last week: we say nothing.
// Opened from a store's Get (the address ends ?install): they came here to install, so we offer even after a "Not now".

const LATER = "glide-install-later";
const WEEK = 7 * 24 * 60 * 60 * 1000;

type InstallEvent = Event & { prompt(): Promise<void>; userChoice: Promise<{ outcome: string }> };

export function offerInstall(settings: { name?: string; install?: string } = {}, w: Window = window): HTMLElement | null {
  if (settings.install === "off") { // off means nobody asks: not Glide, and not the browser's own bar either
    w.addEventListener("beforeinstallprompt", (e) => e.preventDefault());
    return null;
  }
  if (w.matchMedia?.("(display-mode: standalone)").matches || (w.navigator as { standalone?: boolean }).standalone) return null;
  const asked = /[?&]install(=|&|$)/.test(w.location?.search ?? "");
  try { if (!asked && Date.now() - Number(w.localStorage.getItem(LATER) ?? 0) < WEEK) return null; } catch { /* private mode: just ask */ }

  const name = settings.name || "this app";
  const doc = w.document;
  const bar = doc.createElement("div");
  bar.className = "g-install";
  bar.setAttribute("role", "region");
  bar.setAttribute("aria-label", `Install ${name}`);
  const close = () => bar.remove();
  const later = () => { try { w.localStorage.setItem(LATER, String(Date.now())); } catch { /* fine */ } close(); };
  const button = (text: string, cls: string, run: () => void) => {
    const b = doc.createElement("button");
    b.type = "button"; b.className = cls; b.textContent = text; b.onclick = run;
    return b;
  };
  const actions = (...b: HTMLElement[]) => { const d = doc.createElement("div"); d.className = "g-install-actions"; d.append(...b); return d; };
  const words = (text: string) => { const p = doc.createElement("p"); p.className = "g-install-text"; p.textContent = text; return p; };
  const mark = doc.createElement("span");
  mark.className = "g-install-mark"; mark.setAttribute("aria-hidden", "true"); mark.textContent = "◈";

  const ua = w.navigator.userAgent;
  // iPads say "Macintosh" now; a touch screen gives them away. An Android phone (even a pretend one on a Mac) never says Macintosh.
  const ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && w.navigator.maxTouchPoints > 1);
  if (ios) {
    bar.append(mark, words(`Put ${name} on your home screen: tap Share, then Add to Home Screen.`), actions(button("Got it", "g-install-go", later)));
    doc.body.append(bar);
    return bar;
  }

  w.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault(); // keep the browser's own mini-bar away; ours says it in plain words
    const offer = e as InstallEvent;
    bar.replaceChildren(mark, words(`Install ${name}? It opens like an app and works offline.`),
      actions(button("Not now", "g-install-later", later),
        button("Install", "g-install-go", () => { close(); offer.prompt().catch(() => {}); })));
    doc.body.append(bar);
  });
  w.addEventListener("appinstalled", close);
  return bar;
}

/** Which kind of browser this is, for the install steps: each one puts a web app on the home screen its own way. */
export function browserKind(w: Window = window): "ios" | "android" | "mac-safari" | "firefox" | "desktop" {
  const ua = w.navigator.userAgent;
  if (/iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && w.navigator.maxTouchPoints > 1)) return "ios";
  if (/Android/.test(ua)) return "android";
  if (/Firefox\//.test(ua)) return "firefox";
  if (/Macintosh/.test(ua) && /Safari\//.test(ua) && !/Chrome\/|Chromium\/|Edg\//.test(ua)) return "mac-safari";
  return "desktop";
}

/** The steps to finish installing an app whose site Get just opened (opened is false when the browser blocked the new tab).
 *  A glass panel at the top, like the install bar: the steps for this phone or browser, Open again, and two answers:
 *  it's on the home screen, or later. answer hears which. Escape only closes it. Firefox can't install, so there it's just Done. */
export function installSteps(name: string, site: string, opened: boolean, w: Window = window, answer: (done: boolean) => void = () => {}): HTMLElement {
  const doc = w.document;
  doc.querySelector(".g-install-steps")?.remove();
  const box = doc.createElement("div");
  box.className = "g-install g-install-steps";
  box.setAttribute("role", "dialog");
  box.setAttribute("aria-label", `Install ${name}`);
  const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, text = "") => { const e = doc.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
  const mark = el("span", "g-install-mark", "◈"); mark.setAttribute("aria-hidden", "true");
  const title = el("p", "g-install-title", `Install ${name}`);
  const kind = browserKind(w);
  const first = opened ? `${name} opened in a new tab.` : `Tap Open to go to ${name}'s site.`;
  const how: Record<typeof kind, string[]> = {
    ios: ["Tap Share (the square with an arrow) at the bottom of Safari.", "Tap Add to Home Screen, then Add."],
    android: ["Tap Install when it asks.", "No offer? Tap ⋮ at the top, then Install app or Add to Home screen."],
    "mac-safari": ["Choose File, then Add to Dock.", "It opens from the Dock like any other app."],
    firefox: ["Firefox can't install web apps.", "Open it in Chrome, Edge or Safari to install it, or keep using it in this tab."],
    desktop: ["Click Install when it asks.", "No offer? Click the install icon at the right of the address bar."],
  };
  const list = el("ol", "g-install-list");
  for (const s of [first, ...how[kind]]) list.append(el("li", "", s));
  const close = () => { box.remove(); w.removeEventListener("keydown", esc); };
  const esc = (e: KeyboardEvent) => { if (e.key === "Escape") close(); };
  w.addEventListener("keydown", esc);
  const again = el("button", opened ? "g-install-later" : "g-install-go", opened ? "Open again" : "Open");
  again.type = "button";
  again.onclick = () => { w.open(site, "_blank", "noopener"); };
  const reply = (label: string, cls: string, done: boolean) => {
    const b = el("button", cls, label);
    b.type = "button"; b.onclick = () => { close(); answer(done); };
    return b;
  };
  const yes = { ios: "It's on my home screen", android: "It's on my home screen", "mac-safari": "It's in my Dock", firefox: "Done", desktop: "It's installed" }[kind];
  const actions = el("div", "g-install-actions");
  actions.append(again);
  if (kind !== "firefox") actions.append(reply("I'll do it later", "g-install-later", false));
  actions.append(reply(yes, opened ? "g-install-go" : "g-install-later", true));
  const words = el("div", "g-install-text"); words.append(title, list);
  box.append(mark, words, actions);
  doc.body.append(box);
  again.focus?.();
  return box;
}
