'use strict';
// =============================================================
// Service worker do Beast Arena: guarda o jogo no aparelho para
// abrir rápido e jogar sem internet (app instalado).
//
// AO PUBLICAR UMA VERSÃO NOVA, MUDE `VERSION`: o navegador compara
// este arquivo byte a byte; com a versão nova ele baixa TODOS os
// arquivos de uma vez (nunca mistura arquivos de versões diferentes)
// e a atualização vale na próxima vez que o jogo for aberto.
// `node tools/test.js` confere se a lista abaixo cobre tudo o que o
// index.html carrega.
// =============================================================

const VERSION = 'beast-arena-v0.5.0';
const FILES = [
  './',
  'index.html',
  'manifest.webmanifest',
  'fonts/fonts.css',
  'css/style.css',
  'icons/icon-180.png',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/icon-maskable-512.png',
  'js/util.js',
  'js/data/elements.js',
  'js/data/traits.js',
  'js/data/abilities.js',
  'js/data/families.js',
  'js/data/biomes.js',
  'js/data/items.js',
  'js/monster.js',
  'js/battle.js',
  'js/font.js',
  'js/forge.js',
  'js/models.js',
  'js/models/fish.js',
  'js/models/bird.js',
  'js/models/reptile.js',
  'js/models/canine.js',
  'js/models/feline.js',
  'js/models/ghost.js',
  'js/models/god.js',
  'js/models/aberration.js',
  'js/models/elemental.js',
  'js/models/humanoid.js',
  'js/models/mythic.js',
  'js/sprites.js',
  'js/scenery.js',
  'js/render.js',
  'js/ui.js',
  'js/pwa.js',
  'js/battleview.js',
  'js/game.js',
  'js/main.js',
];

self.addEventListener('install', (event) => {
  // cache: 'reload' ignora o cache HTTP do navegador: a versão nova vem mesmo do servidor
  event.waitUntil(
    caches.open(VERSION)
      .then((cache) => cache.addAll(FILES.map((f) => new Request(f, { cache: 'reload' }))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('beast-arena-') && k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

// Arquivos do jogo: primeiro o que está guardado (funciona offline); o resto vai para a rede.
self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  event.respondWith(
    caches.open(VERSION).then(async (cache) => {
      const hit = await cache.match(req, { ignoreSearch: true });
      if (hit) return hit;
      try {
        return await fetch(req);
      } catch (err) {
        // sem internet: qualquer página do jogo abre o index guardado
        if (req.mode === 'navigate') {
          const page = await cache.match('index.html');
          if (page) return page;
        }
        throw err;
      }
    }),
  );
});
