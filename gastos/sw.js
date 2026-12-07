// Service worker: o app abre offline. Dados do GitHub nunca passam pelo cache.
const CACHE = 'grana-v21';
const SHELL = ['./', 'index.html', 'style.css', 'app.js', 'world.js', 'fb.js', 'game.js', 'games2.js', 'game3d.js', 'vendor/GLTFLoader.js', 'vendor/BufferGeometryUtils.js', 'vendor/SkeletonUtils.js', 'vendor/Sky.js', 'vendor/GTAOPass.js', 'vendor/GTAOShader.js', 'vendor/PoissonDenoiseShader.js', 'vendor/SimplexNoise.js', 'vendor/Water.js', 'vendor/EffectComposer.js', 'vendor/RenderPass.js', 'vendor/ShaderPass.js', 'vendor/UnrealBloomPass.js', 'vendor/OutputPass.js', 'vendor/Pass.js', 'vendor/MaskPass.js', 'vendor/CopyShader.js', 'vendor/LuminosityHighPassShader.js', 'vendor/OutputShader.js', 'vendor/three.module.min.js', 'manifest.webmanifest', 'icons/icon.svg', 'icons/icon-192.png', 'icons/apple-touch-icon.png'];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
// rede primeiro (pega atualizações); sem internet usa o cache. Fontes do Google também ficam guardadas.
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  const same = url.origin === location.origin;
  const fonts = /fonts\.(googleapis|gstatic)\.com$/.test(url.hostname) || (url.hostname === 'www.gstatic.com' && url.pathname.startsWith('/firebasejs/'));
  if (!same && !fonts) return;
  e.respondWith(
    (same && e.request.mode !== 'navigate' ? fetch(e.request.url, { cache: 'no-cache' }) : fetch(e.request)).then((res) => {
      if (res.ok || res.type === 'opaque') { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); }
      return res;
    }).catch(() => caches.match(e.request, { ignoreSearch: true }).then((r) => r || (e.request.mode === 'navigate' ? caches.match('index.html') : undefined)))
  );
});
