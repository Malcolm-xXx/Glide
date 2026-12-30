// @vitest-environment jsdom
// The sign-in link in the email: whose link it is decides whether this device signs in quietly or asks first.
import { it, expect, vi } from "vitest";
import { compile } from "@glide-dev/flash";
vi.hoisted(() => {
  const kept = new Map<string, string>();
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: {
    getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) } });
});
import * as $ from "../src/index";

it("a sign-in link signs in quietly only for the email asked for on this device; any other asks first", async () => {
  vi.stubGlobal("confirm", vi.fn(() => false));
  const code = compile('supabase: "https://abc.supabase.co"\nsupabaseKey: "sb_publishable_x"\nScreen(Home)\n  Text("Hi " me.email) if signedIn\n  Text("out") if not signedIn').code!;
  const open = async (email: string, say = false) => {
    vi.mocked(confirm).mockClear().mockReturnValue(say);
    $.setFetch(async (url) => (url.endsWith("/auth/v1/user") ? { id: email, email } : []));
    const host = document.createElement("div"); host.id = "app"; document.body.replaceChildren(host);
    history.replaceState(null, "", "/#access_token=abc&refresh_token=r&expires_in=3600");
    const app = $.start(host, new Function("$", code)($));
    await new Promise((r) => setTimeout(r, 0));
    const got = [host.querySelector(".g-text")!.textContent, vi.mocked(confirm).mock.calls.length];
    app.stop(); return got;
  };
  expect(await open("stranger@example.com")).toEqual(["out", 1]);
  $.setFetch(async () => ({})); await $.sendCode("https://abc.supabase.co", "k", "Kim@example.com");
  expect(await open("stranger@example.com")).toEqual(["out", 1]);          // asked, but not for this one
  expect(await open("kim@example.com")).toEqual(["Hi kim@example.com", 0]); // the one asked for
  expect(await open("stranger@example.com")).toEqual(["Hi kim@example.com", 1]); // never swapped quietly
  expect(await open("other@example.com", true)).toEqual(["Hi other@example.com", 1]); // another browser: yes signs in
  $.setFetch(async () => ({})); await $.signOut("https://abc.supabase.co", "k");
  vi.unstubAllGlobals();
});
