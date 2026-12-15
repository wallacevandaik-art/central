/* Central de Gestão — guarda a tela do app no aparelho para abrir mesmo sem internet.
   Os dados continuam indo para a planilha; aqui só ficam os arquivos da tela.
   Ao publicar uma versão nova da tela, troque o número abaixo. */
const VERSAO = 'central-1.2.0';
const FONTES = 'central-fontes';
const BASE = ['./', './index.html', './manifest.webmanifest', './icone-192.png', './icone-512.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSAO).then(c => c.addAll(BASE)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(ks => Promise.all(ks.filter(k => k !== VERSAO && k !== FONTES).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;                       // pedidos à planilha (POST) passam direto
  const url = new URL(req.url);
  if (url.origin === self.location.origin) {
    if (req.mode === 'navigate' || /\/$|\.html$/.test(url.pathname)) e.respondWith(telaPrimeiroDaRede(req));
    else e.respondWith(caches.match(req).then(r => r || fetch(req)));
  } else if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
    e.respondWith(fonte(req));
  }
});

/* A tela vem da internet (para pegar atualizações); sem internet ou lenta, abre a guardada. */
async function telaPrimeiroDaRede(req) {
  const cache = await caches.open(VERSAO);
  const rede = fetch(req, { cache: 'no-store' }).then(res => {
    if (res && res.ok) cache.put('./index.html', res.clone());
    return res;
  });
  try {
    const res = await Promise.race([rede, new Promise((_, nao) => setTimeout(() => nao(new Error('lenta')), 6000))]);
    if (res && res.ok) return res;
    throw new Error('http');
  } catch (e) {
    return (await cache.match('./index.html')) || (await cache.match('./')) || rede;
  }
}

async function fonte(req) {
  const cache = await caches.open(FONTES);
  const guardada = await cache.match(req);
  const nova = fetch(req).then(res => { if (res && (res.ok || res.type === 'opaque')) cache.put(req, res.clone()); return res; }).catch(() => guardada);
  return guardada || nova;
}
