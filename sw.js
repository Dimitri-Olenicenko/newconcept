// One World locked preview: decrypts the site's files in the browser with the key kept in IndexedDB.
const SALT = "793db0d3bfd649b6e1f1768f280ebc09", TYPES = {"html": "text/html; charset=utf-8", "css": "text/css; charset=utf-8", "js": "text/javascript; charset=utf-8", "png": "image/png", "webp": "image/webp", "mp3": "audio/mpeg", "glb": "model/gltf-binary", "txt": "text/plain; charset=utf-8"};
let KEY = null;
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
function getKey() {
  if (KEY) return Promise.resolve(KEY);
  return new Promise((ok) => { const r = indexedDB.open("ow-lock", 1); r.onupgradeneeded = () => r.result.createObjectStore("k");
    r.onsuccess = () => { const q = r.result.transaction("k").objectStore("k").get("key"); q.onsuccess = () => ok(KEY = q.result || null); q.onerror = () => ok(null); }; r.onerror = () => ok(null); });
}
async function nameOf(path) {
  const h = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(SALT + "/" + path)));
  return [...h].map((b) => b.toString(16).padStart(2, "0")).join("").slice(0, 32) + ".bin";
}
self.addEventListener("fetch", (e) => {
  const u = new URL(e.request.url), root = new URL("./site/", self.registration.scope);
  if (u.origin !== root.origin || !u.pathname.startsWith(root.pathname)) return;
  e.respondWith((async () => {
    let path = decodeURIComponent(u.pathname.slice(root.pathname.length)) || "00-START-HERE.html";
    if (path.endsWith("/")) path += "00-START-HERE.html";
    const back = () => Response.redirect(new URL("../?next=" + encodeURIComponent(path), root).href, 302);
    const key = await getKey();
    if (!key) return e.request.mode === "navigate" ? back() : new Response("locked", { status: 401 });
    const r = await fetch(new URL("../x/" + await nameOf(path), root).href);
    if (!r.ok) return new Response("not found", { status: 404 });
    const c = new Uint8Array(await r.arrayBuffer());
    let body;
    try { body = await crypto.subtle.decrypt({ name: "AES-GCM", iv: c.slice(0, 12) }, key, c.slice(12)); }
    catch (x) { KEY = null; return e.request.mode === "navigate" ? back() : new Response("locked", { status: 401 }); }
    const ext = path.split(".").pop().toLowerCase();
    return new Response(body, { status: 200, headers: { "Content-Type": TYPES[ext] || "application/octet-stream", "Cache-Control": "no-store" } });
  })());
});
