// Service worker do TeDedico (PWA). Escopo: /tededico-site/app/. O nome do CACHE muda a cada build (hash) e a cada release (versão).
//
// Regras (correção do loop do v0.1.0):
// - HTML nunca é cache-first. Toda navegação busca o shell (index.html) pela REDE primeiro e só cai no cache offline.
//   Assim um link direto ou recarregar em /app/<rota> recebe o index.html de verdade, e não o 404.html da raiz.
// - Só respostas 200 do mesmo site entram no cache (nunca 404, redirecionamento ou opaca), e o shell só sob a chave index.html.
// - Estáticos com hash (_expo/static, assets, fontes, ícones) são cache-first: o nome muda a cada build.
// - scripts/postbuild.mjs preenche PRECACHE com todos os chunks JS e fontes do build (rotas são carregadas sob demanda,
//   então sem isso uma rota nunca visitada falharia offline) e acrescenta ao CACHE um hash da lista.
const CACHE = 'td-app-v0.1.0-r2-a499023e';
const PRECACHE = ["_expo/static/js/web/[id]-f01676ffcd568f13b44e17f2696002c4.js","_expo/static/js/web/[parte]-5f4d437cd4177328e1e41adfbb077256.js","_expo/static/js/web/__common-f2ca423a33f8e170ca58bfd0db3770ac.js","_expo/static/js/web/__expo-metro-runtime-bb21d83bfcba176144b133f9db5631d8.js","_expo/static/js/web/_layout-b5e565ca530d78dbc5d36ce23a68f041.js","_expo/static/js/web/apoio-9be74dba421d9bcd621a1b44b34ebb44.js","_expo/static/js/web/assedio-eaa966d3c35fe2f5a0d7abffab748055.js","_expo/static/js/web/checkin-df2c9d3da69fea96f3a5c51aade6b6f2.js","_expo/static/js/web/condicao-003063f2f312015e6dc15de53af9bfec.js","_expo/static/js/web/devolutivas-08d0cdb723a2ed921257031b52607d7e.js","_expo/static/js/web/entry-12e2e0ded9b8a287429db06e7f5ac8e0.js","_expo/static/js/web/enviado-e17a44a1aa67bb17304d7f4c5d6e96b6.js","_expo/static/js/web/fim-9f266504708f134eaef429e9560f23b0.js","_expo/static/js/web/index-1ff0cd990b1c3c2529fe845e66dfbd2c.js","_expo/static/js/web/index-219a132e8a50b0c3c6b29ca5d1fb08eb.js","_expo/static/js/web/index-ccd9c7250ac9da0f5254a193633ceddc.js","_expo/static/js/web/meus-d480aab9b043e854c74d01f33779a9aa.js","_expo/static/js/web/novo-8261c18ee027dee834cfdb9ab3f40e63.js","_expo/static/js/web/servicos-cc820b66713009a1c83f7c34699dc99f.js","_expo/static/js/web/urgencia-8499175a138284840db6c147c0fe7ac2.js","assets/node_modules/@expo-google-fonts/atkinson-hyperlegible-next/400Regular/AtkinsonHyperlegibleNext_400Regular.86635252a71fd7c43fd5b0c41bdc5d54.ttf","assets/node_modules/@expo-google-fonts/atkinson-hyperlegible-next/500Medium/AtkinsonHyperlegibleNext_500Medium.2d5d6c0565845615ac6982fc8abf1095.ttf","assets/node_modules/@expo-google-fonts/atkinson-hyperlegible-next/600SemiBold/AtkinsonHyperlegibleNext_600SemiBold.5cf92f89d6fa6a976d135e61e9ffde1f.ttf","assets/node_modules/@expo-google-fonts/atkinson-hyperlegible-next/700Bold/AtkinsonHyperlegibleNext_700Bold.323c4dcf2ec35621a49fc9d33eed9fbd.ttf","assets/node_modules/@expo-google-fonts/newsreader/500Medium/Newsreader_500Medium.df89e83cfd4e37176dda53076a01b3b7.ttf","assets/node_modules/@expo-google-fonts/newsreader/500Medium_Italic/Newsreader_500Medium_Italic.fb45099c4fb3c395e8f12e181475230c.ttf","assets/node_modules/@expo-google-fonts/newsreader/600SemiBold/Newsreader_600SemiBold.20bce29dc5180892ce1fbf4a563737a0.ttf"];
const BASE = '/tededico-site/app/';
const SHELL = BASE + 'index.html';
const FIXOS = [BASE + 'manifest.json', BASE + 'icon-192.png', BASE + 'icon-512.png', BASE + 'apple-touch-icon.png', BASE + 'favicon.png'];

const guardavel = (res) => res && res.status === 200 && res.type === 'basic';

async function guardar(chave, res) {
  if (!guardavel(res)) return;
  const c = await caches.open(CACHE);
  await c.put(chave, res);
}

/** Baixa o shell pela rede e guarda, junto com os chunks e fontes do build (para abrir offline). */
async function precacheShell() {
  const res = await fetch(SHELL, { cache: 'no-cache' });
  if (!guardavel(res)) throw new Error('shell indisponível: ' + res.status);
  await guardar(SHELL, res);
  await Promise.all([...FIXOS, ...PRECACHE.map((f) => BASE + f)].map(async (u) => {
    try { await guardar(u, await fetch(u)); } catch (e) { /* segue: o arquivo entra no cache quando for usado */ }
  }));
}

self.addEventListener('install', (event) => {
  event.waitUntil(precacheShell().then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

/** Rede primeiro para o shell; offline (ou resposta ruim), o shell guardado. */
async function shell() {
  try {
    const res = await fetch(SHELL, { cache: 'no-cache' });
    if (guardavel(res)) { await guardar(SHELL, res.clone()); return res; }
    const salvo = await caches.match(SHELL);
    return salvo || res;
  } catch (e) {
    const salvo = await caches.match(SHELL);
    return salvo || Response.error();
  }
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin || !url.pathname.startsWith(BASE)) return;
  const arquivo = url.pathname.slice(BASE.length);
  const ehHtml = arquivo === '' || arquivo.endsWith('.html');

  // Navegação para uma rota do app (sem extensão) ou para o próprio index: sempre o shell, rede primeiro.
  if (req.mode === 'navigate' && (ehHtml || !/\.[a-z0-9]+$/i.test(arquivo))) {
    event.respondWith(shell());
    return;
  }

  // Outro HTML (ex.: fetch do index.html feito pelo 404 da raiz): rede primeiro, nunca cache-first.
  if (ehHtml) {
    event.respondWith(arquivo === '' || arquivo === 'index.html' ? shell() : fetch(req));
    return;
  }

  // sw.js e manifest.json: rede primeiro (mudam sem hash no nome).
  if (arquivo === 'sw.js' || arquivo === 'manifest.json') {
    event.respondWith(fetch(req).then((res) => { guardar(url.pathname, res.clone()); return res; }).catch(() => caches.match(url.pathname).then((r) => r || Response.error())));
    return;
  }

  // Estáticos com hash: cache primeiro; só 200 entra no cache.
  event.respondWith(
    caches.match(url.pathname).then((hit) => hit || fetch(req).then((res) => {
      if (guardavel(res)) { const copia = res.clone(); caches.open(CACHE).then((c) => c.put(url.pathname, copia)); }
      return res;
    })),
  );
});
