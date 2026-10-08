#!/usr/bin/env node
// =============================================================
// Administração pelo terminal (no computador do servidor).
// Mexe direto no banco; pode rodar com o servidor ligado.
//
//   node tools/admin.js <comando> [...]      (--db=caminho ou DB_PATH)
//
//   papel <usuario> <player|mod|admin>     dá/tira cargo da equipe
//   info <usuario>                          conta, personagem, punições
//   banir <usuario> <horas|0> [motivo...]   0 = para sempre
//   desbanir <usuario>
//   silenciar <usuario> <minutos>
//   sair <usuario>                          encerra as sessões abertas (todos os aparelhos)
//   correio <usuario|todos> <assunto> <texto> [ouro] [cristais] [dna]
//   cristais <usuario>                      saldo de cristais e DNA e o extrato de cristais
//   compras [usuario]                       últimas compras com dinheiro (Google Play e teste)
//   denuncias                               denúncias abertas
//   backup [arquivo]                        cópia do banco agora
//
// <usuario> é o nome de usuário da conta (o que aparece em Mais › Conta; nas contas Google, "jogador_..."),
// ou o nome do personagem (sem diferenciar acento e maiúscula; com espaço, entre aspas).
// Mudanças de cargo e punições valem na hora para comandos novos; quem já
// está no mundo pode precisar entrar de novo para ver tudo atualizado.
// =============================================================
'use strict';
const path = require('path');
const { openDb } = require('../server/db');
const { FOREVER, fmtDate } = require('../server/auth');
const { nameKey } = require('../server/names');
const { backupTo } = require('../server/backup');

const ROOT = path.join(__dirname, '..');
const argv = process.argv.slice(2);
const opt = argv.find((a) => a.startsWith('--db='));
const args = argv.filter((a) => !a.startsWith('--'));
const dbPath = opt ? opt.slice(5) : process.env.DB_PATH || path.join(ROOT, 'data', 'beast-arena.db');
const [cmd, ...rest] = args;

function usage(msg) {
  if (msg) console.error('Erro: ' + msg + '\n');
  console.error(require('fs').readFileSync(__filename, 'utf8').split('\n').filter((l) => l.startsWith('//   ')).map((l) => l.slice(5)).join('\n'));
  process.exit(1);
}
if (!cmd) usage();

