'use strict';
// Página "Excluir conta" (exigência da Google Play). Desde a v0.40 a conta é a conta Google: o botão leva ao
// login da Google (/api/auth/google/start?mode=delete), que volta para cá com ?auth=<código de uso único>
// (ou ?auth_erro=<motivo>). A página mostra de quem é a conta e só exclui depois da confirmação.
(function () {
  const msg = document.getElementById('msg');
  const enter = document.getElementById('entrar');
  const box = document.getElementById('confirmar');
  const who = document.getElementById('conta');
  const sure = document.getElementById('certeza');
  const btn = document.getElementById('excluir-conta');
  const ERRORS = {
    cancelado: 'Login cancelado. Nada foi excluído.',
    sessao: 'O login com o Google expirou ou foi aberto em outra aba. Entre de novo.',
    google: 'A Google não confirmou o login. Tente de novo.',
    limite: 'Muitas tentativas. Espere alguns minutos.',
    config: 'O login com o Google ainda não está configurado neste servidor.',
  };
  const q = new URLSearchParams(location.search);
  const code = q.get('auth'), err = q.get('auth_erro');
  // o código vale uma vez só: sai do endereço na hora
  if (code || err) { try { history.replaceState(null, '', location.pathname); } catch (e) { /* ignora */ } }
  if (err) msg.textContent = ERRORS[err] || 'Não deu para entrar. Tente de novo.';
  if (!code) return;
  const ask = async (body) => {
    const r = await fetch('/api/auth/google/delete', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    return { ok: r.ok, j: await r.json().catch(() => ({})) };
  };
  msg.textContent = 'Conferindo a conta...';
  ask({ code }).then(({ ok, j }) => {
    if (!ok) { msg.textContent = j.error || 'Não deu para conferir agora. Entre de novo.'; return; }
    if (!j.found) { msg.textContent = 'Nenhuma conta do Beast Arena está ligada a essa conta Google. Nada foi excluído.'; return; }
    msg.textContent = '';
    who.textContent = j.name ? 'Conta do personagem "' + j.name + '".' : 'Conta sem personagem criado.';
    enter.style.display = 'none';
    box.hidden = false;
  }).catch(() => { msg.textContent = 'Sem conexão com o servidor. Tente de novo.'; });
  sure.addEventListener('change', () => { btn.disabled = !sure.checked; });
  btn.addEventListener('click', async () => {
    if (!sure.checked) return;
    if (!window.confirm('Excluir esta conta para sempre? Não dá para desfazer.')) return;
    btn.disabled = true;
    msg.textContent = 'Excluindo...';
    try {
      const { ok, j } = await ask({ code, confirm: true });
      if (!ok) { msg.textContent = j.error || 'Não deu para excluir agora.'; btn.disabled = false; return; }
      try { localStorage.removeItem('beastArena.token'); } catch (e) { /* sem armazenamento */ }
      box.hidden = true;
      msg.textContent = 'Conta excluída. Obrigado por ter jogado!';
    } catch (e) {
      msg.textContent = 'Sem conexão com o servidor. Tente de novo.';
      btn.disabled = false;
    }
  });
}());
