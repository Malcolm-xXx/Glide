// The install prompt: every built Glide app offers, once and politely, to live on the home screen.
// Android and desktop Chrome/Edge: we catch the browser's own install offer and show ours instead, with an Install button.
// iPhone and iPad Safari have no install button for web pages, so we show the two steps to do it by hand.
// Already installed, or the person said "Not now" in the last week: we say nothing.
// Opened from a store's Get (the address ends ?install): they came here to install, so we offer even after a "Not now".

const LATER = "glide-install-later";
const WEEK = 7 * 24 * 60 * 60 * 1000;

type InstallEvent = Event & { prompt(): Promise<void>; userChoice: Promise<{ outcome: string }> };

export function offerInstall(settings: { name?: string; install?: string } = {}, w: Window = window): HTMLElement | null {
  if (settings.install === "off") return null;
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
