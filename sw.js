/* Central de Gestão — guarda a tela do app no aparelho para abrir mesmo sem internet.
   Os dados continuam indo para a planilha; aqui só ficam os arquivos da tela.
   Ao publicar uma versão nova da tela, troque o número abaixo. */
const VERSAO = 'central-1.12.2';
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
    if (req.mode === 'navigate' || /\/$|\.html$/.test(url.pathname)) e.respondWith(telaPrimeiroDaRede(req, e));
    else e.respondWith(caches.match(req).then(r => r || fetch(req)));
  } else if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
    e.respondWith(fonte(req));
  }
});

/* v1.3.1: a tela abre na hora com a cópia guardada no aparelho. Por trás, busca a versão
   da internet; se mudou, guarda e avisa a tela ("Nova versão disponível"), que atualiza com um toque.
   Sem cópia guardada (primeira vez), espera a internet. */
async function telaPrimeiroDaRede(req, ev) {
  const cache = await caches.open(VERSAO);
  const guardada = (await cache.match('./index.html')) || (await cache.match('./'));
  const rede = fetch(req, { cache: 'no-store' }).then(async res => {
    if (res && res.ok) {
      const antes = guardada && (guardada.headers.get('etag') || guardada.headers.get('last-modified'));
      const depois = res.headers.get('etag') || res.headers.get('last-modified');
      await cache.put('./index.html', res.clone());
      if (guardada && antes && depois && antes !== depois) await avisarTelas(ev && ev.resultingClientId);
    }
    return res;
  });
  if (guardada) { if (ev) ev.waitUntil(rede.catch(() => {})); else rede.catch(() => {}); return guardada; }
  return rede;
}

/* Avisa a tela que acabou de abrir (ela pode ainda estar montando: tenta por até 10 s). */
async function avisarTelas(idNova) {
  for (let i = 0; i < 20; i++) {
    const alvo = idNova ? await self.clients.get(idNova) : null;
    if (alvo) { alvo.postMessage({ tipo: 'nova-versao' }); return; }
    if (!idNova) break;
    await new Promise(r => setTimeout(r, 500));
  }
  (await self.clients.matchAll({ type: 'window' })).forEach(t => t.postMessage({ tipo: 'nova-versao' }));
}

async function fonte(req) {
  const cache = await caches.open(FONTES);
  const guardada = await cache.match(req);
  const nova = fetch(req).then(res => { if (res && (res.ok || res.type === 'opaque')) cache.put(req, res.clone()); return res; }).catch(() => guardada);
  return guardada || nova;
}
