// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { compile } from "@glide-dev/flash";
import * as $ from "../src/index";

function run(src: string) {
  const r = compile(src);
  if (!r.code) throw new Error(r.problems.map((p) => p.message).join("\n"));
  const phone = document.createElement("div");
  document.body.replaceChildren(phone);
  $.start(phone, new Function("$", r.code)($));
  return phone;
}
const tick = () => new Promise((r) => setTimeout(r, 0));
afterEach(() => { delete (window as { Notification?: unknown }).Notification; });

describe("Notify", () => {
  it("→ Notify(\"Water\", \"Time for a glass\") sends a notification once the phone allows it", async () => {
    const sent: unknown[] = [];
    const N = vi.fn(function (this: unknown, title: string, o: { body: string }) { sent.push([title, o.body]); }) as unknown as typeof Notification;
    Object.assign(N, { permission: "default", requestPermission: vi.fn(async () => "granted") });
    (window as { Notification?: unknown }).Notification = N;
    const phone = run('Button("Remind me") → Notify("Water", "Time for a glass")');
    phone.querySelector<HTMLElement>(".g-button")!.click();
    await tick(); await tick();
    expect(sent).toEqual([["Water", "Time for a glass"]]);
  });
  it("shows the words as a Toast when the phone can't or won't show notifications", async () => {
    const phone = run('Button("Remind me") → Notify("Water", "Time for a glass")');
    phone.querySelector<HTMLElement>(".g-button")!.click();
    await tick();
    expect(document.querySelector(".g-toast")?.textContent).toBe("Water: Time for a glass");
  });
  it("goes after →, and needs a title", () => {
    expect(compile('Notify("Water")').problems.some((p) => p.message.includes("goes after →"))).toBe(true);
    expect(compile('Button("Hi") → Notify()').problems.some((p) => p.message.includes("needs at least a title"))).toBe(true);
  });
});

describe("Notify later", () => {
  const memory = new Map<string, string>();
  beforeEach(() => { memory.clear(); vi.stubGlobal("localStorage", { getItem: (k: string) => memory.get(k) ?? null, setItem: (k: string, v: string) => memory.set(k, v) }); });
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });
  it('in: "30 minutes" keeps a reminder and sends it on time', async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });
    const sent: string[] = [];
    (window as { Notification?: unknown }).Notification = Object.assign(function (t: string) { sent.push(t); }, { permission: "granted", requestPermission: async () => "granted" });
    const phone = run('Button("Remind me") → Notify("Water", "Time for a glass", in: "30 minutes")');
    phone.querySelector<HTMLElement>(".g-button")!.click();
    await vi.advanceTimersByTimeAsync(0);
    expect(document.body.textContent).toContain("Reminder set for");
    expect(JSON.parse(localStorage.getItem("glide-reminders")!)).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(29 * 60e3);
    expect(sent).toEqual([]);
    await vi.advanceTimersByTimeAsync(60e3 + 10);
    expect(sent).toEqual(["Water"]);
    expect(JSON.parse(localStorage.getItem("glide-reminders")!)).toHaveLength(0);
  });
  it("a reminder that came due while the app was closed shows when it opens", async () => {
    const sent: string[] = [];
    (window as { Notification?: unknown }).Notification = Object.assign(function (t: string) { sent.push(t); }, { permission: "granted", requestPermission: async () => "granted" });
    localStorage.setItem("glide-reminders", JSON.stringify([{ title: "Stretch", words: "", when: Date.now() - 1000 }]));
    run('Text("Hi")');
    await new Promise((r) => setTimeout(r, 5));
    expect(sent).toEqual(["Stretch"]);
  });
  it("reads waits and clock times", () => {
    expect($.waitFor("30 minutes")).toBe(30 * 60e3);
    expect($.waitFor("2 hours")).toBe(2 * 36e5);
    expect($.waitFor("soon")).toBeUndefined();
    const morning = new Date(2026, 11, 9, 8, 0);
    expect($.nextTime("9:00", morning)!.getHours()).toBe(9);
    expect($.nextTime("9pm", morning)!.getHours()).toBe(21);
    expect($.nextTime("7:30", morning)!.getDate()).toBe(10);
    expect($.nextTime("25:00", morning)).toBeUndefined();
  });
  it("explains a wait or time it can't read", () => {
    const say = (src: string) => compile(src).problems.map((p) => p.message).join("\n");
    expect(say('Button("Hi") → Notify("Water", in: "soon")')).toContain("isn't a wait Glide knows");
    expect(say('Button("Hi") → Notify("Water", at: "noonish")')).toContain("isn't a time Glide knows");
    expect(say('Button("Hi") → Notify("Water", every: "day")')).toContain(`doesn't take "every:"`);
    expect(say('Button("Hi") → Notify("Water", in: "1 hour", at: "9:00")')).toContain("not both");
    expect(compile('Button("Hi") → Notify("Water", at: "9:30 pm")').problems.filter((p) => p.level === "error")).toEqual([]);
  });
});
