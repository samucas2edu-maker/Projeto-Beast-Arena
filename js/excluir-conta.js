'use strict';
// Página "Excluir conta" (exigência da Google Play): usuário e senha, confirmação e o pedido ao servidor.
(function () {
  const form = document.getElementById('excluir');
  const msg = document.getElementById('msg');
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const username = form.username.value.trim();
    const password = form.password.value;
    if (!form.certeza.checked) return;
    if (!window.confirm('Excluir a conta "' + username + '" para sempre? Não dá para desfazer.')) return;
    msg.textContent = 'Excluindo...';
    try {
      const r = await fetch('/api/auth/delete', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username, password }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) { msg.textContent = j.error || 'Não deu para excluir agora.'; return; }
      try { localStorage.removeItem('beastArena.token'); } catch (err) { /* sem armazenamento */ }
      form.reset();
      msg.textContent = 'Conta excluída. Obrigado por ter jogado!';
    } catch (err) {
      msg.textContent = 'Sem conexão com o servidor. Tente de novo.';
    }
  });
}());
