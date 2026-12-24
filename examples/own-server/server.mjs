// A small server for a Glide app, to learn from. No installs: node server.mjs
// It answers everything Glide asks for, and keeps the rows in memory, so they go when it stops.
// Before real people use it: keep rows in a database, email the codes, and serve it over https.
import { createServer } from "node:http";
import { randomBytes, randomInt } from "node:crypto";
import { pathToFileURL } from "node:url";

/** tell: where a sign-in code goes. Here it's printed; a real server emails it. */
export function practiceServer({ app = "*", tell = (email, code) => console.log(`The code for ${email} is ${code}`) } = {}) {
  const tables = { notes: [{ id: "1", text: "Buy milk", done: false }], diary: [] }; // only the tables listed here exist
  const onlyMine = new Set(["diary"]); // in these, people only ever get their own rows
  const codes = new Map(), people = new Map(); // email → its code, and token → who it is

  return createServer(async (req, res) => {
    const answer = (status, body) => {
      res.writeHead(status, {
        "Content-Type": "application/json",
        // Browsers only let your app in if the server says so. Put your app's own address here, not *.
        "Access-Control-Allow-Origin": app,
        "Access-Control-Allow-Headers": "Authorization, Content-Type",
        "Access-Control-Allow-Methods": "GET, POST, PUT, PATCH, DELETE",
      });
      res.end(body === undefined ? "" : JSON.stringify(body));
    };
    try {
      if (req.method === "OPTIONS") return answer(204); // the browser asking first
      const [name, id] = new URL(req.url, "http://localhost").pathname.slice(1).split("/").map(decodeURIComponent);
      let text = "";
      for await (const bit of req) { text += bit; if (text.length > 100_000) return answer(413, { error: "That's too much to send at once." }); }
      const sent = text ? JSON.parse(text) : {};
      const token = (req.headers.authorization ?? "").replace("Bearer ", "");
      const me = people.get(token);

      // Signing in with a code
      if (req.method === "POST" && name === "sendCode") {
        const code = String(randomInt(100000, 1000000));
        codes.set(sent.email, { code, until: Date.now() + 10 * 60_000, tries: 0 });
        tell(sent.email, code);
        return answer(200, {});
      }
      if (req.method === "POST" && name === "signIn") {
        const c = codes.get(sent.email);
        if (!c || Date.now() > c.until || ++c.tries > 5 || c.code !== sent.code) return answer(403, { error: "That code didn't work. Ask for a new one." });
        codes.delete(sent.email); // each code works once
        const mine = randomBytes(32).toString("hex"), user = { id: sent.email, email: sent.email };
        people.set(mine, user);
        return answer(200, { token: mine, user });
      }
      if (req.method === "POST" && name === "signOut") { people.delete(token); return answer(200, {}); }

      // Someone whose sign-in has ended has to sign in again
      if (token && !me) return answer(401, { error: "Sign in again to carry on." });

      // Rows: anyone can read (but not the onlyMine tables), and only people who are signed in can change things. The server decides this, never the app.
      if (!Object.hasOwn(tables, name)) return answer(404, { error: `There's no ${name} here.` });
      const rows = tables[name];
      if (req.method === "GET") return answer(200, onlyMine.has(name) ? rows.filter((r) => me && r.by === me.id) : rows);
      if (!me) return answer(401, { error: "Sign in first, then try again." });
      if (req.method === "POST") { rows.push({ ...sent, id: randomBytes(8).toString("hex"), by: me.id }); return answer(201, {}); }
      if (req.method === "PUT") { // Save: one row for each person
        const at = rows.findIndex((r) => r.by === me.id);
        if (at < 0) rows.push({ ...sent, id: randomBytes(8).toString("hex"), by: me.id }); else rows[at] = { ...rows[at], ...sent, id: rows[at].id, by: me.id };
        return answer(200, {});
      }
      const at = rows.findIndex((r) => r.id === id);
      if (at < 0) return answer(404, { error: "That isn't there any more." });
      if (rows[at].by && rows[at].by !== me.id) return answer(403, { error: "That one isn't yours." });
      if (req.method === "PATCH") { rows[at] = { ...rows[at], ...sent, id, by: rows[at].by }; return answer(200, {}); }
      if (req.method === "DELETE") { rows.splice(at, 1); return answer(200, {}); }
      answer(405, { error: "I don't know how to do that." });
    } catch { answer(400, { error: "I couldn't read that." }); }
  });
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  practiceServer().listen(3000, "127.0.0.1", () => console.log('Ready. Put server: "http://localhost:3000" in app.glide.'));
}
