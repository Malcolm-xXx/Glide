// @vitest-environment jsdom
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { offerInstall, installSteps, browserKind } from "../src/install";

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

import { installAddress, manifestAddress, install as getApp } from "../src/app";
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

describe("After Get: the steps to finish installing", () => {
  const steps = () => document.querySelector(".g-install-steps");
  it("on an iPhone: Share, then Add to Home Screen", () => {
    installSteps("Orbit Run", "https://orbit.example.app/?install", true, phone({ ua: "iPhone" }));
    expect(steps()!.getAttribute("aria-label")).toBe("Install Orbit Run");
    expect(steps()!.textContent).toContain("Orbit Run opened in a new tab.");
    expect(steps()!.textContent).toContain("Add to Home Screen");
  });
  it("on Android: Install, or ⋮ then Install app", () => {
    installSteps("Orbit Run", "https://orbit.example.app/?install", true, phone());
    expect(steps()!.textContent).toContain("Install app");
  });
  it("knows each browser: Mac Safari adds to the Dock, Firefox can't install", () => {
    expect(browserKind(phone({ ua: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit Version/17 Safari/605" }))).toBe("ios"); // touch screen: an iPad
    const mac = phone({ ua: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit Version/17 Safari/605" });
    (mac.navigator as { maxTouchPoints: number }).maxTouchPoints = 0;
    expect(browserKind(mac)).toBe("mac-safari");
    expect(browserKind(phone({ ua: "Mozilla/5.0 (Windows NT 10.0; rv:128.0) Gecko/20100101 Firefox/128.0" }))).toBe("firefox");
    expect(browserKind(phone({ ua: "Mozilla/5.0 (Windows NT 10.0) Chrome/130 Safari/537" }))).toBe("desktop");
  });
  it("when the browser blocked the new tab, Open is the main button and opens the site", () => {
    const win = phone(); const open = vi.fn(); (win as unknown as { open: unknown }).open = open;
    installSteps("Orbit Run", "https://orbit.example.app/?install", false, win);
    expect(steps()!.textContent).toContain("Tap Open to go to Orbit Run's site.");
    const b = [...document.querySelectorAll<HTMLButtonElement>(".g-install-steps button")];
    expect(b.map((x) => x.textContent)).toEqual(["Open", "Done"]);
    b[0].click();
    expect(open).toHaveBeenCalledWith("https://orbit.example.app/?install", "_blank", "noopener");
  });
  it("Done and Escape close it, and only one shows at a time", () => {
    const win = phone();
    installSteps("A", "https://a.example", true, win); installSteps("B", "https://b.example", true, win);
    expect(document.querySelectorAll(".g-install-steps")).toHaveLength(1);
    win.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    expect(steps()).toBeNull();
    installSteps("A", "https://a.example", true, win);
    [...document.querySelectorAll<HTMLButtonElement>(".g-install-steps button")].find((x) => x.textContent === "Done")!.click();
    expect(steps()).toBeNull();
  });
});

describe("Installing straight from the store (Web Install API)", () => {
  it("finds the app's install file: its own, or manifest.json beside its page", () => {
    expect(manifestAddress("https://orbit.example.app")).toBe("https://orbit.example.app/manifest.json");
    expect(manifestAddress("https://x.example/apps/orbit/")).toBe("https://x.example/apps/orbit/manifest.json");
    expect(manifestAddress("https://x.example/orbit", "/site.webmanifest")).toBe("https://x.example/site.webmanifest");
    expect(manifestAddress("not a url")).toBe("");
  });
  const orbit = { id: "orbit", name: "Orbit Run", url: "https://orbit.example.app" };
  const withInstall = (result: Promise<unknown>) => {
    const fn = vi.fn(() => result);
    Object.defineProperty(navigator, "install", { value: fn, configurable: true });
    return fn;
  };
  afterEach(() => { delete (navigator as { install?: unknown }).install; vi.restoreAllMocks(); });
  it("where the browser has it, Get installs right there and opens no tab", async () => {
    const fn = withInstall(Promise.resolve({}));
    const open = vi.spyOn(window, "open").mockReturnValue(null);
    getApp(orbit);
    expect(fn).toHaveBeenCalledWith({ manifest: "https://orbit.example.app/manifest.json" });
    await new Promise((r) => setTimeout(r, 0));
    expect(open).not.toHaveBeenCalled();
    expect(document.querySelector(".g-install-steps")).toBeNull();
  });
  it("passes the app's saved install file and id when the store has them", () => {
    const fn = withInstall(Promise.resolve({}));
    vi.spyOn(window, "open").mockReturnValue(null);
    getApp({ ...orbit, id: "orbit5", manifest: "https://orbit.example.app/site.webmanifest", manifestId: "https://orbit.example.app/" });
    expect(fn).toHaveBeenCalledWith({ manifest: "https://orbit.example.app/site.webmanifest", manifestId: "https://orbit.example.app/" });
  });
  it("if the person says no in the browser's box, nothing else opens", async () => {
    withInstall(Promise.reject(Object.assign(new Error("no"), { name: "AbortError" })));
    const open = vi.spyOn(window, "open").mockReturnValue(null);
    getApp({ ...orbit, id: "orbit2" });
    await new Promise((r) => setTimeout(r, 0));
    expect(open).not.toHaveBeenCalled();
  });
  it("if the browser can't use it (no install file there), it falls back to the site and the steps", async () => {
    withInstall(Promise.reject(Object.assign(new Error("bad"), { name: "DataError" })));
    const open = vi.spyOn(window, "open").mockReturnValue(null);
    getApp({ ...orbit, id: "orbit3" });
    await new Promise((r) => setTimeout(r, 0));
    expect(open).toHaveBeenCalledWith("https://orbit.example.app/?install", "_blank");
    expect(document.querySelector(".g-install-steps")).not.toBeNull();
  });
  it("without it, Get opens the site and shows the steps, as before", () => {
    const open = vi.spyOn(window, "open").mockReturnValue(null);
    getApp({ ...orbit, id: "orbit4" });
    expect(open).toHaveBeenCalledWith("https://orbit.example.app/?install", "_blank");
    expect(document.querySelector(".g-install-steps")!.textContent).toContain("Tap Open");
  });
});
