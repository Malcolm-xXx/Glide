// ◈ Built-in icons. Nav picks one automatically from the tab's word:
// Home → house, Profile → person, Apps → grid. Unknown words fall back to the first letter.

const svg = (body: string) =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;

export const icons: Record<string, string> = {
  house: svg('<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9v11h14V9"/><path d="M10 20v-6h4v6"/>'),
  grid: svg('<rect x="4" y="4" width="6" height="6" rx="1.5"/><rect x="14" y="4" width="6" height="6" rx="1.5"/><rect x="4" y="14" width="6" height="6" rx="1.5"/><rect x="14" y="14" width="6" height="6" rx="1.5"/>'),
  person: svg('<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 4-6 8-6s8 2 8 6"/>'),
  search: svg('<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>'),
  heart: svg('<path d="M12 20s-7-4.5-9-9a5 5 0 0 1 9-3 5 5 0 0 1 9 3c-2 4.5-9 9-9 9z"/>'),
  bell: svg('<path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4z"/><path d="M10 21h4"/>'),
  gear: svg('<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1 7 17M17 7l2.1-2.1"/>'),
  cart: svg('<circle cx="9" cy="20" r="1.5"/><circle cx="18" cy="20" r="1.5"/><path d="M3 4h2l2.5 12h11l2-8H6.5"/>'),
  chat: svg('<path d="M4 5h16v11H9l-5 4z"/>'),
  star: svg('<path d="m12 3 2.8 5.8 6.2.9-4.5 4.4 1 6.2L12 17.4 6.5 20.3l1-6.2L3 9.7l6.2-.9z"/>'),
  plus: svg('<path d="M12 5v14M5 12h14"/>'),
  paper: svg('<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 8h8M8 12h8M8 16h5"/>'),
  tray: svg('<path d="M12 3v11"/><path d="m7 9 5 5 5-5"/><path d="M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4"/>'),
  compass: svg('<circle cx="12" cy="12" r="9"/><path d="m15.5 8.5-2 5-5 2 2-5z"/>'),
  menu: svg('<path d="M4 7h16M4 12h16M4 17h16"/>'),
  fold: svg('<path d="m15 6-6 6 6 6"/>'),
  clock: svg('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'),
  people: svg('<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c0-3.5 3-5.5 6.5-5.5s6.5 2 6.5 5.5"/><circle cx="17" cy="9" r="2.5"/><path d="M17 14.5c2.6 0 4.5 1.6 4.5 4.5"/>'),
  check: svg('<path d="M9 6h11M9 12h11M9 18h11"/><path d="m3 6 1.5 1.5L7 5M3 12l1.5 1.5L7 11M3 18l1.5 1.5L7 17"/>'),
  flag: svg('<path d="M5 21V4"/><path d="M5 4h11l-2 4 2 4H5"/>'),
  chart: svg('<path d="M4 20h16"/><path d="M7 16v-5M12 16V7M17 16v-8"/>'),
  megaphone: svg('<path d="M3 10v4h4l7 4V6l-7 4H3z"/><path d="M17.5 9a4 4 0 0 1 0 6"/><path d="M7.5 14.5 9 19h2.5l-1.2-4"/>'),
  calendar: svg('<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>'),
  book: svg('<path d="M12 6.5C10 5 7 4.5 3.5 5v13.5C7 18 10 18.5 12 20c2-1.5 5-2 8.5-1.5V5C17 4.5 14 5 12 6.5z"/><path d="M12 6.5V20"/>'),
  globe: svg('<circle cx="12" cy="12" r="9"/><path d="M3 12h18"/><path d="M12 3c2.5 2.6 3.8 5.6 3.8 9s-1.3 6.4-3.8 9c-2.5-2.6-3.8-5.6-3.8-9S9.5 5.6 12 3Z"/>'),
};

// Plain words people write in a Nav, mapped to an icon.
const words: Record<string, string> = {
  home: "house", start: "house", main: "house",
  apps: "grid", browse: "grid", store: "grid",
  discover: "compass", explore: "compass",
  today: "paper", news: "paper", stories: "paper",
  "my apps": "tray", installed: "tray", downloads: "tray", library: "tray",
  profile: "person", me: "person", account: "person", you: "person",
  search: "search", find: "search",
  saved: "heart", likes: "heart", favorites: "heart", favourites: "heart",
  alerts: "bell", notifications: "bell", inbox: "bell",
  settings: "gear", options: "gear",
  cart: "cart", basket: "cart", shop: "cart", orders: "cart",
  chat: "chat", messages: "chat",
  top: "star", featured: "star", ratings: "star", reviews: "star", stars: "star",
  new: "plus", add: "plus", create: "plus",
  calendar: "calendar", events: "calendar", schedule: "calendar",
  ads: "megaphone", adverts: "megaphone", promoted: "megaphone", promotions: "megaphone", campaigns: "megaphone", marketing: "megaphone", announcements: "megaphone",
  history: "clock", recent: "clock", activity: "clock", log: "clock",
  overview: "chart", dashboard: "chart", stats: "chart", insights: "chart",
  team: "people", people: "people", users: "people", builders: "people", creators: "people", makers: "people", customers: "people", members: "people", friends: "people", contacts: "people",
  reported: "flag", flagged: "flag", flags: "flag", reports: "chart", complaints: "flag",
  learn: "book", docs: "book", guide: "book", guides: "book", lessons: "book", tutorials: "book", help: "book",
  website: "globe", site: "globe", web: "globe", blog: "globe", pages: "globe", world: "globe", language: "globe",
  queue: "check", review: "check", tasks: "check", "to do": "check", todo: "check",
};

/** Pick an icon for a Nav word. Returns SVG markup, or the first letter if nothing matches. */
export function iconFor(word: string): { kind: "icon" | "letter"; html: string } {
  const key = words[word.trim().toLowerCase()];
  if (key && icons[key]) return { kind: "icon", html: icons[key] };
  const letter = word.trim().charAt(0).toUpperCase() || "?";
  return { kind: "letter", html: `<span class="g-nav-letter" style="font-weight:700;font-size:18px" aria-hidden="true">${letter}</span>` };
}
