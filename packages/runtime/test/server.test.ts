// @vitest-environment jsdom
// server: "https://…": the app's data lives on a server of your own. These run against the example server in examples/own-server.
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { join } from "node:path";
import { compile } from "@glide-dev/flash";
import { buildProject } from "../../cli/src/project";
import * as $ from "../src/index";
// @ts-expect-error a plain JavaScript file, for people to copy
import { practiceServer } from "../../../examples/own-server/server.mjs";

const problems = (src: string) => compile(src).problems.map((p) => `${p.level}: ${p.message}`);
let code = "", server: any, home = "";
beforeAll(async () => {
  server = practiceServer({ tell: (_: string, c: string) => { code = c; } });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  home = `http://localhost:${server.address().port}`;
});
afterAll(() => { server.close(); });
const until = async (is: () => boolean) => { for (let i = 0; i < 200 && !is(); i++) await new Promise((r) => setTimeout(r, 10)); expect(is()).toBe(true); };

describe("A server of your own", () => {
  it("reads, signs in, adds, changes and deletes, all with the usual words", async () => {
    const r = compile(`server: "${home}"
notes is Data("notes")
why is ""
Screen(Home)
  Input(email)
  Input(pin)
  Button("Send") → sendCode[email] then: why is "Code sent"
  Button("In") → signIn[pin]
  Button("Out") → signOut
  Button("Add") → Add("notes", text: "Water the plants") catch: why is "no"
  Text(why)
  Text("Hello " me.email) if signedIn
  List(each n in notes)
    Card
      Text(n.text)
      Text("done") if n.done
      Button("Tick") → Change("notes", n.id, done: true)
      Button("Bin") → Delete("notes", n.id)`);
    expect(r.code, r.problems.map((p) => p.message).join("\n")).toBeTruthy();
    const phone = document.createElement("div");
    document.body.replaceChildren(phone);
    $.start(phone, new Function("$", r.code!)($));
    const tap = (words: string, last = false) => { const all = [...phone.querySelectorAll<HTMLElement>(".g-button")].filter((b) => b.textContent === words); all[last ? all.length - 1 : 0]!.click(); };
    const type = (n: number, v: string) => { const i = phone.querySelectorAll("input")[n]!; i.value = v; i.dispatchEvent(new Event("input", { bubbles: true })); };
    await until(() => phone.textContent!.includes("Buy milk"));
    tap("Add");
    await until(() => phone.textContent!.includes("no"));
    type(0, "ada@example.com"); tap("Send");
    await until(() => phone.textContent!.includes("Code sent")); // the reply is in, so the app knows whose code it is
    type(1, code); tap("In");
    await until(() => phone.textContent!.includes("Hello ada@example.com"));
    tap("Add");
    await until(() => phone.textContent!.includes("Water the plants"));
    tap("Tick", true);
    await until(() => phone.textContent!.includes("done"));
    tap("Bin", true);
    await until(() => !phone.textContent!.includes("Water the plants"));
    tap("Out");
    await until(() => !phone.textContent!.includes("Hello"));
  });
  it("a sign-in never goes to another address", async () => {
    await $.sendCode(home, "", "ada@example.com");
    await $.signIn(home, "", code);
    const seen: string[] = [];
    $.setFetch(async (_url, init) => { seen.push(JSON.stringify(init?.headers)); return []; });
    await $.addRow("https://other.example", "", "notes", { text: "x" }).catch(() => {});
    expect(seen[0]).not.toContain("Bearer");
    expect($.signedIn()).toBe(false);
  });
  it("the example keeps a diary private, and a sign-in that has ended has to start again", async () => {
    const send = async (method: string, path: string, body?: unknown, token = "") => { const r = await fetch(`${home}/${path}`, { method, headers: token ? { Authorization: `Bearer ${token}` } : {}, body: body ? JSON.stringify(body) : undefined }); return { status: r.status, said: await r.json() as any }; };
    const enter = async (email: string) => { await send("POST", "sendCode", { email }); return (await send("POST", "signIn", { email, code })).said.token as string; };
    const ada = await enter("ada@example.com"), ben = await enter("ben@example.com");
    await send("POST", "diary", { text: "Ada's secret", by: "ben@example.com" }, ada);
    const [note] = (await send("GET", "diary", undefined, ada)).said;
    expect([note.text, note.by]).toEqual(["Ada's secret", "ada@example.com"]);
    expect((await send("GET", "diary", undefined, ben)).said).toEqual([]);
    expect((await send("GET", "diary")).said).toEqual([]);
    expect((await send("PATCH", `diary/${note.id}`, { text: "x" }, ben)).status).toBe(403);
    expect((await send("DELETE", `diary/${note.id}`, undefined, ben)).status).toBe(403);
    await send("PATCH", `diary/${note.id}`, { by: "ben@example.com" }, ada);
    expect((await send("GET", "diary", undefined, ben)).said).toEqual([]);
    await send("POST", "signOut", {}, ada);
    expect((await send("GET", "diary", undefined, ada)).status).toBe(401);
  });
  it("the example app has no mistakes in it", () => {
    const at = join(__dirname, "../../../examples/own-server/app");
    expect(buildProject(at).problems.map((p) => p.message)).toEqual([expect.stringContaining("your own computer")]);
  });
  it("a server that sends every row still gets them sorted and picked", async () => {
    $.setFetch(async () => [{ id: 1, n: 2, on: true }, { id: 2, n: 10, on: true }, { id: 3, n: 5, on: false }, { id: 4, on: true }]);
    const d = $.table<any[]>("https://api.example.com", "", "things", { where: "on", sort: "n", desc: true, first: "2" });
    await until(() => !d.loading());
    expect(d()!.map((r) => r.id)).toEqual([2, 1]);
    $.setFetch(async () => ({ hello: 1 }));
    const bad = $.table("https://api.example.com", "", "things");
    await until(() => !bad.loading());
    expect(bad.failed()).toContain("didn't send a list for things");
  });
  it("a Supabase address works just as Supabase's Copy button gives it", () => {
    for (const end of ["", "/", "/rest/v1", "/rest/v1/"]) {
      const { code } = compile(`supabase: "https://abcd.supabase.co${end}"\nsupabaseKey: "sb_publishable_x"\nnotes is Data("notes")\nScreen(Home)\n  Text(notes.count)`);
      expect(code).toContain('"https://abcd.supabase.co", "sb_publishable_x"');
      expect(code).toContain('"supabase":"https://abcd.supabase.co"'); // where an email's sign-in link is finished
    }
  });
  it("the settings are checked in plain words", () => {
    const page = '\nScreen(Home)\n  Text("a")';
    expect(problems(`server: "https://api.example.com/v1"${page}`)).toEqual([]);
    expect(problems(`server: "http://localhost:3000"${page}`)[0]).toContain("warning: Line 1: This server is on your own computer");
    for (const bad of ["http://api.example.com", "api.example.com", "https://me:pw@x.com", "http://localhost.evil.com"]) expect(problems(`server: "${bad}"${page}`)[0]).toContain("starting with https://");
    expect(problems(`server: "https://a.com"\nsupabase: "https://b.supabase.co"${page}`)[0]).toContain("Use supabase: or server:, not both");
    expect(problems('server: "https://a.com"\nScreen(Home)\n  Upload(pic, to: "pics")')[0]).toContain("Upload works with Supabase for now");
  });
});

