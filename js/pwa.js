'use strict';
// =============================================================
// App instalável (PWA): service worker (funciona sem internet),
// botão "Instalar" e tela cheia.
// - Aberto com duplo clique (file://) o jogo funciona igual, só não
//   instala nem registra o service worker.
// - O service worker só é registrado em HTTPS (site publicado). Em
//   localhost/rede local ele fica desligado para não servir arquivos
//   antigos enquanto o jogo está sendo desenvolvido.
// =============================================================

const PWA = {
  deferredPrompt: null,

  isHttp() { return location.protocol === 'https:' || location.protocol === 'http:'; },
  isStandalone() {
    const mm = (q) => !!(window.matchMedia && window.matchMedia(q).matches);
    return mm('(display-mode: standalone)') || mm('(display-mode: fullscreen)') || navigator.standalone === true;
  },
  isIOS() {
    const ua = navigator.userAgent || '';
    return /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  },

  init() {
    // o manifesto só é útil (e só carrega sem erro) quando o jogo é servido por um site
    if (this.isHttp() && !document.querySelector('link[rel="manifest"]')) {
      document.head.appendChild(el('link', { rel: 'manifest', href: 'manifest.webmanifest' }));
    }
    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();          // o jogo mostra o próprio botão "Instalar"
      this.deferredPrompt = e;
      this.refresh();
    });
    window.addEventListener('appinstalled', () => {
      this.deferredPrompt = null;
      UI.toast('Beast Arena foi instalado! Abra pelo ícone na tela inicial.');
      this.refresh();
    });
    if ('serviceWorker' in navigator && location.protocol === 'https:') {
      navigator.serviceWorker.register('sw.js').then((reg) => {
        reg.addEventListener('updatefound', () => {
          const w = reg.installing;
          if (!w) return;
          w.addEventListener('statechange', () => {
            // já havia uma versão controlando a página: a nova entra na próxima abertura
            if (w.state === 'activated' && navigator.serviceWorker.controller) {
              UI.toast('Nova versão baixada. Feche e abra o jogo para atualizar.', null, 5000);
            }
          });
        });
      }).catch((err) => console.warn('Service worker não registrado', err));
    }
  },

  // dá para oferecer instalação agora?
  canInstall() {
    if (this.isStandalone()) return false;
    return !!this.deferredPrompt || (this.isIOS() && location.protocol === 'https:');
  },

  async install() {
    if (this.deferredPrompt) {
      const e = this.deferredPrompt;
      this.deferredPrompt = null;
      try { await e.prompt(); await e.userChoice; } catch (err) { console.warn(err); }
      this.refresh();
      return;
    }
    if (this.isIOS()) {
      UI.modal(el('div', null, [
        el('p', null, 'No iPhone/iPad a instalação é feita pelo Safari:'),
        el('ol', { class: 'small', style: { margin: '0 0 8px 20px', padding: 0 } }, [
          el('li', null, 'Toque no botão Compartilhar (quadrado com uma seta para cima).'),
          el('li', null, 'Escolha "Adicionar à Tela de Início".'),
          el('li', null, 'Abra o Beast Arena pelo ícone novo: ele roda em tela cheia e funciona sem internet.'),
        ]),
      ]), { title: 'Instalar no iPhone', narrow: true });
      return;
    }
    UI.toast('Abra o jogo pelo site (HTTPS) no Chrome para instalar.', 'warn');
  },

  // mostra/esconde os botões "Instalar" que estiverem na tela
  refresh() {
    const ok = this.canInstall();
    document.querySelectorAll('[data-install]').forEach((b) => b.classList.toggle('hidden', !ok));
  },

  // ---------- tela cheia (navegador comum; instalado já é tela cheia) ----------
  canFullscreen() {
    const d = document.documentElement;
    return !this.isStandalone() && !!(d.requestFullscreen || d.webkitRequestFullscreen);
  },
  isFullscreen() { return !!(document.fullscreenElement || document.webkitFullscreenElement); },
  toggleFullscreen() {
    try {
      if (this.isFullscreen()) (document.exitFullscreen || document.webkitExitFullscreen).call(document);
      else {
        const d = document.documentElement;
        const p = (d.requestFullscreen || d.webkitRequestFullscreen).call(d, { navigationUI: 'hide' });
        if (p && p.catch) p.catch(() => UI.toast('O navegador não permitiu a tela cheia.', 'warn'));
      }
    } catch (e) {
      UI.toast('O navegador não permitiu a tela cheia.', 'warn');
    }
  },
};
