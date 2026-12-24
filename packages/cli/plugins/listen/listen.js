// The Listen plugin for Glide. → note is Listen shows a Listening button, and gives back what was
// said as words. Tapping the button finishes early. The browser does the listening; nothing is kept.
const WHY = {
  "not-allowed": "This app isn't allowed to use the microphone. You can turn that on in your browser's settings.",
  "service-not-allowed": "This browser can't turn speech into words here. Try Chrome or Safari.",
  "no-speech": "I didn't hear anything. Try again, a little closer.",
  "audio-capture": "I can't find a microphone.",
  network: "Listening needs the internet. Check your connection and try again.",
};
let busy = null;

export default function listen() {
  if (busy) { busy.stop(); return; } // tapped again while listening: that's enough
  const Ears = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!Ears) throw new Error("This browser can't turn speech into words yet. Try Chrome or Safari.");
  return new Promise((done, fail) => {
    const ears = new Ears();
    let words = "", wrong = "";
    ears.lang = document.documentElement.lang || navigator.language;
    ears.interimResults = true;
    const pill = document.createElement("button");
    pill.type = "button";
    pill.textContent = "Listening… tap when you're done";
    Object.assign(pill.style, {
      position: "fixed", left: "50%", bottom: "calc(110px + env(safe-area-inset-bottom))", transform: "translateX(-50%)", zIndex: "9999",
      maxWidth: "calc(100vw - 32px)", minHeight: "48px", padding: "12px 22px", border: "0", borderRadius: "999px", cursor: "pointer",
      fontFamily: getComputedStyle(document.querySelector(".g-screen") ?? document.body).fontFamily, fontSize: "16px", fontWeight: "600", background: "var(--g-accent)", color: "var(--g-on-accent)", boxShadow: "0 12px 32px rgba(0,0,0,.35)",
    });
    pill.onclick = () => ears.stop();
    ears.onresult = (e) => { words = [...e.results].map((r) => r[0].transcript).join(" ").replace(/\s+/g, " ").trim(); if (words) pill.textContent = words; };
    ears.onerror = (e) => { wrong = e.error; };
    ears.onend = () => {
      busy = null; pill.remove();
      if (words) done(words);
      else if (wrong && wrong !== "aborted") fail(new Error(WHY[wrong] ?? "I couldn't hear that. Try again."));
      else done(undefined);
    };
    busy = ears;
    try { ears.start(); document.body.append(pill); pill.focus({ preventScroll: true }); }
    catch { busy = null; fail(new Error("I couldn't start listening. Try again.")); }
  });
}
