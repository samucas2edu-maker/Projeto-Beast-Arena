'use strict';
// =============================================================
// Banco de dados (SQLite embutido no Node 22+: node:sqlite).
// Tudo o que importa fica aqui, no servidor: contas, sessões, o
// progresso de cada jogador e o registro de cada batalha.
// O acesso é síncrono: dentro de um processo Node cada comando lê,
// altera e grava o jogador sem que outro pedido se intrometa no meio.
// Para muitos jogadores/servidores, trocar por PostgreSQL mantendo
// estas mesmas funções.
// =============================================================

const fs = require('fs');
const path = require('path');

// o aviso "SQLite is an experimental feature" não ajuda quem roda o servidor
const emitWarning = process.emitWarning;
process.emitWarning = function (w, ...rest) {
  if (String(w && w.message ? w.message : w).includes('SQLite')) return;
  return emitWarning.call(this, w, ...rest);
};
const { DatabaseSync } = require('node:sqlite');

const SCHEMA = `
CREATE TABLE IF NOT EXISTS accounts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT NOT NULL UNIQUE COLLATE NOCASE,
  pass_hash TEXT NOT NULL,
  created INTEGER NOT NULL,
  last_login INTEGER
);
CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  created INTEGER NOT NULL,
  expires INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS sessions_account ON sessions(account_id);
CREATE TABLE IF NOT EXISTS players (
  account_id INTEGER PRIMARY KEY REFERENCES accounts(id) ON DELETE CASCADE,
  data TEXT NOT NULL,
  updated INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS battles (
  id TEXT PRIMARY KEY,
  account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  kind TEXT NOT NULL,
  status TEXT NOT NULL,
  data TEXT NOT NULL,
  created INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS battles_account ON battles(account_id, created);
`;

// Mudanças no banco depois da primeira versão: cada item roda uma vez
// (PRAGMA user_version guarda quantas já rodaram). Nunca edite um item
// antigo; acrescente um novo no fim.
const MIGRATIONS = [
  // 1: personagem do jogador (nome público único, sem diferenciar acentos/maiúsculas)
  `CREATE TABLE IF NOT EXISTS characters (
    account_id INTEGER PRIMARY KEY REFERENCES accounts(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    name_key TEXT NOT NULL UNIQUE,
    look TEXT NOT NULL,
    created INTEGER NOT NULL
  );`,
];

