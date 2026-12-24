// The Print plugin for Glide. → Print opens the phone's or computer's own print box, where people can
// also choose Save as PDF. While it prints, the page is white and leaves out what paper can't use.
const PAPER = `@media print {
  :root, body, #app, #app * { color: #111 !important; text-shadow: none !important; }
  html, body, #app, .g-screen { background: #fff !important; min-height: 0 !important; }
  body::before, body::after, #app::before, #app::after, .g-screen::before, .g-screen::after { display: none !important; }
  .g-nav, .g-button, .g-copy-button, .g-toast, .g-install { display: none !important; }
  .g-screen { padding: 0 !important; }
  .g-card { background: #fff !important; border: 1px solid #ccc !important; box-shadow: none !important; -webkit-backdrop-filter: none !important; backdrop-filter: none !important; break-inside: avoid; }
  .g-card.g-clear { border: 0 !important; }
  #app * { animation: none !important; transition: none !important; opacity: 1 !important; }
}`;

export default function print() {
  if (typeof window.print !== "function") throw new Error("This browser can't print.");
  const paper = document.createElement("style");
  paper.textContent = PAPER;
  document.head.append(paper);
  // Phones carry on before the print box has closed, so the paper look goes when the browser says it's done
  window.addEventListener("afterprint", () => paper.remove(), { once: true });
  window.print();
}
