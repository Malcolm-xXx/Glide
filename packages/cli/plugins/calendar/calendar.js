// The Calendar plugin for Glide. → Calendar("Party", on: "31 December", at: "9pm", place: "Lagos")
// makes a small event file (.ics), which every phone and computer calendar can open.
const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const two = (n) => String(n).padStart(2, "0");
const day = (d) => `${d.getFullYear()}${two(d.getMonth() + 1)}${two(d.getDate())}`;
const clock = (d) => `${day(d)}T${two(d.getHours())}${two(d.getMinutes())}00`;
const safe = (s) => String(s).replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n|\r/g, "\\n");

/** A real day, or nothing: 31 February isn't one. */
const real = (y, m, d) => { const t = new Date(y, m, d); return t.getMonth() === m && t.getDate() === d ? t : null; };
function readDay(on, now) {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const words = String(on ?? "").trim().toLowerCase();
  if (!words || words === "today") return today;
  if (words === "tomorrow") return new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  let m = /^(\d{4})-(\d{1,2})-(\d{1,2})(?:$|t|\s)/.exec(words);
  if (m) return real(+m[1], m[2] - 1, +m[3]);
  m = /^(\d{1,2})(?:st|nd|rd|th)?\s+([a-z]+)\.?,?(?:\s+(\d{4}))?$/.exec(words);
  if (!m) { m = /^([a-z]+)\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?(?:\s+(\d{4}))?$/.exec(words); if (m) m = [m[0], m[2], m[1], m[3]]; }
  const month = m && m[2].length >= 3 ? MONTHS.indexOf(m[2].slice(0, 3)) : -1;
  if (month < 0) return null;
  if (m[3]) return real(+m[3], month, +m[1]);
  const next = real(now.getFullYear(), month, +m[1]); // no year: the next time that day comes
  return next && next >= today ? next : real(now.getFullYear() + 1, month, +m[1]);
}
function readTime(at) {
  const m = /^\s*(\d{1,2})(?::(\d{2}))?(?::\d{2})?\s*(am|pm)?\s*$/i.exec(String(at));
  if (!m) return null;
  let h = +m[1]; const min = +(m[2] ?? 0), half = m[3]?.toLowerCase();
  if (min > 59 || h > (half ? 12 : 23) || (half && h === 0)) return null;
  if (half) h = (h % 12) + (half === "pm" ? 12 : 0);
  return [h, min];
}

/** The event file's words. */
export function eventFile(name, { on, at, place } = {}, now = new Date()) {
  const start = readDay(on, now);
  if (!start) throw new Error(`I can't read the day "${on}". Write it like "31 December" or "2026-12-31".`);
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Glide//Calendar//EN", "BEGIN:VEVENT",
    `UID:${now.getTime()}-${Math.random().toString(36).slice(2)}@glide`, `DTSTAMP:${now.toISOString().replace(/[-:]|\.\d+/g, "")}`];
  if (at === undefined || at === null || at === "") {
    lines.push(`DTSTART;VALUE=DATE:${day(start)}`, `DTEND;VALUE=DATE:${day(new Date(start.getFullYear(), start.getMonth(), start.getDate() + 1))}`);
  } else {
    const time = readTime(at);
    if (!time) throw new Error(`I can't read the time "${at}". Write it like "9pm" or "21:30".`);
    start.setHours(time[0], time[1]);
    const end = new Date(start); end.setHours(end.getHours() + 1);
    lines.push(`DTSTART:${clock(start)}`, `DTEND:${clock(end)}`);
  }
  lines.push(`SUMMARY:${safe(name)}`);
  if (place) lines.push(`LOCATION:${safe(place)}`);
  lines.push("END:VEVENT", "END:VCALENDAR");
  // Long lines are folded: the rest goes on the next line, after a space
  return lines.map((l) => (l.match(/.{1,60}/gu) ?? [""]).join("\r\n ")).join("\r\n") + "\r\n";
}

export default function calendar(name = "", details = {}) {
  if (name && typeof name === "object") { details = name; name = ""; }
  const called = String(name ?? "").trim() || "Event";
  const url = URL.createObjectURL(new Blob([eventFile(called, details)], { type: "text/calendar;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = `${called.replace(/[^\p{L}\p{N} _-]+/gu, "").trim().slice(0, 60) || "event"}.ics`;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
  return "Open the event file to add it to your calendar";
}
