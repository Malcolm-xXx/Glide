// @vitest-environment jsdom
// The page first: a screen asks for its own lists, and the rest follow once it's ready.
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { compile } from "@glide-dev/flash";
import * as $ from "../src/index";

const APP = `pets is Data("pets.json")
extra is Data("extra.json")
words is Data("words", by: id)
Screen(Home)
  List(each p in pets)
    Text(p.name)
  Button("More") → /more
Screen(More)
  List(each e in extra)
    Text(e.name)
  Button("Back") → back`;

let asked: string[], answer: Record<string, (v: unknown) => void>;
function open(src: string) {
  const phone = document.createElement("div");
  document.body.replaceChildren(phone);
  $.start(phone, new Function("$", compile(`supabase: "https://x.supabase.co"\nsupabaseKey: "k"\n${src}`).code!)($));
  return phone;
}
beforeEach(() => {
  vi.useFakeTimers();
  history.replaceState(null, "", "/");
  asked = []; answer = {};
  $.setFetch((url) => new Promise((ok) => { const name = url.split("?")[0]!.split("/").pop()!; asked.push(name); answer[name] = ok; }));
});
afterEach(async () => { await vi.advanceTimersByTimeAsync(20_000); for (const ok of Object.values(answer)) ok([]); await vi.advanceTimersByTimeAsync(1000); vi.useRealTimers(); });

describe("the page first", () => {
  it("asks only for the list on the screen, then the others once it has arrived", async () => {
    const phone = open(APP);
    await vi.advanceTimersByTimeAsync(3000);
    expect(asked).toEqual(["pets.json"]);
    answer["pets.json"]!([{ name: "Rex" }]);
    await vi.advanceTimersByTimeAsync(1100);
    expect(phone.textContent).toContain("Rex");
    expect(asked.sort()).toEqual(["extra.json", "pets.json", "words"]);
  });
  it("opening another screen asks for its list straight away, once, and keeps it when the screen closes", async () => {
    const phone = open(APP);
    (phone.querySelector(".g-button") as HTMLElement).click();
    expect(asked).toEqual(["pets.json", "extra.json"]);
    (phone.querySelector(".g-button") as HTMLElement).click(); // Back, before it has arrived
    answer["extra.json"]!([{ name: "Ball" }]); answer["pets.json"]!([{ name: "Rex" }]);
    await vi.advanceTimersByTimeAsync(1100);
    (phone.querySelector(".g-button") as HTMLElement).click();
    expect(phone.textContent).toContain("Ball");
    expect(asked.filter((a) => a === "extra.json")).toHaveLength(1);
  });
  it("whenReady waits for the page's lists, but not for ever", async () => {
    const save = vi.fn();
    open(APP);
    $.whenReady(save);
    await vi.advanceTimersByTimeAsync(5000);
    expect(save).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync($.patience.most);
    expect(save).toHaveBeenCalledTimes(1);
  });
  it("whenReady is quick in an app with no lists", async () => {
    const save = vi.fn();
    open('Screen(Home)\n  Text("Hi")');
    $.whenReady(save);
    await vi.advanceTimersByTimeAsync(600);
    expect(save).toHaveBeenCalledTimes(1);
  });
});
