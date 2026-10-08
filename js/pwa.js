'use strict';
// =============================================================
// App instalável (PWA): botão "Instalar" e tela cheia.
// O Beast Arena é ONLINE: o service worker não guarda o jogo no aparelho
// (nada roda sem o servidor); ele só permite instalar o app e mostra um
// aviso quando não há internet. Só é registrado em HTTPS (site publicado).
// Dentro do app da Google Play (TWA, pasta android/; v0.39) o jogo abre com
// ?origem=app: inApp() esconde o "Instalar" e ajusta os avisos da loja.
// =============================================================

const PWA = {
  deferredPrompt: null,

  isHttp() { return location.protocol === 'https:' || location.protocol === 'http:'; },
  isStandalone() {
    const mm = (q) => !!(window.matchMedia && window.matchMedia(q).matches);
    return mm('(display-mode: standalone)') || mm('(display-mode: fullscreen)') || navigator.standalone === true || this.inApp();
  },
  // aberto pelo app da Google Play? (o app abre com ?origem=app; o Android também avisa pelo referrer
  // android-app://). Vale para a aba inteira, mesmo depois de recarregar ou voltar de uma página legal
  inApp() {
    if (this._inApp != null) return this._inApp;
    let v = false;
    try {
      v = new URLSearchParams(location.search).get('origem') === 'app'
        || String(document.referrer || '').startsWith('android-app://')
        || sessionStorage.getItem('beastArena.app') === '1';
      if (v) sessionStorage.setItem('beastArena.app', '1');
    } catch (e) { /* sem sessionStorage: fica só o que a URL diz */ }
    this._inApp = v;
    return v;
  },
  isIOS() {
    const ua = navigator.userAgent || '';
    return /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  },

  init() {
    // guarda que veio do app e tira o ?origem=app do endereço (recarregar continua sabendo, pela aba)
    if (this.inApp() && /[?&]origem=app/.test(location.search) && window.history && history.replaceState) {
      try { history.replaceState(history.state, '', location.pathname + location.hash); } catch (e) { /* ignora */ }
    }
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
              UI.toast('O app foi atualizado.', null, 3000);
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
          el('li', null, 'Abra o Beast Arena pelo ícone novo: ele roda em tela cheia (e precisa de internet, como todo jogo online).'),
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
