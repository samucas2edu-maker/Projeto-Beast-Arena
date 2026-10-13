'use strict';
// =============================================================
// Service worker do Beast Arena.
// O Beast Arena é um jogo ONLINE com servidor autoritativo: nada do
// jogo roda sem o servidor, então este service worker NÃO guarda o jogo
// no aparelho. Ele existe só para o app poder ser instalado e para
// mostrar um aviso amigável quando não há internet.
// Ao ativar, apaga os caches da v0.5 (que guardava o jogo para offline).
// =============================================================

const VERSION = 'beast-arena-v0.50.0';

const OFFLINE_PAGE = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"><title>Beast Arena</title>
<style>body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#0e1621;color:#e8f1f2;
font-family:monospace;text-align:center;padding:24px;box-sizing:border-box}h1{color:#ffcc4d;font-size:20px}
a{display:inline-block;margin-top:14px;padding:12px 18px;border:2px solid #5fd4c4;color:#eafffb;background:#1f5c55;text-decoration:none}</style>
</head><body><div><h1>BEAST ARENA</h1><p>Sem conexão com a internet.</p>
<p>O Beast Arena é um jogo online: conecte-se para jogar.</p><a href="./">Tentar de novo</a></div></body></html>`;

self.addEventListener('install', (event) => { event.waitUntil(self.skipWaiting()); });

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('beast-arena-')).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

// tudo vai direto para a rede; só a abertura da página ganha um aviso quando não há internet.
// O aviso responde 200: o Chrome confere que o app da Play (TWA) abre sem internet (v0.39).
// Navegações para a API (o login com o Google, v0.40: /api/auth/google/start e a volta da Google, cheias
// de redirecionamentos) ficam com o navegador, sem passar por aqui
self.addEventListener('fetch', (event) => {
  if (event.request.mode !== 'navigate') return;
  if (new URL(event.request.url).pathname.startsWith('/api/')) return;
  event.respondWith(fetch(event.request).catch(() => new Response(OFFLINE_PAGE, {
    status: 200, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' },
  })));
});
