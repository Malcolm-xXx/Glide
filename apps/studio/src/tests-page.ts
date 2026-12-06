// Sandbox's Tests page: the results of the last `npm test` run, as a green/red list,
// plus a live check that runs Flash on the sample screens right here in the browser.

import { parse } from "@glide-dev/flash";
import { samples } from "./code";

interface Assertion { ancestorTitles: string[]; title: string; status: string; duration?: number }
interface Results { numTotalTests: number; numPassedTests: number; numFailedTests: number; startTime: number; testResults: { name: string; assertionResults: Assertion[] }[] }

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

export async function mountTests() {
  const live = document.getElementById("tests-live")!;
  const rows = Object.entries(samples).map(([name, src]) => {
    const t0 = performance.now();
    const r = parse(src);
    const ms = (performance.now() - t0).toFixed(1);
    const pass = r.errors.length === 0;
    return `<li class="${pass ? "pass" : "fail"}"><b>${pass ? "✓" : "✗"}</b><span>The ${esc(name)} sample reads with no mistakes</span><small>${ms} ms</small></li>`;
  });
  const broken = parse('Card(\n  Title("Hi")\n');
  const msgOk = broken.errors[0]?.message === "Line 1: This Card( on line 1 is never closed. Add a ) to finish it.";
  rows.push(`<li class="${msgOk ? "pass" : "fail"}"><b>${msgOk ? "✓" : "✗"}</b><span>An unclosed Card( is explained in plain English</span><small>${esc(broken.errors[0]?.message ?? "")}</small></li>`);
  live.innerHTML = rows.join("");

  const box = document.getElementById("tests-run")!;
  const sum = document.getElementById("tests-summary")!;
  let data: Results;
  try {
    const res = await fetch(`/test-results.json?t=${Date.now()}`);
    if (!res.ok) throw new Error();
    data = await res.json();
  } catch {
    sum.textContent = "No test run yet. Run npm test in the terminal, then come back.";
    return;
  }
  const when = new Date(data.startTime).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  sum.className = `tests-summary ${data.numFailedTests ? "bad" : "ok"}`;
  sum.textContent = `${data.numPassedTests} of ${data.numTotalTests} passed${data.numFailedTests ? ` · ${data.numFailedTests} failed` : ""} · last npm test run at ${when}`;

  // group: file → describe block → tests
  const html = data.testResults
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((file) => {
      const short = file.name.replace(/^.*\/packages\//, "packages/");
      const groups = new Map<string, Assertion[]>();
      for (const a of file.assertionResults) {
        const g = a.ancestorTitles.join(" › ") || "Tests";
        groups.set(g, [...(groups.get(g) ?? []), a]);
      }
      const inner = [...groups].map(([g, list]) => {
        const fails = list.filter((a) => a.status !== "passed").length;
        return `<details${fails ? " open" : ""}><summary><span class="dot ${fails ? "fail" : "pass"}"></span>${esc(g)}<small>${list.length - fails}/${list.length}</small></summary><ul>${list
          .map((a) => `<li class="${a.status === "passed" ? "pass" : "fail"}"><b>${a.status === "passed" ? "✓" : "✗"}</b><span>${esc(a.title)}</span></li>`)
          .join("")}</ul></details>`;
      }).join("");
      return `<section class="test-file"><h3>${esc(short)}</h3>${inner}</section>`;
    })
    .join("");
  box.innerHTML = html;
}
