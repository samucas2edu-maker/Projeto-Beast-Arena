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
  // 2: sistemas base (v0.8): moderação e recuperação de conta, título público, correio,
  //    amigos, bloqueios, denúncias, trocas, ranking PvP, histórico de PvP e registro de moderação
  `ALTER TABLE accounts ADD COLUMN role TEXT NOT NULL DEFAULT 'player';
  ALTER TABLE accounts ADD COLUMN muted_until INTEGER;
  ALTER TABLE accounts ADD COLUMN banned_until INTEGER;
  ALTER TABLE accounts ADD COLUMN ban_reason TEXT;
  ALTER TABLE accounts ADD COLUMN recovery_hash TEXT;
  ALTER TABLE characters ADD COLUMN title TEXT;
  CREATE TABLE IF NOT EXISTS mail (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    sender TEXT NOT NULL, subject TEXT NOT NULL, body TEXT NOT NULL, attach TEXT,
    created INTEGER NOT NULL, read INTEGER NOT NULL DEFAULT 0, claimed INTEGER NOT NULL DEFAULT 0
  );
  CREATE INDEX IF NOT EXISTS mail_account ON mail(account_id, created);
  CREATE TABLE IF NOT EXISTS friends (
    a INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    b INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    status TEXT NOT NULL, created INTEGER NOT NULL,
    PRIMARY KEY (a, b)
  );
  CREATE INDEX IF NOT EXISTS friends_b ON friends(b);
  CREATE TABLE IF NOT EXISTS blocks (
    account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    blocked_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    created INTEGER NOT NULL,
    PRIMARY KEY (account_id, blocked_id)
  );
  CREATE TABLE IF NOT EXISTS reports (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    reporter INTEGER NOT NULL, target INTEGER NOT NULL, reason TEXT NOT NULL, context TEXT,
    created INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'open', handled_by INTEGER, handled_at INTEGER, note TEXT
  );
  CREATE INDEX IF NOT EXISTS reports_status ON reports(status, created);
  CREATE TABLE IF NOT EXISTS trades (
    id INTEGER PRIMARY KEY AUTOINCREMENT, a INTEGER NOT NULL, b INTEGER NOT NULL, data TEXT NOT NULL, created INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS ratings (
    account_id INTEGER PRIMARY KEY REFERENCES accounts(id) ON DELETE CASCADE,
    season INTEGER NOT NULL, rating REAL NOT NULL, wins INTEGER NOT NULL DEFAULT 0, losses INTEGER NOT NULL DEFAULT 0,
    best REAL NOT NULL, defense INTEGER NOT NULL DEFAULT 0, updated INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS ratings_season ON ratings(season, rating);
  CREATE TABLE IF NOT EXISTS pvp_log (
    id INTEGER PRIMARY KEY AUTOINCREMENT, attacker INTEGER NOT NULL, defender INTEGER NOT NULL, winner INTEGER NOT NULL,
    delta_a REAL NOT NULL, delta_d REAL NOT NULL, battle_id TEXT, created INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS pvp_log_def ON pvp_log(defender, created);
  CREATE INDEX IF NOT EXISTS pvp_log_att ON pvp_log(attacker, created);
  CREATE TABLE IF NOT EXISTS kv (k TEXT PRIMARY KEY, v TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS mod_log (
    id INTEGER PRIMARY KEY AUTOINCREMENT, actor INTEGER, action TEXT NOT NULL, target INTEGER, detail TEXT, created INTEGER NOT NULL
  );`,
  // 3: Coliseu contra Gladiadores (sem conta): nome do oponente no histórico
  `ALTER TABLE pvp_log ADD COLUMN bot_name TEXT;`,
  // 4: economia (v0.10): extrato de cristais, compras com dinheiro (Google Play) e Mercado de Jogadores.
  //    Compras ficam guardadas mesmo se a conta for excluída (account_id vira NULL): são registro financeiro.
  `CREATE TABLE IF NOT EXISTS ledger (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    delta INTEGER NOT NULL, balance INTEGER NOT NULL, reason TEXT NOT NULL, created INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS ledger_account ON ledger(account_id, id);
  CREATE TABLE IF NOT EXISTS purchases (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    account_id INTEGER REFERENCES accounts(id) ON DELETE SET NULL,
    provider TEXT NOT NULL, product_id TEXT NOT NULL, token TEXT NOT NULL, order_id TEXT,
    status TEXT NOT NULL, grant_data TEXT NOT NULL, crystals INTEGER NOT NULL DEFAULT 0,
    created INTEGER NOT NULL, credited INTEGER, voided INTEGER, note TEXT,
    UNIQUE (provider, token)
  );
  CREATE INDEX IF NOT EXISTS purchases_account ON purchases(account_id, created);
  CREATE INDEX IF NOT EXISTS purchases_order ON purchases(order_id);
  CREATE TABLE IF NOT EXISTS market_offers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    kind TEXT NOT NULL, side TEXT NOT NULL, qty INTEGER NOT NULL, price INTEGER NOT NULL, unit REAL NOT NULL,
    monster TEXT, family TEXT, element TEXT, level INTEGER,
    status TEXT NOT NULL, created INTEGER NOT NULL, expires INTEGER NOT NULL, closed INTEGER, other INTEGER
  );
  CREATE INDEX IF NOT EXISTS market_open ON market_offers(status, kind, side, unit);
  CREATE INDEX IF NOT EXISTS market_account ON market_offers(account_id, status);
  CREATE INDEX IF NOT EXISTS market_expires ON market_offers(status, expires);
  CREATE TABLE IF NOT EXISTS market_log (
    id INTEGER PRIMARY KEY AUTOINCREMENT, offer INTEGER NOT NULL, kind TEXT NOT NULL, side TEXT NOT NULL,
    qty INTEGER NOT NULL, price INTEGER NOT NULL, fee INTEGER NOT NULL, seller INTEGER, buyer INTEGER, created INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS market_log_kind ON market_log(kind, created);`,
  // 5: placar dos duelos entre dois jogadores (v0.19): uma linha por par, com a conta de id menor em lo
  `CREATE TABLE IF NOT EXISTS duels (
    lo INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    hi INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    lo_wins INTEGER NOT NULL DEFAULT 0, hi_wins INTEGER NOT NULL DEFAULT 0, draws INTEGER NOT NULL DEFAULT 0,
    updated INTEGER NOT NULL,
    PRIMARY KEY (lo, hi)
  );`,
  // 6: itens no Mercado de Jogadores (v0.20: recursos, ferramentas, receitas e fabricados das profissões,
  //    e poções): lotes à venda e pedidos de compra por item ("p:<poção>" para poções)
  `ALTER TABLE market_offers ADD COLUMN item TEXT;
  ALTER TABLE market_log ADD COLUMN item TEXT;
  CREATE INDEX IF NOT EXISTS market_item ON market_offers(status, kind, item, side, unit);
  CREATE INDEX IF NOT EXISTS market_log_item ON market_log(item, created);`,
  // 7: lançamento na Google Play (v0.39): compras pendentes (Pix, boleto: status 'pending' até a Google
  //    confirmar; 'canceled' se não pagar) e quando a compra foi confirmada na Play (acked; sem
  //    confirmação em 3 dias a Google devolve o dinheiro, então o servidor tenta de novo)
  `ALTER TABLE purchases ADD COLUMN acked INTEGER;
  CREATE INDEX IF NOT EXISTS purchases_status ON purchases(provider, status);`,
  // 8: entrar com a conta Google (v0.40): o identificador da conta Google (único; contas antigas ficam
  //    sem ele). Senha e código de recuperação saíram do jogo (as colunas ficam, sem uso)
  `ALTER TABLE accounts ADD COLUMN google_sub TEXT;
  CREATE UNIQUE INDEX IF NOT EXISTS accounts_google ON accounts(google_sub);`,
  // 9: contas de convidado (v0.40): joga sem a conta Google até vincular (guest = 1 até lá) e o último
  //    acesso (last_seen: convidado sem vínculo e sem jogar há 90 dias é apagado)
  `ALTER TABLE accounts ADD COLUMN guest INTEGER NOT NULL DEFAULT 0;
  ALTER TABLE accounts ADD COLUMN last_seen INTEGER;
  CREATE INDEX IF NOT EXISTS accounts_guest ON accounts(guest, last_seen);`,
  // 10: contas de antes da v0.40 (usuário e senha) não têm conta Google e, pela 9, ficaram como contas
  //    completas: sem login nenhum, a sessão acabava e a conta se perdia, e o vínculo (só de convidado) era
  //    recusado. Viram convidadas: vinculam a conta Google em Menu › Ajustes › Conta e seguem as regras de convidado
  //    (os 90 dias contam a partir de agora). Num banco de desenvolvimento, as contas do login de teste
  //    que já existiam também viram convidadas (as novas continuam completas)
  `UPDATE accounts SET guest = 1, last_seen = COALESCE(last_seen, CAST(strftime('%s', 'now') AS INTEGER) * 1000)
  WHERE google_sub IS NULL AND guest = 0;`,
  // 11: Ranqueado (v0.50, server/ranked.js): a pontuação escondida (mmr), a posição na escada (ladder: 0 = Bronze III
  //     com 0 PdL, 100 PdL por divisão, 1800 = Mestre), o maior ranque da temporada (peak), as partidas de colocação
  //     jogadas (placed) e a proteção depois de subir de ranque (protect); e o histórico das partidas (b = 0: Gladiador)
  `CREATE TABLE IF NOT EXISTS ranked (
    account_id INTEGER PRIMARY KEY REFERENCES accounts(id) ON DELETE CASCADE,
    season INTEGER NOT NULL, mmr REAL NOT NULL, ladder INTEGER NOT NULL, peak INTEGER NOT NULL,
    placed INTEGER NOT NULL DEFAULT 0, wins INTEGER NOT NULL DEFAULT 0, losses INTEGER NOT NULL DEFAULT 0,
    protect INTEGER NOT NULL DEFAULT 0, updated INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS ranked_season ON ranked(season, placed, ladder);
  CREATE TABLE IF NOT EXISTS ranked_log (
    id INTEGER PRIMARY KEY AUTOINCREMENT, season INTEGER NOT NULL, a INTEGER NOT NULL, b INTEGER NOT NULL, winner INTEGER NOT NULL,
    delta_a INTEGER NOT NULL, delta_b INTEGER NOT NULL, bot_name TEXT, data TEXT NOT NULL, created INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS ranked_log_a ON ranked_log(a, created);
  CREATE INDEX IF NOT EXISTS ranked_log_b ON ranked_log(b, created);`,
];

