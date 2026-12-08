// The Share plugin for Glide. → Share("words", "link"): the phone's share sheet with the words and
// the link. Without one, the link (or the words) is copied, and Glide shows "Link copied".
export default async function share(words = "", link = "") {
  const text = String(words ?? ""), url = String(link ?? "");
  if (navigator.share) {
    try { await navigator.share(url ? { text, url } : { text }); return; }
    catch (e) { if (e && e.name === "AbortError") return; } // they closed the sheet: nothing to say
  }
  try { await navigator.clipboard.writeText(url || text); return url ? "Link copied" : "Copied"; }
  catch { return "This phone can't share from here."; }
}
