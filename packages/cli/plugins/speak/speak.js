// The Speak plugin for Glide. → Speak("words") reads the words out loud. New words take over from
// old ones, and → Speak("") goes quiet.
export default function speak(words = "") {
  const voice = window.speechSynthesis, text = String(words ?? "").trim();
  if (!voice || !window.SpeechSynthesisUtterance) throw new Error("This browser can't read out loud.");
  voice.cancel();
  if (!text) return;
  return new Promise((done) => {
    const say = new SpeechSynthesisUtterance(text);
    say.lang = document.documentElement.lang || navigator.language;
    say.onend = say.onerror = () => done();
    setTimeout(done, 5000 + text.length * 150); // some browsers forget to say they've finished
    voice.speak(say);
  });
}
