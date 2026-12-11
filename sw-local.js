/* MG-52 · Service worker del Mapa Gravel en MODE LOCAL. Rutes relatives a l'abast (scope) on es publiqui.
   No té res a veure amb el SW del servidor (noms de cau diferents). El paquet de rutes NO passa per aquí:
   es desa a OPFS. Les teselles d'OpenTopoMap no es guarden (només la cau HTTP normal del navegador). */
const CACHE = "mapa-gravel-local-51.16-882194b";
const FONT_CACHE = "mapa-gravel-local-fonts-v1";
const KEEP = new Set([CACHE, FONT_CACHE]);
const BASE = new URL("./", self.registration.scope).href;
const PRECACHE = ["./", "index.html", "manifest.webmanifest", "favicon-32.png", "apple-touch-icon.png", "icon-192.png", "icon-512.png"].map((p) => new URL(p, BASE).href);
const FONT_HOSTS = new Set(["fonts.googleapis.com", "fonts.gstatic.com"]);

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await cache.addAll(PRECACHE);
    try {
      const html = await (await fetch(new URL("index.html", BASE), { cache: "reload" })).text();
      const assets = Array.from(html.matchAll(/(?:src|href)="(\.?\/?assets\/[^"]+)"/g)).map((m) => new URL(m[1], BASE).href);
      await Promise.allSettled(assets.map((a) => cache.add(a)));
    } catch { /* sense xarxa */ }
    // MG-59 · NO skipWaiting(): el SW nou espera i la pàgina l'activa quan l'usuari no està editant (src/app/swUpdate.ts).
  })());
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") void self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith("mapa-gravel-local") && !KEEP.has(k)) await caches.delete(k);
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (FONT_HOSTS.has(url.hostname)) {
    event.respondWith((async () => {
      const c = await caches.open(FONT_CACHE);
      const hit = await c.match(req);
      if (hit) return hit;
      const res = await fetch(req);
      if (res.ok || res.type === "opaque") c.put(req, res.clone());
      return res;
    })());
    return;
  }
  if (url.origin !== self.location.origin || !url.href.startsWith(BASE)) return;
  const rel = url.href.slice(BASE.length);
  if (rel.startsWith("packs/")) return; // el paquet el baixa el worker cap a OPFS
  if (req.mode === "navigate") {
    event.respondWith((async () => {
      try {
        const res = await fetch(req);
        if (res.ok) (await caches.open(CACHE)).put(new URL("index.html", BASE).href, res.clone());
        return res;
      } catch {
        return (await caches.match(new URL("index.html", BASE).href)) || Response.error();
      }
    })());
    return;
  }
  if (rel.startsWith("assets/") || rel.startsWith("data/")) {
    event.respondWith((async () => {
      const c = await caches.open(CACHE);
      const hit = await c.match(req);
      if (hit) return hit;
      const res = await fetch(req);
      if (res.ok) c.put(req, res.clone());
      return res;
    })());
  }
});