function openDb(file) {
  if (file !== ':memory:') fs.mkdirSync(path.dirname(file), { recursive: true });
  const db = new DatabaseSync(file);
  db.exec('PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;');
  if (file !== ':memory:') db.exec('PRAGMA journal_mode = WAL;');
  db.exec(SCHEMA);
  const version = db.prepare('PRAGMA user_version').get().user_version;
  for (let i = version; i < MIGRATIONS.length; i++) {
    db.exec('BEGIN');
    try { db.exec(MIGRATIONS[i]); db.exec('PRAGMA user_version = ' + (i + 1)); db.exec('COMMIT'); }
    catch (e) { db.exec('ROLLBACK'); throw e; }
  }

  const q = {
    accountByName: db.prepare('SELECT id, username, pass_hash FROM accounts WHERE username = ?'),
    accountById: db.prepare('SELECT id, username, created FROM accounts WHERE id = ?'),
    insertAccount: db.prepare('INSERT INTO accounts (username, pass_hash, created) VALUES (?, ?, ?)'),
    touchLogin: db.prepare('UPDATE accounts SET last_login = ? WHERE id = ?'),
    insertSession: db.prepare('INSERT INTO sessions (token_hash, account_id, created, expires) VALUES (?, ?, ?, ?)'),
    sessionByHash: db.prepare('SELECT account_id, expires FROM sessions WHERE token_hash = ?'),
    deleteSession: db.prepare('DELETE FROM sessions WHERE token_hash = ?'),
    deleteExpiredSessions: db.prepare('DELETE FROM sessions WHERE expires < ?'),
    playerData: db.prepare('SELECT data FROM players WHERE account_id = ?'),
    upsertPlayer: db.prepare('INSERT INTO players (account_id, data, updated) VALUES (?, ?, ?) ON CONFLICT(account_id) DO UPDATE SET data = excluded.data, updated = excluded.updated'),
    deletePlayer: db.prepare('DELETE FROM players WHERE account_id = ?'),
    insertBattle: db.prepare('INSERT INTO battles (id, account_id, kind, status, data, created) VALUES (?, ?, ?, ?, ?, ?)'),
    battleById: db.prepare('SELECT id, account_id, kind, status, data FROM battles WHERE id = ?'),
    updateBattle: db.prepare('UPDATE battles SET status = ?, data = ? WHERE id = ?'),
    closeOpenBattles: db.prepare("UPDATE battles SET status = 'closed' WHERE account_id = ? AND status = 'docilize'"),
    deleteBattles: db.prepare('DELETE FROM battles WHERE account_id = ?'),
    deleteOldBattles: db.prepare("DELETE FROM battles WHERE created < ? AND status <> 'docilize'"),
    charByAccount: db.prepare('SELECT name, look FROM characters WHERE account_id = ?'),
    charByKey: db.prepare('SELECT account_id FROM characters WHERE name_key = ?'),
    insertChar: db.prepare('INSERT INTO characters (account_id, name, name_key, look, created) VALUES (?, ?, ?, ?, ?)'),
    updateCharLook: db.prepare('UPDATE characters SET look = ? WHERE account_id = ?'),
    countAccounts: db.prepare('SELECT COUNT(*) AS n FROM accounts'),
  };

  return {
    raw: db,
    // executa fn dentro de uma transação (tudo ou nada)
    tx(fn) {
      db.exec('BEGIN IMMEDIATE');
      try { const r = fn(); db.exec('COMMIT'); return r; }
      catch (e) { db.exec('ROLLBACK'); throw e; }
    },
    accountByName: (name) => q.accountByName.get(name),
    accountById: (id) => q.accountById.get(id),
    insertAccount: (name, hash, now) => Number(q.insertAccount.run(name, hash, now).lastInsertRowid),
    touchLogin: (id, now) => q.touchLogin.run(now, id),
    insertSession: (hash, accountId, now, expires) => q.insertSession.run(hash, accountId, now, expires),
    sessionByHash: (hash) => q.sessionByHash.get(hash),
    deleteSession: (hash) => q.deleteSession.run(hash),
    deleteExpiredSessions: (now) => q.deleteExpiredSessions.run(now),
    loadPlayer(accountId) {
      const row = q.playerData.get(accountId);
      return row ? JSON.parse(row.data) : null;
    },
    savePlayer: (accountId, data, now) => q.upsertPlayer.run(accountId, JSON.stringify(data), now),
    deletePlayer: (accountId) => { q.deletePlayer.run(accountId); q.deleteBattles.run(accountId); },
    insertBattle: (rec, now) => q.insertBattle.run(rec.id, rec.accountId, rec.kind, rec.status, JSON.stringify(rec), now),
    loadBattle(id) {
      const row = q.battleById.get(id);
      return row ? Object.assign(JSON.parse(row.data), { status: row.status, accountId: row.account_id }) : null;
    },
    saveBattle: (rec) => q.updateBattle.run(rec.status, JSON.stringify(rec), rec.id),
    closeOpenBattles: (accountId) => q.closeOpenBattles.run(accountId),
    deleteOldBattles: (before) => q.deleteOldBattles.run(before),
    // personagem: { name, look }
    characterByAccount(accountId) {
      const row = q.charByAccount.get(accountId);
      return row ? { name: row.name, look: JSON.parse(row.look) } : null;
    },
    characterNameTaken: (key) => !!q.charByKey.get(key),
    insertCharacter: (accountId, name, key, look, now) => q.insertChar.run(accountId, name, key, JSON.stringify(look), now),
    updateCharacterLook: (accountId, look) => q.updateCharLook.run(JSON.stringify(look), accountId),
    countAccounts: () => q.countAccounts.get().n,
    close: () => db.close(),
  };
}

module.exports = { openDb };