(async () => {
  const db = openDb(dbPath);
  const log = (action, target, detail) => db.insertModLog(null, action + ' (terminal)', target, detail || null, Date.now());
  // conta pelo nome de usuário ou pelo nome do personagem
  const account = (u) => {
    let a = u && db.accountByName(u);
    if (!a && u) { const ch = db.characterByKey(nameKey(u)); a = ch ? db.accountById(ch.id) : null; }
    if (!a) usage('conta não encontrada: ' + u);
    return a;
  };
  try {
    switch (cmd) {
      case 'papel': {
        const a = account(rest[0]);
        if (!['player', 'mod', 'admin'].includes(rest[1])) usage('cargo: player, mod ou admin');
        db.setRole(a.id, rest[1]);
        log('cargo', a.id, rest[1]);
        console.log(a.username + ' agora é ' + rest[1] + '.');
        break;
      }
      case 'info': {
        const a = account(rest[0]);
        const f = db.accountFull(a.id);
        const ch = db.characterByAccount(a.id);
        const t = Date.now();
        console.log('Conta: ' + f.username + ' (id ' + f.id + ') · criada ' + fmtDate(f.created) + ' · último login ' + (f.last_login ? fmtDate(f.last_login) : '—'));
        console.log('Personagem: ' + (ch ? ch.name + (ch.title ? ' «' + ch.title + '»' : '') : '—') + ' · cargo: ' + f.role);
        if (f.muted_until > t) console.log('Silenciado até ' + fmtDate(f.muted_until));
        if (f.banned_until > t) console.log((f.banned_until >= FOREVER ? 'Banido para sempre' : 'Suspenso até ' + fmtDate(f.banned_until)) + (f.ban_reason ? ' · ' + f.ban_reason : ''));
        const reps = db.reportsAgainst(a.id, 10);
        console.log('Denúncias recebidas: ' + reps.length + (reps.length ? ' (' + reps.map((r) => r.reason + '/' + r.status).join(', ') + ')' : ''));
        const p = db.loadPlayer(a.id);
        if (p && p.monsters) console.log('Monstros: ' + Object.keys(p.monsters).length + ' · ouro: ' + p.gold + ' · DNA: ' + (p.dna || 0) + ' · cristais: ' + (p.crystals || 0));
        break;
      }
      case 'cristais': {
        const a = account(rest[0]);
        const p = db.loadPlayer(a.id);
        const st = (p && p.stats) || {};
        console.log(a.username + ': ' + ((p && p.crystals) || 0) + ' cristais · ' + ((p && p.dna) || 0) + ' DNA');
        console.log('Ganhos jogando: ' + (st.crystalsEarned || 0) + ' · comprados: ' + (st.crystalsBought || 0) + ' · gastos: ' + (st.crystalsSpent || 0));
        for (const e of db.ledgerOf(a.id, 30)) console.log('  ' + fmtDate(e.created) + '  ' + (e.delta > 0 ? '+' : '') + e.delta + '  (saldo ' + e.balance + ')  ' + e.reason);
        break;
      }
      case 'compras': {
        const list = rest[0] ? db.purchasesOf(account(rest[0]).id, 50) : db.listPurchases(50);
        if (!list.length) console.log('Nenhuma compra.');
        for (const c of list) console.log('#' + c.id + ' ' + fmtDate(c.created) + ' · ' + (c.char_name || (rest[0] || '(conta excluída)')) + ' · ' + c.provider + ' · ' + c.product_id + ' · ' + c.crystals + ' cristais · ' + c.status + (c.order_id ? ' · ' + c.order_id : ''));
        break;
      }
      case 'banir': {
        const a = account(rest[0]);
        const h = parseInt(rest[1], 10);
        if (!(h >= 0)) usage('horas: número (0 = para sempre)');
        const reason = rest.slice(2).join(' ') || null;
        db.setBan(a.id, h === 0 ? FOREVER : Date.now() + h * 3600e3, reason);
        db.deleteOtherSessions(a.id, null);
        log('banir', a.id, (h === 0 ? 'para sempre' : h + ' h') + (reason ? ' · ' + reason : ''));
        console.log(a.username + (h === 0 ? ' banido para sempre.' : ' suspenso por ' + h + ' h.'));
        break;
      }
      case 'desbanir': {
        const a = account(rest[0]);
        db.setBan(a.id, null, null);
        log('desbanir', a.id);
        console.log(a.username + ' pode entrar de novo.');
        break;
      }
      case 'silenciar': {
        const a = account(rest[0]);
        const m = parseInt(rest[1], 10);
        if (!(m >= 0)) usage('minutos: número (0 = tira o silêncio)');
        db.setMute(a.id, m ? Date.now() + m * 60e3 : null);
        log(m ? 'silenciar' : 'dessilenciar', a.id, m ? m + ' min' : null);
        console.log(m ? a.username + ' silenciado por ' + m + ' min.' : a.username + ' pode falar.');
        break;
      }
      case 'sair': {
        const a = account(rest[0]);
        db.deleteOtherSessions(a.id, null);
        log('sair', a.id);
        console.log('Sessões de ' + a.username + ' encerradas: entra de novo com a conta Google.');
        break;
      }
      case 'correio': {
        const [who, subject, body, gold, crystals, dna] = rest;
        if (!who || !subject || !body) usage('correio <usuario|todos> <assunto> <texto> [ouro] [cristais] [dna]');
        const attach = {};
        for (const [k, v, what] of [['gold', gold, 'ouro'], ['crystals', crystals, 'cristais'], ['dna', dna, 'dna']]) {
          if (v == null || v === '' || v === '0') continue;
          const n = parseInt(v, 10);
          if (!(n > 0) || String(n) !== String(v)) usage(what + ': número inteiro');
          attach[k] = n;
        }
        const ids = who === 'todos' ? db.raw.prepare('SELECT account_id AS id FROM characters').all().map((r) => r.id) : [account(who).id];
        db.tx(() => { for (const id of ids) db.insertMail(id, { sender: 'Equipe Beast Arena', subject: subject.slice(0, 80), body: body.slice(0, 2000), attach: Object.keys(attach).length ? attach : null }, Date.now()); });
        log('correio', ids.length === 1 ? ids[0] : null, subject + ' → ' + ids.length + ' conta(s)');
        console.log('Carta enviada para ' + ids.length + ' conta(s).');
        break;
      }
      case 'denuncias': {
        const list = db.listReports('open');
        if (!list.length) console.log('Nenhuma denúncia aberta.');
        for (const r of list) console.log('#' + r.id + ' ' + fmtDate(r.created) + ' · ' + (r.reporter_name || '?') + ' → ' + (r.target_name || '?') + ' · ' + r.reason);
        break;
      }
      case 'backup': {
        const file = rest[0] || path.join(path.dirname(dbPath), 'backups', 'manual-beast-arena-' + new Date().toISOString().replace(/[:.]/g, '-') + '.db');
        backupTo(db, file);
        console.log('Cópia salva em ' + file);
        break;
      }
      default: usage('comando desconhecido: ' + cmd);
    }
  } catch (e) {
    console.error('Erro: ' + e.message);
    process.exitCode = 1;
  } finally {
    db.close();
  }
})();