// oferta do mercado: o monstro guardado volta a ser objeto
const offerRow = (r) => (r ? Object.assign(r, { monster: r.monster ? JSON.parse(r.monster) : null }) : null);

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
    accountByName: db.prepare('SELECT id, username FROM accounts WHERE username = ?'),
    accountByGoogle: db.prepare('SELECT id, username FROM accounts WHERE google_sub = ?'),
    accountById: db.prepare('SELECT id, username, created, role, muted_until, banned_until, ban_reason, guest, last_seen FROM accounts WHERE id = ?'),
    deleteAccount: db.prepare('DELETE FROM accounts WHERE id = ?'),
    // o que não tem chave estrangeira também sai quando a conta é excluída
    purgeTrades: db.prepare('DELETE FROM trades WHERE a = ? OR b = ?'),
    purgePvpLog: db.prepare('DELETE FROM pvp_log WHERE attacker = ? OR defender = ?'),
    purgeMarketLog: db.prepare('DELETE FROM market_log WHERE seller = ? OR buyer = ?'),
    deleteOldReports: db.prepare("DELETE FROM reports WHERE created < ? AND status <> 'open'"),
    deleteOldModLog: db.prepare('DELETE FROM mod_log WHERE created < ?'),
    accountsByRole: db.prepare("SELECT id, username, role FROM accounts WHERE role <> 'player'"),
    insertAccount: db.prepare('INSERT INTO accounts (username, pass_hash, created) VALUES (?, ?, ?)'),
    insertGoogleAccount: db.prepare('INSERT INTO accounts (username, pass_hash, created, google_sub) VALUES (?, ?, ?, ?)'),
    insertGuestAccount: db.prepare('INSERT INTO accounts (username, pass_hash, created, guest, last_seen) VALUES (?, ?, ?, 1, ?)'),
    linkGoogle: db.prepare('UPDATE accounts SET google_sub = ?, guest = 0 WHERE id = ? AND guest = 1'),
    touchSeen: db.prepare('UPDATE accounts SET last_seen = ? WHERE id = ?'),
    staleGuests: db.prepare('SELECT id, username FROM accounts WHERE guest = 1 AND COALESCE(last_seen, last_login, created) < ? ORDER BY id LIMIT ?'),
    touchLogin: db.prepare('UPDATE accounts SET last_login = ? WHERE id = ?'),
    insertSession: db.prepare('INSERT INTO sessions (token_hash, account_id, created, expires) VALUES (?, ?, ?, ?)'),
    sessionByHash: db.prepare('SELECT account_id, expires FROM sessions WHERE token_hash = ?'),
    extendSession: db.prepare('UPDATE sessions SET expires = ? WHERE token_hash = ?'),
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
    charByAccount: db.prepare('SELECT name, look, title FROM characters WHERE account_id = ?'),
    charByNameKey: db.prepare('SELECT c.account_id AS id, c.name, c.look, c.title FROM characters c WHERE c.name_key = ?'),
    setCharTitle: db.prepare('UPDATE characters SET title = ? WHERE account_id = ?'),
    accountFull: db.prepare('SELECT id, username, created, last_login, role, muted_until, banned_until, ban_reason FROM accounts WHERE id = ?'),
    setRole: db.prepare('UPDATE accounts SET role = ? WHERE id = ?'),
    setMute: db.prepare('UPDATE accounts SET muted_until = ? WHERE id = ?'),
    setBan: db.prepare('UPDATE accounts SET banned_until = ?, ban_reason = ? WHERE id = ?'),
    deleteSessionsOf: db.prepare('DELETE FROM sessions WHERE account_id = ? AND token_hash <> ?'),
    // correio
    insertMail: db.prepare('INSERT INTO mail (account_id, sender, subject, body, attach, created) VALUES (?, ?, ?, ?, ?, ?)'),
    listMail: db.prepare('SELECT id, sender, subject, body, attach, created, read, claimed FROM mail WHERE account_id = ? ORDER BY created DESC, id DESC LIMIT ?'),
    mailById: db.prepare('SELECT id, account_id, sender, subject, body, attach, created, read, claimed FROM mail WHERE id = ?'),
    markMailRead: db.prepare('UPDATE mail SET read = 1 WHERE id = ?'),
    markMailClaimed: db.prepare('UPDATE mail SET claimed = 1, read = 1 WHERE id = ?'),
    deleteMail: db.prepare('DELETE FROM mail WHERE id = ?'),
    unreadMail: db.prepare('SELECT COUNT(*) AS n FROM mail WHERE account_id = ? AND read = 0'),
    countMail: db.prepare('SELECT COUNT(*) AS n FROM mail WHERE account_id = ?'),
    deleteOldMail: db.prepare("DELETE FROM mail WHERE created < ? AND (claimed = 1 OR attach IS NULL)"),
    // amigos e bloqueios
    friendRow: db.prepare('SELECT a, b, status, created FROM friends WHERE (a = ? AND b = ?) OR (a = ? AND b = ?)'),
    insertFriend: db.prepare("INSERT INTO friends (a, b, status, created) VALUES (?, ?, 'pending', ?)"),
    acceptFriend: db.prepare("UPDATE friends SET status = 'accepted' WHERE a = ? AND b = ?"),
    deleteFriend: db.prepare('DELETE FROM friends WHERE (a = ? AND b = ?) OR (a = ? AND b = ?)'),
    friendsOf: db.prepare(`SELECT f.a, f.b, f.status, f.created, c.name, c.look, c.title, CASE WHEN f.a = ? THEN f.b ELSE f.a END AS other
      FROM friends f JOIN characters c ON c.account_id = (CASE WHEN f.a = ? THEN f.b ELSE f.a END)
      WHERE f.a = ? OR f.b = ? ORDER BY c.name LIMIT 200`),
    countFriends: db.prepare("SELECT COUNT(*) AS n FROM friends WHERE (a = ? OR b = ?) AND status = 'accepted'"),
    insertBlock: db.prepare('INSERT OR IGNORE INTO blocks (account_id, blocked_id, created) VALUES (?, ?, ?)'),
    deleteBlock: db.prepare('DELETE FROM blocks WHERE account_id = ? AND blocked_id = ?'),
    blocksOf: db.prepare('SELECT b.blocked_id AS id, c.name FROM blocks b JOIN characters c ON c.account_id = b.blocked_id WHERE b.account_id = ? ORDER BY c.name'),
    blockedIds: db.prepare('SELECT blocked_id AS id FROM blocks WHERE account_id = ?'),
    isBlocked: db.prepare('SELECT 1 AS x FROM blocks WHERE account_id = ? AND blocked_id = ?'),
    // denúncias, trocas e moderação
    insertReport: db.prepare('INSERT INTO reports (reporter, target, reason, context, created) VALUES (?, ?, ?, ?, ?)'),
    listReports: db.prepare(`SELECT r.id, r.reporter, r.target, r.reason, r.context, r.created, r.status, r.note, rc.name AS reporter_name, tc.name AS target_name
      FROM reports r LEFT JOIN characters rc ON rc.account_id = r.reporter LEFT JOIN characters tc ON tc.account_id = r.target
      WHERE r.status = ? ORDER BY r.created DESC LIMIT 100`),
    updateReport: db.prepare('UPDATE reports SET status = ?, handled_by = ?, handled_at = ?, note = ? WHERE id = ?'),
    recentReport: db.prepare('SELECT COUNT(*) AS n FROM reports WHERE reporter = ? AND target = ? AND created > ?'),
    insertTrade: db.prepare('INSERT INTO trades (a, b, data, created) VALUES (?, ?, ?, ?)'),
    // registros de um jogador para a equipe (v0.51): as trocas e as vendas no Mercado, com o nome de quem estava do outro lado
    tradesOf: db.prepare(`SELECT t.id, t.a, t.b, t.data, t.created, ca.name AS a_name, cb.name AS b_name FROM trades t
      LEFT JOIN characters ca ON ca.account_id = t.a LEFT JOIN characters cb ON cb.account_id = t.b
      WHERE t.a = ? OR t.b = ? ORDER BY t.id DESC LIMIT ?`),
    marketLogOf: db.prepare(`SELECT l.id, l.kind, l.side, l.qty, l.price, l.fee, l.seller, l.buyer, l.created, l.item, o.monster, cs.name AS seller_name, cbu.name AS buyer_name
      FROM market_log l LEFT JOIN market_offers o ON o.id = l.offer LEFT JOIN characters cs ON cs.account_id = l.seller LEFT JOIN characters cbu ON cbu.account_id = l.buyer
      WHERE l.seller = ? OR l.buyer = ? ORDER BY l.id DESC LIMIT ?`),
    insertModLog: db.prepare('INSERT INTO mod_log (actor, action, target, detail, created) VALUES (?, ?, ?, ?, ?)'),
    reportById: db.prepare('SELECT id, reporter, target, reason, status FROM reports WHERE id = ?'),
    reportsAgainst: db.prepare(`SELECT r.id, r.reason, r.status, r.created, rc.name AS reporter_name FROM reports r
      LEFT JOIN characters rc ON rc.account_id = r.reporter WHERE r.target = ? ORDER BY r.id DESC LIMIT ?`),
    modLogFor: db.prepare(`SELECT m.id, m.action, m.detail, m.created, ac.name AS actor_name FROM mod_log m
      LEFT JOIN characters ac ON ac.account_id = m.actor WHERE m.target = ? ORDER BY m.id DESC LIMIT ?`),
    renameChar: db.prepare('UPDATE characters SET name = ?, name_key = ? WHERE account_id = ?'),
    listModLog: db.prepare(`SELECT m.id, m.action, m.detail, m.created, ac.name AS actor_name, tc.name AS target_name
      FROM mod_log m LEFT JOIN characters ac ON ac.account_id = m.actor LEFT JOIN characters tc ON tc.account_id = m.target
      ORDER BY m.id DESC LIMIT ?`),
    // placar dos duelos (lo = conta de id menor)
    duelRow: db.prepare('SELECT lo_wins, hi_wins, draws FROM duels WHERE lo = ? AND hi = ?'),
    addDuel: db.prepare(`INSERT INTO duels (lo, hi, lo_wins, hi_wins, draws, updated) VALUES (?, ?, ?, ?, ?, ?)
      ON CONFLICT(lo, hi) DO UPDATE SET lo_wins = lo_wins + excluded.lo_wins, hi_wins = hi_wins + excluded.hi_wins, draws = draws + excluded.draws, updated = excluded.updated`),
    // ranking PvP
    ratingOf: db.prepare('SELECT account_id, season, rating, wins, losses, best, defense, updated FROM ratings WHERE account_id = ?'),
    upsertRating: db.prepare(`INSERT INTO ratings (account_id, season, rating, wins, losses, best, defense, updated) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(account_id) DO UPDATE SET season = excluded.season, rating = excluded.rating, wins = excluded.wins, losses = excluded.losses,
      best = excluded.best, defense = excluded.defense, updated = excluded.updated`),
    topRatings: db.prepare(`SELECT r.account_id AS id, r.rating, r.wins, r.losses, c.name, c.title, c.look
      FROM ratings r JOIN characters c ON c.account_id = r.account_id
      WHERE r.season = ? AND ((r.wins + r.losses) > 0 OR r.defense = 1 OR r.rating <> 1000) ORDER BY r.rating DESC, r.updated ASC LIMIT ?`),
    rankAbove: db.prepare('SELECT COUNT(*) AS n FROM ratings WHERE season = ? AND ((wins + losses) > 0 OR defense = 1 OR rating <> 1000) AND rating > ?'),
    pvpCandidates: db.prepare(`SELECT r.account_id AS id, r.rating FROM ratings r
      WHERE r.defense = 1 AND r.account_id <> ? AND r.rating BETWEEN ? AND ? ORDER BY ABS(r.rating - ?) LIMIT ?`),
    seasonRatings: db.prepare('SELECT account_id, rating, wins, losses, best, defense FROM ratings WHERE season = ?'),
    insertPvpLog: db.prepare('INSERT INTO pvp_log (attacker, defender, winner, delta_a, delta_d, battle_id, created, bot_name) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'),
    pvpLogOf: db.prepare(`SELECT l.id, l.attacker, l.defender, l.winner, l.delta_a, l.delta_d, l.battle_id, l.created, ac.name AS attacker_name, COALESCE(dc.name, l.bot_name) AS defender_name
      FROM pvp_log l LEFT JOIN characters ac ON ac.account_id = l.attacker LEFT JOIN characters dc ON dc.account_id = l.defender AND l.defender <> 0
      WHERE l.attacker = ? OR l.defender = ? ORDER BY l.id DESC LIMIT ?`),
    recentAttack: db.prepare('SELECT COUNT(*) AS n FROM pvp_log WHERE attacker = ? AND defender = ? AND created > ?'),
    // Ranqueado (v0.50, server/ranked.js)
    rankedOf: db.prepare('SELECT account_id, season, mmr, ladder, peak, placed, wins, losses, protect, updated FROM ranked WHERE account_id = ?'),
    upsertRanked: db.prepare(`INSERT INTO ranked (account_id, season, mmr, ladder, peak, placed, wins, losses, protect, updated) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(account_id) DO UPDATE SET season = excluded.season, mmr = excluded.mmr, ladder = excluded.ladder, peak = excluded.peak,
      placed = excluded.placed, wins = excluded.wins, losses = excluded.losses, protect = excluded.protect, updated = excluded.updated`),
    rankedTop: db.prepare(`SELECT r.account_id AS id, r.ladder, r.wins, r.losses, c.name, c.title, c.look
      FROM ranked r JOIN characters c ON c.account_id = r.account_id
      WHERE r.season = ? AND r.placed >= ? ORDER BY r.ladder DESC, r.updated ASC LIMIT ?`),
    rankedAbove: db.prepare('SELECT COUNT(*) AS n FROM ranked WHERE season = ? AND placed >= ? AND ladder > ?'),
    rankedSeason: db.prepare('SELECT account_id, mmr, ladder, peak, placed, wins, losses FROM ranked WHERE season = ?'),
    insertRankedLog: db.prepare('INSERT INTO ranked_log (season, a, b, winner, delta_a, delta_b, bot_name, data, created) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'),
    rankedLogOf: db.prepare(`SELECT l.id, l.a, l.b, l.winner, l.delta_a, l.delta_b, l.data, l.created, ca.name AS a_name, COALESCE(cb.name, l.bot_name) AS b_name
      FROM ranked_log l LEFT JOIN characters ca ON ca.account_id = l.a LEFT JOIN characters cb ON cb.account_id = l.b AND l.b <> 0
      WHERE l.a = ? OR l.b = ? ORDER BY l.id DESC LIMIT ?`),
    rankedPair: db.prepare('SELECT COUNT(*) AS n FROM ranked_log WHERE ((a = ? AND b = ?) OR (a = ? AND b = ?)) AND created > ?'),
    purgeRankedLog: db.prepare('DELETE FROM ranked_log WHERE a = ? OR b = ?'),
    getKv: db.prepare('SELECT v FROM kv WHERE k = ?'),
    setKv: db.prepare('INSERT INTO kv (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v'),
    charByKey: db.prepare('SELECT account_id FROM characters WHERE name_key = ?'),
    insertChar: db.prepare('INSERT INTO characters (account_id, name, name_key, look, created) VALUES (?, ?, ?, ?, ?)'),
    updateCharLook: db.prepare('UPDATE characters SET look = ? WHERE account_id = ?'),
    countAccounts: db.prepare('SELECT COUNT(*) AS n FROM accounts'),
    // extrato de cristais
    insertLedger: db.prepare('INSERT INTO ledger (account_id, delta, balance, reason, created) VALUES (?, ?, ?, ?, ?)'),
    ledgerOf: db.prepare('SELECT delta, balance, reason, created FROM ledger WHERE account_id = ? ORDER BY id DESC LIMIT ?'),
    ledgerGainSince: db.prepare('SELECT COALESCE(SUM(delta), 0) AS n FROM ledger WHERE account_id = ? AND reason = ? AND created >= ? AND delta > 0'),
    // compras com dinheiro
    purchaseByToken: db.prepare('SELECT * FROM purchases WHERE provider = ? AND token = ?'),
    purchaseById: db.prepare('SELECT * FROM purchases WHERE id = ?'),
    insertPurchase: db.prepare(`INSERT INTO purchases (account_id, provider, product_id, token, order_id, status, grant_data, crystals, created, credited)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`),
    setPurchaseStatus: db.prepare('UPDATE purchases SET status = ?, voided = ?, note = ? WHERE id = ?'),
    purchasesOf: db.prepare('SELECT id, provider, product_id, order_id, status, crystals, created, credited, voided FROM purchases WHERE account_id = ? ORDER BY id DESC LIMIT ?'),
    countPurchases: db.prepare("SELECT COUNT(*) AS n FROM purchases WHERE account_id = ? AND product_id = ? AND status = 'credited'"),
    pendingPurchases: db.prepare("SELECT * FROM purchases WHERE provider = ? AND status = 'pending' AND created >= ? ORDER BY id LIMIT 500"),
    pendingOf: db.prepare("SELECT product_id, created FROM purchases WHERE account_id = ? AND status = 'pending' AND created >= ? ORDER BY id DESC LIMIT 10"),
    creditPending: db.prepare("UPDATE purchases SET status = 'credited', order_id = COALESCE(?, order_id), grant_data = ?, crystals = ?, credited = ? WHERE id = ? AND status = 'pending'"),
    setPurchaseAcked: db.prepare('UPDATE purchases SET acked = ? WHERE id = ?'),
    unackedPurchases: db.prepare("SELECT * FROM purchases WHERE provider = ? AND status = 'credited' AND acked IS NULL AND credited >= ? ORDER BY id LIMIT 500"),
    purchasesOfProduct: db.prepare("SELECT * FROM purchases WHERE provider = ? AND product_id = ? AND status = 'credited' ORDER BY id DESC LIMIT 5000"),
    // quantos jogadores diferentes compraram cada pacote desde então (v0.47: o selo "Mais comprado" da Loja)
    salesSince: db.prepare("SELECT product_id, COUNT(DISTINCT account_id) AS n FROM purchases WHERE status = 'credited' AND created >= ? AND (provider = ? OR provider = ?) GROUP BY product_id"),
    listPurchases: db.prepare('SELECT p.*, c.name AS char_name FROM purchases p LEFT JOIN characters c ON c.account_id = p.account_id ORDER BY p.id DESC LIMIT ?'),
    // Mercado de Jogadores
    insertOffer: db.prepare(`INSERT INTO market_offers (account_id, kind, side, qty, price, unit, monster, family, element, level, item, status, created, expires)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'open', ?, ?)`),
    offerById: db.prepare('SELECT * FROM market_offers WHERE id = ?'),
    closeOffer: db.prepare('UPDATE market_offers SET status = ?, closed = ?, other = ? WHERE id = ? AND status = \'open\''),
    openOffersOf: db.prepare("SELECT * FROM market_offers WHERE account_id = ? AND status = 'open' ORDER BY id DESC"),
    closedOffersOf: db.prepare("SELECT * FROM market_offers WHERE account_id = ? AND status <> 'open' ORDER BY closed DESC LIMIT ?"),
    countOpenOffers: db.prepare("SELECT COUNT(*) AS n FROM market_offers WHERE account_id = ? AND status = 'open'"),
    bookSell: db.prepare("SELECT * FROM market_offers WHERE status = 'open' AND kind = ? AND side = 'sell' AND expires > ? ORDER BY unit ASC, id ASC LIMIT ?"),
    bookBuy: db.prepare("SELECT * FROM market_offers WHERE status = 'open' AND kind = ? AND side = 'buy' AND expires > ? ORDER BY unit DESC, id ASC LIMIT ?"),
    monsterOffers: db.prepare(`SELECT * FROM market_offers WHERE status = 'open' AND kind = 'monster' AND expires > ?
      AND (? IS NULL OR family = ?) AND (? IS NULL OR element = ?) AND level BETWEEN ? AND ? ORDER BY price ASC, id ASC LIMIT ?`),
    expiredOffers: db.prepare("SELECT * FROM market_offers WHERE status = 'open' AND expires <= ? ORDER BY expires LIMIT ?"),
    insertMarketLog: db.prepare('INSERT INTO market_log (offer, kind, side, qty, price, fee, seller, buyer, created, item) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'),
    // itens: livro de um item e o resumo (melhor preço de cada lado por item)
    bookItemSell: db.prepare("SELECT * FROM market_offers WHERE status = 'open' AND kind = 'item' AND item = ? AND side = 'sell' AND expires > ? ORDER BY unit ASC, id ASC LIMIT ?"),
    bookItemBuy: db.prepare("SELECT * FROM market_offers WHERE status = 'open' AND kind = 'item' AND item = ? AND side = 'buy' AND expires > ? ORDER BY unit DESC, id ASC LIMIT ?"),
    itemSummary: db.prepare(`SELECT item, side, COUNT(*) AS n, SUM(qty) AS qty, MIN(unit) AS lo, MAX(unit) AS hi FROM market_offers
      WHERE status = 'open' AND kind = 'item' AND expires > ? GROUP BY item, side LIMIT 2000`),
    itemStats: db.prepare("SELECT COUNT(*) AS n, SUM(qty) AS qty, SUM(price) AS price FROM market_log WHERE kind = 'item' AND item = ? AND created > ?"),
    itemTrades: db.prepare("SELECT qty, price, side, created FROM market_log WHERE kind = 'item' AND item = ? ORDER BY id DESC LIMIT ?"),
    marketStats: db.prepare('SELECT COUNT(*) AS n, SUM(qty) AS qty, SUM(price) AS price FROM market_log WHERE kind = ? AND created > ?'),
    lastTrades: db.prepare('SELECT qty, price, side, created FROM market_log WHERE kind = ? ORDER BY id DESC LIMIT ?'),
  };

  let depth = 0;
  return {
    raw: db,
    // executa fn dentro de uma transação (tudo ou nada); dentro de outra, vira um "savepoint"
    tx(fn) {
      if (depth > 0) {
        const sp = 'sp' + depth;
        db.exec('SAVEPOINT ' + sp);
        depth++;
        try { const r = fn(); db.exec('RELEASE ' + sp); return r; }
        catch (e) { db.exec('ROLLBACK TO ' + sp); db.exec('RELEASE ' + sp); throw e; }
        finally { depth--; }
      }
      db.exec('BEGIN IMMEDIATE');
      depth++;
      try { const r = fn(); db.exec('COMMIT'); return r; }
      catch (e) { db.exec('ROLLBACK'); throw e; }
      finally { depth--; }
    },
    accountByName: (name) => q.accountByName.get(name),
    accountByGoogle: (sub) => q.accountByGoogle.get(sub),
    accountById: (id) => q.accountById.get(id),
    // excluir conta: as tabelas ligadas por chave estrangeira saem juntas (ON DELETE CASCADE);
    // compras ficam sem dono (registro financeiro); denúncias e moderação saem depois de 180 dias
    deleteAccount(id) {
      q.deleteAccount.run(id);
      q.purgeTrades.run(id, id);
      q.purgePvpLog.run(id, id);
      q.purgeMarketLog.run(id, id);
      q.purgeRankedLog.run(id, id);
    },
    deleteOldModeration(before) { q.deleteOldReports.run(before); q.deleteOldModLog.run(before); },
    staff: () => q.accountsByRole.all(),
    insertAccount: (name, hash, now) => Number(q.insertAccount.run(name, hash, now).lastInsertRowid),
    insertGoogleAccount: (name, hash, now, sub) => Number(q.insertGoogleAccount.run(name, hash, now, sub).lastInsertRowid),
    // contas de convidado (v0.40): nascem sem conta Google; vincular liga uma (e deixa de ser convidado)
    insertGuestAccount: (name, hash, now) => Number(q.insertGuestAccount.run(name, hash, now, now).lastInsertRowid),
    linkGoogle: (id, sub) => q.linkGoogle.run(sub, id).changes > 0,
    touchSeen: (id, now) => q.touchSeen.run(now, id),
    // convidados sem vínculo e sem acessar desde `before` (os mais antigos primeiro)
    staleGuests: (before, limit) => q.staleGuests.all(before, limit || 500),
    touchLogin: (id, now) => q.touchLogin.run(now, id),
    insertSession: (hash, accountId, now, expires) => q.insertSession.run(hash, accountId, now, expires),
    sessionByHash: (hash) => q.sessionByHash.get(hash),
    extendSession: (hash, expires) => q.extendSession.run(expires, hash),
    deleteSession: (hash) => q.deleteSession.run(hash),
    deleteExpiredSessions: (now) => q.deleteExpiredSessions.run(now),
    loadPlayer(accountId) {
      const row = q.playerData.get(accountId);
      return row ? JSON.parse(row.data) : null;
    },
    // grava o progresso; o extrato de cristais do comando (p._ledger, que não vai no JSON) entra junto
    savePlayer(accountId, data, now) {
      const led = data && data._ledger;
      if (led && led.length) for (const e of led) q.insertLedger.run(accountId, e.delta, e.balance, e.reason, now);
      if (led) led.length = 0;
      q.upsertPlayer.run(accountId, JSON.stringify(data), now);
    },
    deletePlayer: (accountId) => { q.deletePlayer.run(accountId); q.deleteBattles.run(accountId); },
    insertBattle: (rec, now) => q.insertBattle.run(rec.id, rec.accountId, rec.kind, rec.status, JSON.stringify(rec), now),
    loadBattle(id) {
      const row = q.battleById.get(id);
      return row ? Object.assign(JSON.parse(row.data), { status: row.status, accountId: row.account_id }) : null;
    },
    saveBattle: (rec) => q.updateBattle.run(rec.status, JSON.stringify(rec), rec.id),
    closeOpenBattles: (accountId) => q.closeOpenBattles.run(accountId),
    deleteOldBattles: (before) => q.deleteOldBattles.run(before),
    // personagem: { name, look, title }
    characterByAccount(accountId) {
      const row = q.charByAccount.get(accountId);
      return row ? { name: row.name, look: JSON.parse(row.look), title: row.title || null } : null;
    },
    // personagem pelo nome (chave sem acento/maiúscula): { id, name, look, title }
    characterByKey(key) {
      const row = q.charByNameKey.get(key);
      return row ? { id: row.id, name: row.name, look: JSON.parse(row.look), title: row.title || null } : null;
    },
    setCharacterTitle: (accountId, title) => q.setCharTitle.run(title, accountId),
    accountFull: (id) => q.accountFull.get(id),
    setRole: (id, role) => q.setRole.run(role, id),
    setMute: (id, until) => q.setMute.run(until, id),
    setBan: (id, until, reason) => q.setBan.run(until, reason, id),
    deleteOtherSessions: (id, keepHash) => q.deleteSessionsOf.run(id, keepHash || ''),
    // correio: attach = { gold, potions: {}, items: {}, titles: [] }
    insertMail: (accountId, m, now) => Number(q.insertMail.run(accountId, m.sender, m.subject, m.body, m.attach ? JSON.stringify(m.attach) : null, now).lastInsertRowid),
    listMail: (accountId, limit) => q.listMail.all(accountId, limit || 50).map((r) => Object.assign(r, { attach: r.attach ? JSON.parse(r.attach) : null, read: !!r.read, claimed: !!r.claimed })),
    mailById(id) { const r = q.mailById.get(id); return r ? Object.assign(r, { attach: r.attach ? JSON.parse(r.attach) : null, read: !!r.read, claimed: !!r.claimed }) : null; },
    markMailRead: (id) => q.markMailRead.run(id),
    markMailClaimed: (id) => q.markMailClaimed.run(id),
    deleteMail: (id) => q.deleteMail.run(id),
    unreadMail: (accountId) => q.unreadMail.get(accountId).n,
    countMail: (accountId) => q.countMail.get(accountId).n,
    deleteOldMail: (before) => q.deleteOldMail.run(before),
    // amigos: pedido de a para b ('pending') ou amizade ('accepted')
    friendRow: (a, b) => q.friendRow.get(a, b, b, a) || null,
    insertFriend: (a, b, now) => q.insertFriend.run(a, b, now),
    acceptFriend: (a, b) => q.acceptFriend.run(a, b),
    deleteFriend: (a, b) => q.deleteFriend.run(a, b, b, a),
    friendsOf: (id) => q.friendsOf.all(id, id, id, id).map((r) => ({ id: r.other, name: r.name, look: JSON.parse(r.look), title: r.title || null, status: r.status, incoming: r.status === 'pending' && r.b === id, created: r.created })),
    countFriends: (id) => q.countFriends.get(id, id).n,
    insertBlock: (id, other, now) => q.insertBlock.run(id, other, now),
    deleteBlock: (id, other) => q.deleteBlock.run(id, other),
    blocksOf: (id) => q.blocksOf.all(id),
    blockedIds: (id) => q.blockedIds.all(id).map((r) => r.id),
    isBlocked: (id, other) => !!q.isBlocked.get(id, other),
    // duelos: placar de id contra other ({ w, l, d } do ponto de vista de id); winner = id da conta vencedora (0 = empate)
    duelRecord(id, other) {
      const r = q.duelRow.get(Math.min(id, other), Math.max(id, other));
      if (!r) return { w: 0, l: 0, d: 0 };
      return id < other ? { w: r.lo_wins, l: r.hi_wins, d: r.draws } : { w: r.hi_wins, l: r.lo_wins, d: r.draws };
    },
    addDuel(a, b, winner, now) {
      const lo = Math.min(a, b), hi = Math.max(a, b);
      q.addDuel.run(lo, hi, winner === lo ? 1 : 0, winner === hi ? 1 : 0, winner ? 0 : 1, now);
    },
    insertReport: (reporter, target, reason, context, now) => Number(q.insertReport.run(reporter, target, reason, context, now).lastInsertRowid),
    listReports: (status) => q.listReports.all(status || 'open'),
    updateReport: (id, status, handler, now, note) => q.updateReport.run(status, handler, now, note || null, id),
    recentReport: (reporter, target, since) => q.recentReport.get(reporter, target, since).n,
    insertTrade: (a, b, data, now) => q.insertTrade.run(a, b, JSON.stringify(data), now),
    tradesOf: (id, limit) => q.tradesOf.all(id, id, limit || 30).map((r) => Object.assign(r, { data: JSON.parse(r.data) })),
    marketLogOf: (id, limit) => q.marketLogOf.all(id, id, limit || 30).map((r) => Object.assign(r, { monster: r.monster ? JSON.parse(r.monster) : null })),
    insertModLog: (actor, action, target, detail, now) => q.insertModLog.run(actor, action, target, detail || null, now),
    reportById: (id) => q.reportById.get(id) || null,
    reportsAgainst: (id, limit) => q.reportsAgainst.all(id, limit || 20),
    modLogFor: (id, limit) => q.modLogFor.all(id, limit || 20),
    renameCharacter: (id, name, key) => q.renameChar.run(name, key, id),
    listModLog: (limit) => q.listModLog.all(limit || 50),
    // ranking PvP
    ratingOf: (id) => q.ratingOf.get(id) || null,
    saveRating: (r, now) => q.upsertRating.run(r.account_id, r.season, r.rating, r.wins, r.losses, r.best, r.defense ? 1 : 0, now),
    topRatings: (season, limit) => q.topRatings.all(season, limit || 50).map((r) => Object.assign(r, { look: JSON.parse(r.look) })),
    rankAbove: (season, rating) => q.rankAbove.get(season, rating).n,
    pvpCandidates: (self, lo, hi, center, limit) => q.pvpCandidates.all(self, lo, hi, center, limit),
    seasonRatings: (season) => q.seasonRatings.all(season),
    insertPvpLog: (e, now) => q.insertPvpLog.run(e.attacker, e.defender, e.winner, e.deltaA, e.deltaD, e.battleId || null, now, e.defenderName || null),
    pvpLogOf: (id, limit) => q.pvpLogOf.all(id, id, limit || 20),
    recentAttack: (a, d, since) => q.recentAttack.get(a, d, since).n,
    // Ranqueado (v0.50)
    rankedOf: (id) => q.rankedOf.get(id) || null,
    saveRanked: (r, now) => q.upsertRanked.run(r.account_id, r.season, r.mmr, Math.round(r.ladder), Math.round(r.peak), r.placed, r.wins, r.losses, r.protect, now),
    rankedTop: (season, placed, limit) => q.rankedTop.all(season, placed, limit || 50).map((r) => Object.assign(r, { look: JSON.parse(r.look) })),
    rankedAbove: (season, placed, ladder) => q.rankedAbove.get(season, placed, ladder).n,
    rankedSeason: (season) => q.rankedSeason.all(season),
    insertRankedLog: (e, now) => Number(q.insertRankedLog.run(e.season, e.a, e.b, e.winner, e.deltaA, e.deltaB, e.botName || null, JSON.stringify(e.data || {}), now).lastInsertRowid),
    rankedLogOf: (id, limit) => q.rankedLogOf.all(id, id, limit || 20).map((r) => Object.assign(r, { data: JSON.parse(r.data) })),
    rankedPair: (a, b, since) => q.rankedPair.get(a, b, b, a, since).n,
    getKv(k) { const r = q.getKv.get(k); return r ? JSON.parse(r.v) : null; },
    setKv: (k, v) => q.setKv.run(k, JSON.stringify(v)),
    characterNameTaken: (key) => !!q.charByKey.get(key),
    insertCharacter: (accountId, name, key, look, now) => q.insertChar.run(accountId, name, key, JSON.stringify(look), now),
    updateCharacterLook: (accountId, look) => q.updateCharLook.run(JSON.stringify(look), accountId),
    countAccounts: () => q.countAccounts.get().n,
    ledgerOf: (id, limit) => q.ledgerOf.all(id, limit || 30),
    // cristais ganhos com um motivo desde uma hora (v0.51: os do Passe de 30 Dias já pegos, para o estorno)
    ledgerGainSince: (id, reason, since) => q.ledgerGainSince.get(id, reason, since).n,
    // compras com dinheiro: grant_data = JSON do que foi entregue
    purchaseByToken(provider, token) { const r = q.purchaseByToken.get(provider, token); return r ? Object.assign(r, { grant: JSON.parse(r.grant_data) }) : null; },
    purchaseById(id) { const r = q.purchaseById.get(id); return r ? Object.assign(r, { grant: JSON.parse(r.grant_data) }) : null; },
    insertPurchase: (e, now) => Number(q.insertPurchase.run(e.accountId, e.provider, e.productId, e.token, e.orderId || null, e.status, JSON.stringify(e.grant || {}), e.crystals || 0, now, e.status === 'credited' ? now : null).lastInsertRowid),
    setPurchaseStatus: (id, status, now, note) => q.setPurchaseStatus.run(status, status === 'voided' ? now : null, note || null, id),
    purchasesOf: (id, limit) => q.purchasesOf.all(id, limit || 30),
    countPurchases: (id, productId) => q.countPurchases.get(id, productId).n,
    // compras pendentes (Pix, boleto) e confirmação na Play (v0.39)
    pendingPurchases: (provider, since) => q.pendingPurchases.all(provider, since).map((r) => Object.assign(r, { grant: JSON.parse(r.grant_data) })),
    pendingOf: (id, since) => q.pendingOf.all(id, since || 0),
    creditPending: (id, e, now) => q.creditPending.run(e.orderId || null, JSON.stringify(e.grant || {}), e.crystals || 0, now, id).changes > 0,
    setPurchaseAcked: (id, now) => q.setPurchaseAcked.run(now, id),
    unackedPurchases: (provider, since) => q.unackedPurchases.all(provider, since).map((r) => Object.assign(r, { grant: JSON.parse(r.grant_data) })),
    purchasesOfProduct: (provider, productId) => q.purchasesOfProduct.all(provider, productId),
    salesSince: (since, providers) => q.salesSince.all(since, providers[0], providers[1] || providers[0]),
    listPurchases: (limit) => q.listPurchases.all(limit || 50),
    // Mercado de Jogadores
    insertOffer: (o, now) => Number(q.insertOffer.run(o.accountId, o.kind, o.side, o.qty, o.price, o.unit, o.monster ? JSON.stringify(o.monster) : null,
      o.family || null, o.element || null, o.level || 0, o.item || null, now, o.expires).lastInsertRowid),
    offerById: (id) => offerRow(q.offerById.get(id)),
    closeOffer: (id, status, now, other) => q.closeOffer.run(status, now, other || null, id).changes > 0,
    openOffersOf: (id) => q.openOffersOf.all(id).map(offerRow),
    closedOffersOf: (id, limit) => q.closedOffersOf.all(id, limit || 20).map(offerRow),
    countOpenOffers: (id) => q.countOpenOffers.get(id).n,
    book: (kind, side, now, limit) => (side === 'sell' ? q.bookSell : q.bookBuy).all(kind, now, limit || 30).map(offerRow),
    monsterOffers: (f, now, limit) => q.monsterOffers.all(now, f.family || null, f.family || null, f.element || null, f.element || null, f.minLevel || 1, f.maxLevel || 100, limit || 40).map(offerRow),
    expiredOffers: (now, limit) => q.expiredOffers.all(now, limit || 50).map(offerRow),
    insertMarketLog: (e, now) => q.insertMarketLog.run(e.offer, e.kind, e.side, e.qty, e.price, e.fee, e.seller || null, e.buyer || null, now, e.item || null),
    bookItem: (item, side, now, limit) => (side === 'sell' ? q.bookItemSell : q.bookItemBuy).all(item, now, limit || 30).map(offerRow),
    itemSummary: (now) => q.itemSummary.all(now),
    itemStats: (item, since) => q.itemStats.get(item, since),
    itemTrades: (item, limit) => q.itemTrades.all(item, limit || 8),
    marketStats: (kind, since) => q.marketStats.get(kind, since),
    lastTrades: (kind, limit) => q.lastTrades.all(kind, limit || 10),
    close: () => db.close(),
  };
}

module.exports = { openDb };
