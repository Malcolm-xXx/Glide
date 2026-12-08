// The Confetti plugin for Glide. → Confetti throws about 120 pieces of paper from the top of
// the screen; they flutter down and are gone in under three seconds. Nothing is kept afterwards.
const COLORS = ["#00C9A7", "#4D8DFF", "#9B6BFF", "#FF7A59", "#FFC247", "#FF5FA2"];

export default function confetti() {
  if (typeof window === "undefined" || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
  const canvas = document.createElement("canvas");
  canvas.setAttribute("aria-hidden", "true");
  Object.assign(canvas.style, { position: "fixed", inset: "0", width: "100%", height: "100%", pointerEvents: "none", zIndex: "9999" });
  document.body.append(canvas);
  const ctx = canvas.getContext("2d");
  if (!ctx) { canvas.remove(); return; }
  const scale = window.devicePixelRatio || 1;
  const w = (canvas.width = innerWidth * scale), h = (canvas.height = innerHeight * scale);
  const pieces = Array.from({ length: 120 }, () => ({
    x: w * (0.15 + Math.random() * 0.7), y: -20 * scale - Math.random() * h * 0.2,
    vx: (Math.random() - 0.5) * 7 * scale, vy: (2 + Math.random() * 4) * scale,
    size: (6 + Math.random() * 6) * scale, turn: Math.random() * Math.PI, spin: (Math.random() - 0.5) * 0.3,
    color: COLORS[Math.floor(Math.random() * COLORS.length)],
  }));
  const start = performance.now();
  return new Promise((done) => {
    const frame = (now) => {
      const t = now - start;
      ctx.clearRect(0, 0, w, h);
      ctx.globalAlpha = t > 2200 ? Math.max(0, 1 - (t - 2200) / 500) : 1;
      for (const p of pieces) {
        p.vy += 0.12 * scale; p.vx *= 0.99; p.x += p.vx; p.y += p.vy; p.turn += p.spin;
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.turn);
        ctx.fillStyle = p.color; ctx.fillRect(-p.size / 2, -p.size / 4, p.size, (p.size / 2) * Math.abs(Math.cos(p.turn * 2)) + 1);
        ctx.restore();
      }
      if (t < 2700) requestAnimationFrame(frame); else { canvas.remove(); done(); }
    };
    requestAnimationFrame(frame);
  });
}
