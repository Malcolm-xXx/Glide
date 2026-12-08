// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from "vitest";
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
