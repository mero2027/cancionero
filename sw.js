// Cancionero: guardado en el teléfono. Versión de los archivos: a839ae557d
const CAJA = 'cancionero-1';
const ARCHIVOS = ["./", "app.js", "c1.txt", "c2.txt", "c3.txt", "domingo.json", "icono-192.png", "icono-512.png", "letras-1.css", "letras-2.css", "manifest.webmanifest"];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(CAJA).then(c => c.addAll(ARCHIVOS.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CAJA).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin) return;
  const pagina = req.mode === 'navigate' || url.pathname.endsWith('/index.html');
  const clave = pagina ? './' : url.pathname;        // la página es una sola, con o sin # en la dirección
  e.respondWith((async () => {
    const caja = await caches.open(CAJA);
    const guardada = () => caja.match(clave, { ignoreSearch: true });
    const red = fetch(pagina ? './' : url.pathname, { cache: 'no-cache' }).then(async r => { if (r.ok) await caja.put(clave, r.clone()); return r; });
    e.waitUntil(red.catch(() => {}));                // aunque tarde, lo nuevo queda guardado para la próxima
    try {
      const r = await Promise.race([red, new Promise((_, no) => setTimeout(() => no(new Error('lenta')), 4000))]);
      if (r.ok) return r;
      return (await guardada()) || r;
    } catch (err) { return (await guardada()) || Response.error(); }
  })());
});