describe("Plugin settings: needs:", () => {
  const plug = 'Action(Hail, from: "plugins/hail/hail.js", needs: hailKey, hailName)\n';
  const page = 'Screen(Home)\n  Button("Go") → Hail("Ada", loud: true)';
  it("are set in app.glide and handed to the plugin", async () => {
    const r = compile(`${plug}hailKey: "pk_1"\nhailName: "Shop"\n${page}`);
    expect(r.problems).toEqual([]);
    let got: unknown[] = [];
    $.addAction("Hail", (...given: unknown[]) => { got = given; });
    const phone = document.createElement("div");
    document.body.replaceChildren(phone);
    $.start(phone, new Function("$", r.code!)($));
    phone.querySelector<HTMLElement>(".g-button")!.click();
    expect(got).toEqual(["Ada", { hailKey: "pk_1", hailName: "Shop", loud: true }]);
  });
  it("say what's missing, and refuse a secret key", () => {
    expect(problems(plug + 'hailKey: "pk_1"\n' + page)[0]).toContain("The Hail plugin needs hailName:. Add it to app.glide");
    expect(problems(plug + 'hailKey: "sk_live_abc"\nhailName: "Shop"\n' + page)[0]).toContain("This looks like a secret key");
    expect(problems(`Action(Hail, from: "a.js", needs: "key")\n${page}`)[0]).toContain("like needs: mapKey");
  });
});
