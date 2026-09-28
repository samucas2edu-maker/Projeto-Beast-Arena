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
  PWA.init();
  Screens.title();
});
