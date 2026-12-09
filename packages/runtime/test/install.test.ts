// @vitest-environment jsdom
import { describe, it, expect, beforeEach, vi } from "vitest";
import { offerInstall } from "../src/install";

/** A pretend browser window: pick the phone and whether the app is installed already. Its memory lasts across tests. */
const memory = new Map<string, string>();
let w: Window;
function phone(opts: { ua?: string; installed?: boolean; search?: string } = {}) {
  const t = new EventTarget() as unknown as Record<string, unknown>;
  Object.assign(t, {
    document, navigator: { userAgent: opts.ua ?? "Mozilla/5.0 (Linux; Android 14) Chrome/130", platform: "MacIntel", maxTouchPoints: 5 },
    location: { search: opts.search ?? "" },
    matchMedia: (q: string) => ({ matches: !!opts.installed && q.includes("standalone") }),
    localStorage: { getItem: (k: string) => memory.get(k) ?? null, setItem: (k: string, v: string) => memory.set(k, v) },
  });
  return (w = t as unknown as Window);
}
/** What Chrome sends when the app can be installed. */
function browserOffers() {
  const e = new Event("beforeinstallprompt", { cancelable: true }) as Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };
  e.prompt = vi.fn(async () => {}); e.userChoice = Promise.resolve({ outcome: "accepted" });
  w.dispatchEvent(e);
  return e;
}
const bar = () => document.querySelector(".g-install");
const press = (label: string) => [...document.querySelectorAll<HTMLButtonElement>(".g-install button")].find((b) => b.textContent === label)!.click();

beforeEach(() => { document.body.replaceChildren(); memory.clear(); });

describe("The install prompt", () => {
  it("waits quietly until the browser says the app can be installed", () => {
    offerInstall({ name: "Pulse" }, phone());
    expect(bar()).toBeNull();
    browserOffers();
    expect(bar()!.textContent).toContain("Install Pulse? It opens like an app and works offline.");
  });
  it("takes over from the browser's own mini-bar", () => {
    offerInstall({ name: "Pulse" }, phone());
    expect(browserOffers().defaultPrevented).toBe(true);
  });
  it("Install asks the browser to install, and the bar goes away", () => {
    offerInstall({ name: "Pulse" }, phone());
    const e = browserOffers();
    press("Install");
    expect(e.prompt).toHaveBeenCalled();
    expect(bar()).toBeNull();
  });
  it("Not now hides it, and it stays hidden for a week", () => {
    offerInstall({ name: "Pulse" }, phone());
    browserOffers(); press("Not now");
    expect(bar()).toBeNull();
    expect(offerInstall({ name: "Pulse" }, phone())).toBeNull();
  });
  it("on an iPhone it shows the two steps by hand", () => {
    offerInstall({ name: "Pulse" }, phone({ ua: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Safari" }));
    expect(bar()!.textContent).toContain("Put Pulse on your home screen: tap Share, then Add to Home Screen.");
    press("Got it");
    expect(bar()).toBeNull();
  });
  it("an iPad (which calls itself a Mac) also gets the two steps", () => {
    offerInstall({ name: "Pulse" }, phone({ ua: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari/605" }));
    expect(bar()!.textContent).toContain("tap Share");
  });
  it("opened from a store's Get (?install), it offers even after Not now", () => {
    memory.set("glide-install-later", String(Date.now()));
    expect(offerInstall({ name: "Pulse" }, phone())).toBeNull();
    offerInstall({ name: "Pulse" }, phone({ search: "?install" }));
    browserOffers();
    expect(bar()!.textContent).toContain("Install Pulse?");
  });
  it("says nothing when the app is already installed", () => {
    expect(offerInstall({ name: "Pulse" }, phone({ installed: true }))).toBeNull();
  });
  it("install: off turns it off", () => {
    expect(offerInstall({ name: "Pulse", install: "off" }, phone({ ua: "iPhone" }))).toBeNull();
    expect(bar()).toBeNull();
  });
  it("disappears once the app is installed another way", () => {
    offerInstall({ name: "Pulse" }, phone());
    browserOffers();
    w.dispatchEvent(new Event("appinstalled"));
    expect(bar()).toBeNull();
  });
  it("has a name for screen readers and buttons big enough to tap", () => {
    offerInstall({}, phone()); browserOffers();
    expect(bar()!.getAttribute("aria-label")).toBe("Install this app");
    expect(document.querySelectorAll(".g-install button")).toHaveLength(2);
  });
});

import { installAddress } from "../src/app";
describe("Get opens the app's own site to install it", () => {
  it("adds ?install to the app's address, keeping what's there", () => {
    expect(installAddress("https://orbit.example.app")).toBe("https://orbit.example.app/?install");
    expect(installAddress("https://orbit.example.app/play?level=2")).toBe("https://orbit.example.app/play?level=2&install");
  });
  it("gives nothing for no address or one that isn't a web page", () => {
    expect(installAddress("")).toBe("");
    expect(installAddress("javascript:alert(1)")).toBe("");
    expect(installAddress("not a url")).toBe("");
  });
});
