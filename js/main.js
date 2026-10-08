'use strict';
// =============================================================
// Inicialização do jogo.
// =============================================================

window.addEventListener('error', (e) => {
  console.error(e.error || e.message);
  try { UI.toast('Erro: ' + (e.message || 'desconhecido') + ' — veja o console (F12).', 'bad'); } catch (_) { /* ignora */ }
});

window.addEventListener('DOMContentLoaded', () => {
  UI.init();
  Sound.init();
  Net.init();
  PWA.init();
  Game.boot();   // confere o servidor e a sessão antes de mostrar qualquer coisa
  // atalhos de teclado no computador (v0.37): B Bolsa, E Equipe, P Profissões, J Diário, M mapa, O Social
  document.addEventListener('keydown', (e) => Screens.onShortcut(e));
});
