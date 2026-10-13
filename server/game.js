'use strict';
// =============================================================
// Regras autoritativas do jogo.
// O aparelho só PEDE ("lutar com estes monstros contra este encontro",
// "usar esta poção", "escolhi a opção 2 da conversa"); o servidor
// confere tudo, sorteia, simula a luta, aplica as recompensas e grava.
// Nada que o aparelho envia é aceito como resultado. Cada comando roda
// inteiro numa transação do banco.
//
// Mundo: monstros vêm do mapa (server/world.js), lojas, laboratório e
// cura são NPCs — o servidor confere se o jogador está perto deles.
// =============================================================

const crypto = require('crypto');
const { HttpError, linkNeeded } = require('./auth');
const { createStory, QUEST_ACTS } = require('./story');
const { createProgress } = require('./progress');
const { createSocial } = require('./social');
const { createPvp } = require('./pvp');
const { createBosses } = require('./bosses');
const { createChallenge } = require('./challenge');
const { createRanked } = require('./ranked');
const { createModeration } = require('./moderation');
const { createStore } = require('./store');
const { createMarket } = require('./market');
const { createPayments } = require('./payments');
const { createSeason } = require('./season');
const { createJobs } = require('./jobs');
const { createEvents } = require('./events');

const MAX_TEAM = 3;
const SANDBOX_MAX_SIMS = 200;
const STATE_VERSION = 5;   // v0.43: traço natural + traços de batalha (os vínculos de antes viram traços do par); v0.44: etapas novas do tutorial; v0.46: marca de docilizado (trava das trocas)
// nomes de monstros: letras (com acento), números, espaço, hífen e apóstrofo. Desde a v0.51 só as letras do alfabeto
// latino e os algarismos de 0 a 9: letras de outros alfabetos imitam as nossas (o "а" cirílico faz um "Samu" igual ao
// de outro jogador) e os caracteres de preenchimento (Hangul Filler) deixavam o nome em branco
const NAME_RE = /^[\p{Script=Latin}0-9][\p{Script=Latin}0-9 '-]{0,13}$/u;
// nome do personagem (público, único): 3 a 16 letras, números, espaço, _ ou -
const CHAR_NAME_RE = /^[\p{Script=Latin}0-9][\p{Script=Latin}0-9 _-]{2,15}$/u;
// nomes que imitam a equipe: no começo do nome (desde sempre) e, desde a v0.51, em qualquer palavra dele ("Oficial
// Admin"); as palavras longas também dentro de outra ("OSistema")
const RESERVED_NAMES = ['admin', 'administrador', 'administracao', 'moderador', 'moderacao', 'mod', 'gm', 'sistema', 'servidor', 'suporte', 'beastarena', 'staff', 'equipe'];
function reservedName(name, key) {
  const words = String(name).split(/[\s_-]+/).map(nameKey).filter(Boolean);
  return RESERVED_NAMES.some((r) => key.startsWith(r) || (r.length >= 7 && key.includes(r))
    || words.some((w) => w === r || (r.length >= 4 && w.startsWith(r))));
}

const { nameKey } = require('./names');
const { asCreature } = require('./content');

function createGame({ db, G, dev, content, world, payments: paymentsOpts, duelWatchMs, fightWatchMs, rankedTimes, serverLog }) {
  const E = G.ECONOMY;
  const C = () => content();
  const rand = () => crypto.randomBytes(4).readUInt32LE(0) / 4294967296;     // [0, 1)
  const newSeed = () => crypto.randomBytes(4).readUInt32LE(0);
  const newId = (prefix) => prefix + crypto.randomBytes(9).toString('base64url');
  const clone = (x) => JSON.parse(JSON.stringify(x));
  const fail = (status, msg) => { throw new HttpError(status, msg); };
  // H: ferramentas compartilhadas com os módulos (progresso, social, PvP, bosses, moderação)
  const H = { db, G, dev, world, C, fail, clone, rand, newSeed, newId, E, MAX_TEAM, duelWatchMs, serverLog: serverLog || (() => []) };
  // lutas contra chefes e contra jogadores (v0.45, pedido do dono do jogo: sem pular nem acelerar): a tela mostra a
  // luta inteira na velocidade normal e o servidor espera o tempo dela antes da próxima ação dessa luta (outra luta no
  // Coliseu, outra tentativa da Caçada, docilizar o chefe vencido): nem um aparelho modificado pula. fightWatchMs: o
  // tempo fixo nos testes (0 = sem espera)
  const fightUntil = new Map();     // conta -> quando a luta de agora termina na tela (ms)
  let fightWatch = fightWatchMs;
  H.watchFight = (accountId, secs) => {
    const ms = typeof fightWatch === 'number' ? fightWatch : Math.ceil((secs || 0) * 1000);
    if (fightUntil.size > 5000) { const t = Date.now(); for (const [id, at] of fightUntil) if (at <= t) fightUntil.delete(id); }
    if (ms > 0) fightUntil.set(accountId, Date.now() + ms);
  };
  H.needFightOver = (ctx) => {
    const left = (fightUntil.get(ctx.account.id) || 0) - Date.now();
    if (left > 0) fail(409, 'A luta ainda está acontecendo: espere ela terminar (' + Math.ceil(left / 1000) + ' s).');
  };
  // auras (cosmético) dos monstros de uma luta: [[progresso, [ids dos monstros na luta]], ...] -> { id: aura }
  // (só a tela usa; o motor ignora)
  H.auraMap = (pairs) => {
    const out = {};
    const t = Date.now();
    for (const [p, ids] of pairs) { const a = p && G.cosmeticOn(p, 'aura', t); if (a) for (const id of ids) out[id] = a; }
    return Object.keys(out).length ? out : undefined;
  };
  const progress = createProgress(H);
  H.progress = progress;
  const jobs = createJobs(H);
  H.jobs = jobs;
  const season = createSeason(H);
  H.season = season;
  const events = createEvents(H);
  H.events = events;
  const story = createStory({ G, content, fail, progress });
  H.story = story;
  const pvp = createPvp(H);
  H.pvp = pvp;
  const bosses = createBosses(H);
  H.bosses = bosses;   // (a Caçada aos Soberanos também aparece na lista de eventos: server/events.js)
  const moderation = createModeration(H);
  H.moderation = moderation;

  // ---------------- validação de argumentos ----------------
  const str = (v, what, max = 64) => {
    if (typeof v !== 'string' || !v || v.length > max) fail(400, what + ' inválido.');
    return v;
  };
  const int = (v, what, lo, hi) => {
    if (!Number.isInteger(v) || v < lo || v > hi) fail(400, what + ' inválido.');
    return v;
  };
  const oneOf = (v, list, what) => {
    if (!list.includes(v)) fail(400, what + ' inválido.');
    return v;
  };
  const cleanName = (v) => {
    if (typeof v !== 'string') fail(400, 'Nome inválido.');
    const n = v.normalize('NFC').trim().replace(/\s+/g, ' ');
    if (!NAME_RE.test(n)) fail(400, 'Nome: de 1 a 14 letras, números, espaço, hífen ou apóstrofo.');
    if (!moderation.nameOk(n)) fail(400, 'Esse nome não é permitido. Escolha outro.');
    return n;
  };
  const cleanCharName = (v) => {
    if (typeof v !== 'string') fail(400, 'Nome inválido.');
    const n = v.normalize('NFC').trim().replace(/\s+/g, ' ');
    if (!CHAR_NAME_RE.test(n)) fail(400, 'Nome do personagem: de 3 a 16 letras, números, espaço, _ ou -.');
    const key = nameKey(n);
    if (key.length < 3) fail(400, 'Nome curto demais.');
    if (reservedName(n, key)) fail(400, 'Esse nome é reservado. Escolha outro.');
    if (!moderation.nameOk(n)) fail(400, 'Esse nome não é permitido. Escolha outro.');
    return { name: n, key };
  };
  const checkLook = (look) => {
    if (!G.validLook(look)) fail(400, 'Aparência inválida.');
    const out = {};
    for (const k of G.AVATAR_KEYS) out[k] = look[k];
    return out;
  };

  // ---------------- jogador ----------------
  // progresso de versões antigas ganha os campos novos
  function upgrade(p) {
    if (!p || p.phase !== 'playing') return p;
    if (!p.flags) p.flags = {};
    if (!p.quests) p.quests = {};
    if (!p.given) p.given = {};
    if (p.world === undefined) p.world = null;
    if (p.talk === undefined) p.talk = null;
    // a Caçada aos Soberanos antiga (vencer os 8 Soberanos de novo) virou a caçada diária (v0.33): quem estava no meio
    // dela fica sem a missão (quem terminou continua com ela e com o título)
    if (p.quests.cacada_aos_soberanos && !p.quests.cacada_aos_soberanos.done) delete p.quests.cacada_aos_soberanos;
    progress.init(p);
    pvp.init(p);
    jobs.init(p);
    jobs.regenSync(p);   // regeneração fora da luta (joias): conta o tempo desde a última vez
    season.sync(p);      // o passe é o da temporada de agora (a tela lê dele o premium e o bônus de XP)
    // aprimoramentos antigos (até a v0.14) viram estrelas das partes; chefes docilizados antes da v0.15 viram a
    // criatura única do chefe (modelo, kit e tamanho de docilizado); habilidade que saiu do leque da parte (v0.16:
    // cada raça só com as suas funções-chave) troca pela do leque mais parecida com a função do monstro
    if (p.monsters) for (const id in p.monsters) {
      const m = p.monsters[id];
      G.migratePartLv(m);
      G.fitPools(m);
      progress.fitTraits(p, m);   // (v0.43) um traço natural, os de batalha aprendidos, os em uso e os feitos
      // Soberano docilizado antes da v0.17: ganha as suas cores (fixas, tiradas do id), como os sorteados agora
      if (m.model && m.origin && m.origin.type === 'regional' && !G.bossTintOk(m.tint)) m.tint = G.rollBossTint(G.makeRng(G.hashString(m.id)));
      const def = m.origin && m.origin.boss && has(C().bosses, m.origin.boss) ? C().bosses[m.origin.boss] : null;
      if (def && def.model && m.model !== def.model) {
        asCreature(G, m, def.model);
        const size = G.BOSS_PORTES[G.BOSS_MODELS[def.model].porte].tamed;
        m.weight = G.round1(m.weight * (size / m.size) * (size / m.size));
        m.size = size;
      }
    }
    // v0.43: os vínculos de antes (Companheiros, Apaixonados) viram traços de batalha do par, em uso se houver espaço
    if ((p.v || 0) < 3 && p.bonds && p.monsters) {
      const skip = [];
      for (const key of Object.keys(p.bonds)) {
        const bd = p.bonds[key], [a, b] = key.split('|');
        if (bd && bd.type && has(G.BATTLE_TRAITS, bd.type) && has(p.monsters, a) && has(p.monsters, b)) progress.learnBond(p, p.monsters[a], p.monsters[b], bd.type, skip);
      }
    }
    // v0.44 (tutorial de todas as mecânicas): etapas novas nos Primeiros passos (comprar no Empório, a lição do
    // Laboratório) e no capítulo 2 (o barco logo depois do Mateo); quem estava no meio delas fica na mesma etapa de
    // antes (as novas que ficaram para trás não voltam; o barco ainda é pedido antes da Dama das Águas)
    if ((p.v || 0) < 4 && p.quests) {
      const shift = (id, map) => {
        const st = p.quests[id];
        if (st && !st.done && Number.isInteger(st.step) && st.step >= 0 && st.step < map.length) st.step = map[st.step];
      };
      shift('primeiros_passos', [0, 2, 3, 5]);
      shift('cap2_rio', [0, 2, 3, 4, 5, 6, 7, 8]);
    }
    // v0.46 (trava das trocas): os monstros de antes ganham a marca de docilizado com poção (m.caught) pelo bestiário:
    // de cada raça e elemento, tantos quantos o jogador docilizou, dos de nível mais baixo para cima (os iniciais
    // nunca; o que veio de troca ou do Mercado, quase sempre não)
    if ((p.v || 0) < 5 && p.monsters) {
      const left = {};
      for (const fam of Object.keys(p.dex || {})) {
        const t = (p.dex[fam] && p.dex[fam].tamed) || {};
        for (const el of Object.keys(t)) left[fam + '|' + el] = t[el];
      }
      // (os iniciais entregues também contaram no bestiário)
      for (const sp of C().world.starters || []) if (p.given && p.given['starter:' + sp.id]) left[sp.family + '|' + sp.element] = (left[sp.family + '|' + sp.element] || 0) - 1;
      const list = Object.values(p.monsters).filter((m) => m && !m.starter).sort((a, b) => (a.level || 1) - (b.level || 1));
      for (const m of list) { const k = m.family + '|' + m.element; if (left[k] > 0) { m.caught = true; left[k]--; } }
    }
    p.v = STATE_VERSION;
    return p;
  }
  const need = (ctx) => {
    if (!ctx.p || ctx.p.phase !== 'playing') fail(409, 'Comece o jogo com a sua equipe inicial antes.');
    return ctx.p;
  };
  // só chaves próprias: um id como "__proto__" não pode alcançar Object.prototype
  const has = (obj, key) => typeof key === 'string' && Object.prototype.hasOwnProperty.call(obj, key);
  const own = (p, id) => {
    if (!has(p.monsters, id)) fail(404, 'Monstro não encontrado na sua coleção.');
    return p.monsters[id];
  };
  const teamMons = (p) => p.team.map((id) => p.monsters[id]).filter(Boolean);
  // Teto das lutas (LEVEL_CAP em js/battle.js): o monstro mais forte do outro lado pode estar no máximo 10 níveis
  // acima do monstro mais fraco que vai lutar. levelCapFail: confere os que lutam; levelCapReach: algum monstro da
  // equipe (sem nocaute) consegue enfrentar esses inimigos? (para recusar o encontro antes de ele começar)
  const levelCapFail = (fighters, enemies) => {
    const i = G.levelCapIssue(fighters, enemies);
    if (i) fail(409, 'Forte demais para a sua equipe: o inimigo tem nível ' + i.max + ' e o seu monstro mais fraco, nível ' + i.min
      + '. Cada monstro enfrenta até ' + G.LEVEL_CAP + ' níveis acima dele (aqui, até o nível ' + i.cap + '): tire da luta os de nível mais baixo.');
  };
  const levelCapReach = (p, enemies) => teamMons(p).some((m) => !m.ko && m.hpFrac > 0 && !G.levelCapIssue([m], enemies));
  const levelCapRefuse = (p, enemies, what) => {
    if (levelCapReach(p, enemies)) return;
    const max = Math.max(...enemies.map((m) => m.level || 1));
    fail(409, what + ' (nível ' + max + ') é forte demais para a sua equipe: cada monstro enfrenta até ' + G.LEVEL_CAP + ' níveis acima dele. Volte com monstros a partir do nível ' + (max - G.LEVEL_CAP) + '.');
  };
  H.levelCapFail = levelCapFail;
  H.levelCapRefuse = levelCapRefuse;
  function addMonster(p, m) {
    if (m.hpFrac == null) m.hpFrac = 1;
    G.migratePartLv(m);
    G.fitPools(m);
    // (v0.43) traços no formato de hoje; numa troca, os aprendidos e os feitos vêm junto, os vínculos com a equipe
    // de antes não (o parceiro não está aqui)
    progress.fitTraits(p, m);
    p.monsters[m.id] = m;
    if (p.team.length < MAX_TEAM) { p.team.push(m.id); return 'team'; }
    p.reserve.push(m.id);
    return 'reserve';
  }
  const bondKey = (a, b) => (a < b ? a + '|' + b : b + '|' + a);
  function battleBonds(p, ids) {
    const out = {};
    for (let i = 0; i < ids.length; i++) {
      for (let j = i + 1; j < ids.length; j++) {
        const bd = p.bonds[bondKey(ids[i], ids[j])];
        // (v0.43) o vínculo é um traço de batalha do par: vale se pelo menos um dos dois o usa
        if (bd && bd.type && progress.bondInUse(p, ids[i], ids[j], bd.type)) out[bondKey(ids[i], ids[j])] = bd.type;
      }
    }
    return out;
  }
  // monstro inicial (igual para todos, conteudo/mundo.json › starters): uma vez por jogador
  function giveStarter(p, id, notes) {
    const spec = has(C().world.starterMons, id) ? C().world.starterMons[id] : null;
    if (!spec || p.given['starter:' + id]) return null;
    const m = clone(spec);
    m.id = newId('m');
    p.given['starter:' + id] = true;
    p.flags['inicial_' + id] = true;
    const where = addMonster(p, m);
    progress.tamed(p, m);
    const role = G.monsterRole(m);
    if (notes) notes.push('Você recebeu ' + m.name + (role ? ' (' + G.ROLES[role].name + ')' : '') + (where === 'team' ? '!' : ' (foi para a reserva)!'));
    return m;
  }
  function newPlayer(starter) {
    const p = {
      v: STATE_VERSION, phase: 'playing', created: Date.now(), gold: E.startGold, potions: clone(E.startPotions),
      monsters: {}, team: [], reserve: [], bonds: {}, trainersBeaten: {},
      stats: { battles: 0, wins: 0, losses: 0, docilized: 0 },
      trainerSeed: newSeed() % 100000, encounter: null,
      flags: {}, quests: {}, given: {}, world: null, talk: null,
    };
    progress.init(p);
    pvp.init(p);
    jobs.init(p);
    addMonster(p, starter);
    progress.tamed(p, starter);
    if (starter.starter) { p.given['starter:' + starter.starter] = true; p.flags['inicial_' + starter.starter] = true; }
    return p;
  }
  // os monstros iniciais (os mesmos para todos): desde a v0.41 os três vêm juntos ao começar (starter.choose)
  const starterList = () => (C().world.starters || []).map((s) => C().world.starterMons[s.id]).filter(Boolean);
  const character = (ctx) => (ctx.char !== undefined ? ctx.char : (ctx.char = db.characterByAccount(ctx.account.id)));
  // presença no mundo (mapa/célula atuais); sem o mundo aberto não dá para interagir com ele
  const here = (ctx) => world.presence(ctx.account.id);
  const needWorld = (ctx) => {
    const pos = here(ctx);
    if (!pos) fail(409, 'Você precisa estar no mundo para isso (conectando...).');
    return pos;
  };
  const needRole = (ctx, role, what) => {
    needWorld(ctx);
    const npc = world.nearRole(ctx.account.id, role);
    if (!npc) fail(409, 'Vá até ' + what + ' para isso.');
    return npc;
  };
  const storyCtx = (ctx) => ({ charName: (character(ctx) || {}).name, rand, here: here(ctx), giveStarter });

  // ---------------- batalhas ----------------
  // A luta roda com as mesmas opções que o aparelho usa para reproduzi-la
  function simulate(setup) {
    return G.runToEnd(new G.Battle(Object.assign(clone(setup), { headless: true })));
  }
  // estado no fim da última luta registrada (luta inicial + revanches)
  function replay(rec) {
    const b = simulate(rec.setup);
    for (let i = 0; i < rec.refights; i++) { b.refight(E.refightHpFrac, rec.pick); G.runToEnd(b); }
    return b;
  }
  // revanches da docilização (v0.51): a luta de cada batalha fica guardada depois de cada tentativa e a próxima continua
  // dali, em vez de refazer do zero a luta e todas as revanches (o custo crescia a cada tentativa: com ~120, um pedido
  // travava o servidor por quase um segundo). Sem a guardada (o servidor reiniciou), refaz uma vez; e cada selvagem
  // aceita até REFIGHT_MAX tentativas (depois da última revanche ele foge), para refazer nunca custar muito
  const REFIGHT_MAX = 50, REFIGHT_KEEP = 200;
  const refightCache = new Map();   // id da batalha -> { n: revanches já lutadas, b: a luta nesse ponto }
  function battleAt(rec) {
    const c = refightCache.get(rec.id);
    refightCache.delete(rec.id);
    return c && c.n === rec.refights ? c.b : replay(rec);
  }
  function keepBattle(rec, b) {
    refightCache.set(rec.id, { n: rec.refights, b });
    if (refightCache.size > REFIGHT_KEEP) refightCache.delete(refightCache.keys().next().value);
  }
  const outcome = (b) => ({
    winner: b.winner, endReason: b.endReason, checksum: G.battleChecksum(b),
    fighters: b.realFighters().map((f) => ({ uid: f.uid, side: f.side, ko: f.ko, hpFrac: f.maxHp > 0 ? G.clamp(f.hp / f.maxHp, 0, 1) : 0 })),
  });
  // vida e nocaute continuam depois da luta
  function persistHp(p, b) {
    for (const f of b.realFighters(0)) {
      const m = p.monsters[f.uid];
      if (!m) continue;
      m.ko = f.ko;
      m.hpFrac = f.ko ? 0 : G.clamp(f.hp / f.maxHp, 0.01, 1);
    }
  }
  // recompensas da vitória (uma vez por batalha; revanches não dão de novo)
  function reward(p, rec, b) {
    const won = b.winner === 0;
    p.stats.battles++;
    if (won) p.stats.wins++; else p.stats.losses++;
    const parts = rec.participants.map((id) => p.monsters[id]).filter(Boolean);
    for (const m of parts) { m.battles = (m.battles || 0) + 1; if (won) m.wins = (m.wins || 0) + 1; }
    // vínculos: lutar junto muitas vezes (v0.43: o par aprende o traço de batalha do vínculo)
    const newBonds = [], newTraits = [];
    for (let i = 0; i < parts.length; i++) {
      for (let j = i + 1; j < parts.length; j++) {
        const key = bondKey(parts[i].id, parts[j].id);
        const bd = p.bonds[key] || (p.bonds[key] = { count: 0, type: null });
        bd.count++;
        if (!bd.type && bd.count >= G.BOND_TUNING.battlesToBond && rand() < G.BOND_TUNING.bondChancePerBattle) {
          bd.type = rand() < 0.5 ? 'companions' : 'lovers';
          newBonds.push({ a: parts[i].name, b: parts[j].name, type: bd.type });
          progress.learnBond(p, parts[i], parts[j], bd.type, newTraits);
        }
      }
    }
    // traços de batalha (v0.43): os feitos de cada um nesta luta (a do servidor) e o que aprendeu com eles
    const ctxDeeds = { won, boss: false, pack: rec.setup.mode === 'pack', time: b.fightTime || 0 };
    for (const m of parts) {
      progress.fitTraits(p, m);
      progress.recordDeeds(m, b.fighters.find((f) => f.uid === m.id && f.side === 0 && !f.isClone), ctxDeeds);
      progress.learnFromDeeds(p, m, newTraits);
    }
    const out = { won, gold: 0, dna: 0, xp: null, firstWin: false, newBonds, newTraits };
    if (!won) return out;
    const enemies = rec.setup.teamB;
    // bando: rende como um Alfa do nível médio do bando vezes ECONOMY.packMult (v0.42: bem mais difícil que o Alfa)
    const packN = rec.setup.mode === 'pack' ? enemies.length : 1;
    const packMult = rec.setup.mode === 'pack' ? E.packMult : 1;
    // XP pela diferença de nível (v0.24): cada inimigo comparado ao monstro mais fraco que lutou (levelXpMult)
    const teamMin = Math.min(...parts.map((m) => m.level));
    const rawSum = enemies.reduce((s, m) => s + G.xpForEnemy(m.level), 0);
    const lvSum = enemies.reduce((s, m) => s + G.xpForEnemy(m.level) * G.levelXpMult(teamMin, m.level), 0) / packN;
    const gapMult = rawSum > 0 ? Math.round(lvSum * packN / rawSum * 100) / 100 : 1;
    const beatenBefore = rec.trainerId && p.trainersBeaten[rec.trainerId];
    // bônus de XP (Loja de Cristais, passe premium e assinatura, somados) e os de ouro e DNA da Loja de Cristais
    const xpB = progress.xpBonus(p), goldMult = progress.boostMult(p, 'gold'), dnaMult = progress.boostMult(p, 'dna');
    // o selvagem é um Alfa (vale por 3): rende mais; revanche contra treinador rende metade
    const kindMult = rec.kind === 'trainer' ? E.xpTrainerMult * (beatenBefore ? E.rematchXpMult : 1) : rec.kind === 'wild' ? E.wildAlphaMult * packMult : 1;
    const share = G.xpShare(lvSum * kindMult, parts.length) * xpB.mult;
    out.xpBonus = xpB.parts;
    if (gapMult < 1) out.xpLevel = { min: teamMin, mult: gapMult };   // a tela explica a XP menor
    out.xp = parts.map((m) => {
      const f = b.realFighters(0).find((x) => x.uid === m.id);
      const amount = Math.round(share * (f && f.ko ? E.xpKoMult : 1));
      const before = m.level;
      const r = G.addXp(m, amount);
      progress.leveled(p, m);
      return { id: m.id, name: m.name, amount, before, after: m.level, gained: r.levelsGained };
    });
    // ouro e DNA pelo nível dos inimigos (v0.36: crescem mais rápido que o nível; G.battleGold, G.battleDna)
    const avgLv = enemies.reduce((s, m) => s + m.level, 0) / enemies.length;
    let gold = rec.kind === 'trainer' ? G.battleGold(avgLv, 'trainer') * enemies.length : G.battleGold(avgLv, 'wild') * E.wildAlphaMult * packMult;
    if (beatenBefore) gold *= E.rematchGoldMult;
    let dna = enemies.reduce((s, m) => s + G.battleDna(m.level, rec.kind), 0) / packN * (rec.kind === 'wild' ? E.wildAlphaMult * packMult : 1);
    if (beatenBefore) dna *= E.rematchGoldMult;
    out.gold = Math.round(gold * goldMult);
    out.dna = Math.round(dna * dnaMult);
    progress.gainGold(p, out.gold);
    progress.gainDna(p, out.dna);
    // cristais (v0.36): uma chance por luta, que sobe com o nível dos inimigos (revanche contra treinador: metade)
    const wc = G.winCrystals(avgLv, rec.kind === 'trainer' ? 'trainer' : 'wild');
    if (wc.chance > 0 && rand() < wc.chance * (beatenBefore ? E.rematchGoldMult : 1)) {
      out.crystals = wc.n;
      progress.gainCrystals(p, wc.n, 'vitória (nível ' + Math.round(avgLv) + ')');
    }
    out.boosts = progress.boostWin(p);
    if (rec.trainerId) { out.firstWin = !beatenBefore; p.trainersBeaten[rec.trainerId] = true; p.stats.trainerWins++; }
    out.passXp = progress.passXp(p, rec.kind === 'trainer' ? 'trainer' : 'wild');
    if (out.passXp) out.pass = season.progressOf(p);   // a tela mostra quanto falta para o próximo nível do passe
    return out;
  }
  function ownBattle(ctx, id) {
    str(id, 'Batalha', 40);
    const rec = db.loadBattle(id);
    if (!rec || rec.accountId !== ctx.account.id) fail(404, 'Batalha não encontrada.');
    return rec;
  }
  function checkFighters(p, ids) {
    if (!Array.isArray(ids) || ids.length < 1 || ids.length > MAX_TEAM || new Set(ids).size !== ids.length) fail(400, 'Escolha de 1 a 3 monstros.');
    for (const id of ids) {
      const m = own(p, id);
      if (!p.team.includes(id)) fail(409, m.name + ' não está na equipe ativa.');
      if (m.ko || !(m.hpFrac > 0)) fail(409, m.name + ' está nocauteado. Cure com a Curandeira.');
    }
  }
  const checkBiome = (b) => oneOf(b, G.BIOME_IDS, 'Local');
  // arena desenhada (conteudo/arenas) vai inteira na montagem da luta: o aparelho reproduz igual
  function arenaLayout(id) {
    const a = id && C().arenas[id];
    return a ? { id: a.id, name: a.name, biome: a.biome, bgSeed: a.bgSeed, zones: clone(a.zones), props: clone(a.props) } : null;
  }
  // equipe de um NPC treinador (sempre a mesma para o mesmo NPC). Nas regiões avançadas (e nos
  // líderes) o treinador monta a equipe com estratégia: compara vários monstros para cada vaga
  // (funções que se completam, traço que combina com a função, elementos que reagem)
  function npcTeam(npc) {
    const t = npc.trainer;
    if (!t.team) return clone(G.generateTrainerTeam(t.biome, t.idx));
    const rng = G.makeRng(t.seed);
    const biome = t.biome || (npc.map && C().maps[npc.map] ? C().maps[npc.map].biome : 'forest');
    const tier = Math.min(3, G.regionTier(biome) + (t.leader ? 1 : 0));
    return clone(G.planTeam(t.team.length, G.TRAINER_PLAN[tier], (i) => {
      const spec = t.team[i];
      const m = G.generateMonster({ family: spec.family, level: spec.level, element: spec.element || null, biome, rng });
      return tier >= 2 ? G.withAffinityTrait(m) : m;
    }));
  }
  function trainerEncounter(npc) {
    const map = npc.map ? C().maps[npc.map] : null;
    return {
      id: newId('e'), kind: 'trainer', npc: npc.id, trainerKey: npc.trainer.key, name: npc.name, look: npc.look,
      leader: !!npc.trainer.leader, team: npcTeam(npc), biome: npc.trainer.biome || (map ? map.biome : 'forest'),
      map: npc.map, arena: npc.arena || (map && map.arena) || null, created: Date.now(),
    };
  }
  // sai do encontro atual (o monstro do mapa volta a ficar livre)
  function dropEncounter(ctx) {
    const enc = ctx.p && ctx.p.encounter;
    if (enc && enc.worldMon) world.releaseMonster(ctx.account.id, enc.worldMon);
    if (ctx.p) ctx.p.encounter = null;
  }
  function questNotes(ctx, ev) {
    const notes = [];
    if (story.event(ctx.p, ev, notes, here(ctx))) ctx.dirty = true;
    return notes;
  }

  // ---------------- Arena de Testes (só no modo de desenvolvimento) ----------------
  function sandboxTeam(p, cfg, rng) {
    if (!cfg || typeof cfg !== 'object') fail(400, 'Configuração inválida.');
    const size = int(cfg.size, 'Tamanho', 1, 3);
    if (cfg.source === 'mine') {
      if (!p || p.phase !== 'playing') fail(409, 'Você ainda não tem equipe.');
      return teamMons(p).slice(0, size).map((m) => Object.assign(clone(m), { hpFrac: 1, ko: false }));
    }
    const level = int(cfg.level, 'Nível', 1, G.MAX_LEVEL);
    const family = cfg.family === 'any' ? null : oneOf(cfg.family, G.FAMILY_IDS, 'Família');
    const element = cfg.element === 'any' ? null : oneOf(cfg.element, G.ELEMENT_IDS, 'Elemento');
    const trait = cfg.trait === 'any' ? null : oneOf(cfg.trait, G.TRAIT_IDS, 'Traço');
    const out = [];
    for (let i = 0; i < size; i++) out.push(clone(G.generateMonster({ rng, level, family, element, traits: trait ? [trait] : null })));
    return out;
  }
  function sandboxBonds(A, bond) {
    if (bond === 'none' || A.length < 2) return {};
    oneOf(bond, ['companions', 'lovers'], 'Vínculo');
    return { [bondKey(A[0].id, A[1].id)]: bond };
  }
  // equipes da Arena de Testes vêm do aparelho (só valem ali): confere o formato
  function sandboxTeamArg(list) {
    if (!Array.isArray(list) || list.length < 1 || list.length > MAX_TEAM) fail(400, 'Equipe inválida.');
    return list.map((m) => {
      if (!m || typeof m !== 'object' || !G.FAMILY_IDS.includes(m.family) || !G.ELEMENT_IDS.includes(m.element)) fail(400, 'Monstro inválido.');
      const fam = G.FAMILIES[m.family];
      const okParts = m.parts && G.PART_SLOTS.every((s) => Number.isInteger(m.parts[s]) && fam.parts[s][m.parts[s]]);
      const okAbs = m.abilities && ['basic', 'passive', 'special1', 'special2'].every((k) => has(G.ABILITIES, m.abilities[k]));
      const okStats = m.baseStats && G.STAT_KEYS.every((k) => Number.isFinite(m.baseStats[k]));
      if (!okParts || !okAbs || !okStats || !Array.isArray(m.traits) || !m.traits.every((t) => G.TRAIT_IDS.includes(t))) fail(400, 'Monstro inválido.');
      return G.cleanUpgrades(Object.assign(clone(m), { hpFrac: 1, ko: false }));
    });
  }

  // ---------------- comandos ----------------
  const Cmd = {};

  Cmd['state'] = () => ({});

  // personagem do jogador (antes do primeiro monstro)
  Cmd['char.create'] = (ctx, a) => {
    if (character(ctx)) fail(409, 'Você já tem um personagem.');
    const { name, key } = cleanCharName(a.name);
    const look = checkLook(a.look);
    if (db.characterNameTaken(key)) fail(409, 'Esse nome já está em uso. Escolha outro.');
    db.insertCharacter(ctx.account.id, name, key, look, Date.now());
    ctx.char = { name, look };
    return { character: ctx.char };
  };
  Cmd['char.look'] = (ctx, a) => {
    const ch = character(ctx);
    if (!ch) fail(409, 'Crie seu personagem primeiro.');
    const look = checkLook(a.look);
    db.updateCharacterLook(ctx.account.id, look);
    ctx.char = { name: ch.name, look };
    ctx.after = () => world.refreshCharacter(ctx.account.id, ctx.char);
    return { character: ctx.char };
  };

  // os monstros iniciais: iguais para todos (tanque, dano e suporte). Desde a v0.41 (pedido do dono do jogo) os três vêm
  // juntos ao começar, sem tela de escolha: o aparelho chama starter.choose logo depois de criar o personagem
  // (starter.options fica para quem quiser ver a lista antes). O Guia e a Curandeira ainda entregam o que faltar a quem
  // começou antes da v0.41 (giveStarter não entrega duas vezes)
  Cmd['starter.options'] = (ctx) => {
    if (!character(ctx)) fail(409, 'Crie seu personagem primeiro.');
    if (ctx.p && ctx.p.phase === 'playing') fail(409, 'Você já tem um jogo em andamento.');
    if (!ctx.p) { ctx.p = { phase: 'starter' }; ctx.dirty = true; }
    return { options: starterList(), first: 0 };
  };
  Cmd['starter.choose'] = (ctx, a) => {
    if (!character(ctx)) fail(409, 'Crie seu personagem primeiro.');
    if (ctx.p && ctx.p.phase !== 'starter') fail(409, 'Você já tem um jogo em andamento.');
    const list = starterList();
    if (!list.length) fail(500, 'Monstros iniciais não configurados.');
    const m = clone(list[0]);
    m.id = newId('m');
    if (a.name != null && a.name !== '') m.name = cleanName(a.name);
    ctx.p = newPlayer(m);
    // os outros dois iniciais já vêm juntos (v0.41)
    for (const s of (C().world.starters || []).slice(1)) giveStarter(ctx.p, s.id, null);
    const notes = [];
    if (C().world.startQuest) story.startQuest(ctx.p, C().world.startQuest, notes);
    ctx.dirty = true;
    return { monster: m, team: ctx.p.team.map((id) => ctx.p.monsters[id].name), notes };
  };
  Cmd['account.reset'] = (ctx) => {
    db.deletePlayer(ctx.account.id);
    ctx.p = null;
    ctx.after = () => world.kick(ctx.account.id, 'reset', 'Progresso apagado.');
    return {};
  };

  Cmd['team.move'] = (ctx, a) => {
    const p = need(ctx);
    own(p, a.id);
    if (a.to === 'reserve') {
      if (!p.team.includes(a.id)) fail(409, 'Esse monstro não está na equipe.');
      if (p.team.length <= 1) fail(409, 'A equipe precisa de pelo menos 1 monstro.');
      p.team = p.team.filter((x) => x !== a.id);
      p.reserve.push(a.id);
    } else if (a.to === 'team') {
      if (!p.reserve.includes(a.id)) fail(409, 'Esse monstro não está na reserva.');
      if (p.team.length >= MAX_TEAM) fail(409, 'A equipe já tem 3 monstros.');
      p.reserve = p.reserve.filter((x) => x !== a.id);
      p.team.push(a.id);
    } else fail(400, 'Destino inválido.');
    ctx.dirty = true;
    return {};
  };
  Cmd['team.swap'] = (ctx, a) => {
    const p = need(ctx);
    own(p, a.inId); own(p, a.outId);
    if (!p.reserve.includes(a.inId) || !p.team.includes(a.outId)) fail(409, 'Troca inválida.');
    p.team = p.team.map((x) => (x === a.outId ? a.inId : x));
    p.reserve = p.reserve.filter((x) => x !== a.inId);
    p.reserve.push(a.outId);
    ctx.dirty = true;
    return {};
  };
  Cmd['monster.rename'] = (ctx, a) => {
    const p = need(ctx);
    own(p, a.id).name = cleanName(a.name);
    ctx.dirty = true;
    return {};
  };
  Cmd['monster.release'] = (ctx, a) => {
    const p = need(ctx);
    const m = own(p, a.id);
    if (Object.keys(p.monsters).length <= 1) fail(409, 'Você não pode ficar sem monstros.');
    const dna = G.releaseDna(m);
    progress.gainDna(p, dna);
    p.stats.released++;
    delete p.monsters[a.id];
    p.team = p.team.filter((x) => x !== a.id);
    p.reserve = p.reserve.filter((x) => x !== a.id);
    for (const k of Object.keys(p.bonds)) if (k.split('|').includes(a.id)) delete p.bonds[k];
    if (!p.team.length && p.reserve.length) p.team.push(p.reserve.shift());
    ctx.dirty = true;
    return { dna };
  };

  // loja e laboratório são NPCs: é preciso estar perto deles
  // o que um vendedor vende: a lista "shop" do NPC ou, sem ela, todas as poções e consumíveis (menos as que só o
  // Fabricante faz e as garantidas, que são só da Loja de Cristais)
  const shopCatalog = (npc) => (npc && Array.isArray(npc.shop) ? npc.shop
    : G.POTION_IDS.filter((id) => !G.POTIONS[id].craft && !G.POTIONS[id].crystalOnly && !G.POTIONS[id].bound).concat(G.ITEM_IDS.filter((id) => G.ITEMS[id].kind === 'consumable' && G.ITEMS[id].price > 0)));
  // o nível do monstro mais forte do jogador (a loja de poções abre cada uma a partir do nível dela, v0.42)
  const topMonsterLevel = (p) => Math.max(1, ...Object.values(p.monsters || {}).map((m) => m.level || 1));
  Cmd['shop.list'] = (ctx) => {
    const p = need(ctx);
    const npc = needRole(ctx, 'shop', 'um vendedor');
    const top = topMonsterLevel(p);
    return { top, catalog: shopCatalog(npc).map((id) => (G.POTIONS[id]
      ? { id, type: 'potion', name: G.POTIONS[id].name, price: G.POTIONS[id].price, desc: G.POTIONS[id].desc, color: G.POTIONS[id].color, level: G.potionShopLevel(id), locked: top < G.potionShopLevel(id) || undefined }
      : { id, type: 'item', name: G.ITEMS[id].name, price: G.ITEMS[id].price, desc: G.ITEMS[id].desc, color: G.ITEMS[id].color })) };
  };
  Cmd['shop.buy'] = (ctx, a) => {
    const p = need(ctx);
    const npc = needRole(ctx, 'shop', 'um vendedor');
    const id = a.potion != null ? a.potion : a.item;
    if (typeof id !== 'string' || !shopCatalog(npc).includes(id)) fail(400, 'Esse vendedor não tem isso.');
    const isPotion = has(G.POTIONS, id);
    const def = isPotion ? G.POTIONS[id] : G.ITEMS[id];
    if (isPotion && topMonsterLevel(p) < G.potionShopLevel(id)) fail(409, def.name + ' só sai na loja quando um monstro seu chegar ao nível ' + G.potionShopLevel(id) + '.');
    const n = int(a.qty, 'Quantidade', 1, 10);
    const cost = def.price * n;
    if (p.gold < cost) fail(409, 'Ouro insuficiente.');
    p.gold -= cost;
    if (isPotion) p.potions[id] = (p.potions[id] || 0) + n; else progress.addItem(p, id, n);
    ctx.dirty = true;
    return { bought: n };
  };
  // ---------------- Laboratório (DNA): mutação e melhorias ----------------
  const spendOn = (p, m, cost) => { progress.spendDna(p, cost); m.dnaSpent = (m.dnaSpent || 0) + cost; };
  Cmd['lab.mutate'] = (ctx, a) => {
    const p = need(ctx);
    needRole(ctx, 'lab', 'um laboratório de mutação');
    const m = own(p, a.id);
    if (m.model || (m.origin && m.origin.type === 'global')) fail(409, m.name + ' é uma criatura única: não pode sofrer mutação.');
    const slot = oneOf(a.slot, G.PART_SLOTS, 'Parte');
    const opts = G.FAMILIES[m.family].parts[slot];
    const idx = int(a.idx, 'Opção de parte', 0, opts.length - 1);
    if (m.parts[slot] === idx) fail(409, 'O monstro já tem essa parte.');
    // a habilidade do novo leque é escolhida pelo jogador (sem escolha: sorteada, como na natureza)
    let ability = null;
    if (a.ability != null) {
      if (slot === 'special' || typeof a.ability !== 'string' || !opts[idx].pool.includes(a.ability)) fail(400, 'Essa habilidade não está no leque dessa parte.');
      ability = a.ability;
    }
    const cost = G.mutationCost(m, slot);
    spendOn(p, m, cost);
    G.mutatePart(m, slot, idx, G.makeRng(newSeed()), ability);
    // o nível (estrelas) é do tipo de parte: a parte nova já entra com ele
    p.stats.mutations++;
    progress.dailyTask(p, 'lab');
    ctx.dirty = true;
    return { monster: m, cost };
  };
  // montar a build: trocar a habilidade por outra do leque da parte atual (as estrelas da parte continuam)
  Cmd['lab.skill'] = (ctx, a) => {
    const p = need(ctx);
    needRole(ctx, 'lab', 'um laboratório de mutação');
    const m = own(p, a.id);
    if (m.model || (m.origin && m.origin.type === 'global')) fail(409, m.name + ' é uma criatura única: as habilidades dele não mudam.');
    const slot = oneOf(a.slot, ['body', 'head', 'arms', 'legs'], 'Parte');
    const pool = G.partPool(m, slot);
    if (typeof a.ability !== 'string' || !pool.includes(a.ability)) fail(400, 'Essa habilidade não está no leque dessa parte.');
    const abSlot = G.SLOT_ABILITY[slot];
    if (m.abilities[abSlot] === a.ability) fail(409, m.name + ' já usa essa habilidade.');
    const cost = G.skillCost(m);
    spendOn(p, m, cost);
    m.abilities[abSlot] = a.ability;
    p.stats.upgrades++;
    progress.dailyTask(p, 'lab');
    ctx.dirty = true;
    return { monster: m, cost };
  };
  // reforço de atributo: +4% por nível (até 5), sem passar do teto da família
  Cmd['lab.gene'] = (ctx, a) => {
    const p = need(ctx);
    needRole(ctx, 'lab', 'um laboratório de mutação');
    const m = own(p, a.id);
    const key = oneOf(a.stat, G.STAT_KEYS, 'Atributo');
    const cost = G.geneCost(m, key);
    if (cost == null) fail(409, 'Esse atributo já está no reforço máximo.');
    const d = G.familyStatDef(m.family, key);
    if (G.computeStats(m)[key] >= d.cap) fail(409, 'Esse atributo já está no teto da família.');
    spendOn(p, m, cost);
    m.genes = Object.assign({}, m.genes || {}, { [key]: G.geneLevel(m, key) + 1 });
    p.stats.upgrades++;
    progress.dailyTask(p, 'lab');
    ctx.dirty = true;
    return { monster: m, cost };
  };
  // reprogramar traço: escolhe o traço principal (slot 0) ou o segundo (slot 1; null tira o segundo)
  // o traço natural (v0.43: um só, o cérebro): outro da família, com DNA; trancado, não muda
  Cmd['lab.trait'] = (ctx, a) => {
    const p = need(ctx);
    needRole(ctx, 'lab', 'um laboratório de mutação');
    const m = own(p, a.id);
    progress.fitTraits(p, m);
    if (m.natLock) fail(409, 'O traço natural de ' + m.name + ' está trancado: destranque antes de trocar.');
    const allowed = Object.keys(G.FAMILIES[m.family].traitWeights || {}).filter((t) => G.TRAITS[t]);
    const trait = oneOf(a.trait, allowed, 'Traço');
    if (m.traits[0] === trait) fail(409, 'O monstro já tem esse traço.');
    const cost = G.traitCost(m);
    spendOn(p, m, cost);
    m.traits = [trait];
    p.stats.upgrades++;
    progress.dailyTask(p, 'lab');
    ctx.dirty = true;
    return { monster: m, cost };
  };
  // traço de batalha em uso (v0.43): num dos espaços, um traço que o monstro já aprendeu (ou nenhum), com DNA; o espaço
  // trancado não muda. Nunca aceite um traço que o monstro não aprendeu
  Cmd['lab.btrait'] = (ctx, a) => {
    const p = need(ctx);
    needRole(ctx, 'lab', 'um laboratório de mutação');
    const m = own(p, a.id);
    progress.fitTraits(p, m);
    const slot = int(a.slot, 'Espaço', 0, G.BTRAIT_SLOTS - 1);
    const cur = m.btraits[slot] || null;
    if (cur && cur.lock) fail(409, 'Esse traço de batalha está trancado: destranque antes de trocar.');
    let entry = null;
    if (a.trait != null) {
      if (typeof a.trait !== 'string' || !m.learned.includes(a.trait)) fail(400, m.name + ' ainda não aprendeu esse traço.');
      if (m.btraits.some((bt, i) => i !== slot && G.btraitKey(bt) === a.trait)) fail(409, 'Esse traço já está no outro espaço.');
      const [id, partner] = a.trait.split(':');
      entry = Object.assign({ id }, partner ? { partner } : null);
    }
    if (G.btraitKey(cur) === G.btraitKey(entry)) fail(409, 'O espaço já tem esse traço.');
    if (!entry && !cur) fail(409, 'O espaço já está vazio.');
    const cost = G.traitCost(m);
    spendOn(p, m, cost);
    if (entry) {
      entry.at = Date.now();
      if (slot < m.btraits.length) m.btraits[slot] = entry; else m.btraits.push(entry);
    } else m.btraits.splice(slot, 1);
    p.stats.upgrades++;
    progress.dailyTask(p, 'lab');
    ctx.dirty = true;
    return { monster: m, cost };
  };
  // trancar e destrancar um traço (v0.43; de graça e em qualquer lugar): trancado, o de batalha nunca sai sozinho
  // quando o monstro aprende outro, e nenhum muda no Laboratório até destrancar. slot: 'n' (natural), 0 ou 1
  Cmd['trait.lock'] = (ctx, a) => {
    const p = need(ctx);
    const m = own(p, a.id);
    progress.fitTraits(p, m);
    const lock = !!a.lock;
    if (a.slot === 'n') m.natLock = lock;
    else {
      const slot = int(a.slot, 'Espaço', 0, G.BTRAIT_SLOTS - 1);
      if (!m.btraits[slot]) fail(409, 'Esse espaço está vazio.');
      if (lock) m.btraits[slot].lock = true; else delete m.btraits[slot].lock;
    }
    ctx.dirty = true;
    return { monster: m };
  };
  // nível da parte (1 a 5 estrelas): vale para o tipo de parte (cabeça, braços, pernas/cauda, corpo, parte especial),
  // então trocar a parte mantém as estrelas. Efeitos em PART_LV (js/data/items.js)
  Cmd['lab.part'] = (ctx, a) => {
    const p = need(ctx);
    needRole(ctx, 'lab', 'um laboratório de mutação');
    const m = own(p, a.id);
    const slot = oneOf(a.slot, G.PART_LV_SLOTS, 'Parte');
    G.migratePartLv(m);
    const cost = G.partLvCost(m, slot);
    if (cost == null) fail(409, 'Essa parte já está no nível máximo (' + G.PART_LV_MAX + ' estrelas).');
    spendOn(p, m, cost);
    m.partLv = Object.assign({}, m.partLv || {}, { [slot]: G.partLv(m, slot) + 1 });
    p.stats.upgrades++;
    progress.dailyTask(p, 'lab');
    ctx.dirty = true;
    return { monster: m, cost };
  };

  // ---------------- NPCs e história ----------------
  Cmd['npc.talk'] = (ctx, a) => {
    const p = need(ctx);
    const id = str(a.npc, 'NPC', 40);
    if (!has(C().npcs, id)) fail(404, 'NPC desconhecido.');
    needWorld(ctx);
    if (!world.nearNpc(ctx.account.id, id)) fail(409, 'Chegue mais perto para conversar.');
    const out = story.talk(p, storyCtx(ctx), id);
    ctx.dirty = true;
    return { dialog: out.dialog, notes: out.notes, healed: !!out.healed };
  };
  Cmd['npc.choose'] = (ctx, a) => {
    const p = need(ctx);
    if (!p.talk || !p.talk.npc) fail(409, 'Nenhuma conversa em andamento.');
    if (!world.nearNpc(ctx.account.id, p.talk.npc)) {
      p.talk = null;
      ctx.dirty = true;
      ctx.keepOnFail = true;
      fail(409, 'Você se afastou da conversa.');
    }
    const out = story.choose(p, storyCtx(ctx), int(a.i, 'Opção', 0, 20));
    ctx.dirty = true;
    const res = { dialog: out.dialog, notes: out.notes, healed: !!out.healed, open: out.open || null };
    if (out.battle) {
      if (!teamMons(p).some((m) => !m.ko)) fail(409, 'Todos os monstros da equipe estão nocauteados. Cure-os antes de lutar.');
      const enc = trainerEncounter(out.npc);
      levelCapRefuse(p, enc.team, 'A equipe de ' + enc.name);
      dropEncounter(ctx);
      db.closeOpenBattles(ctx.account.id);
      p.encounter = enc;
      p.talk = null;
      res.dialog = null;
      res.encounter = p.encounter;
    }
    if (out.teleport) {
      const t = out.teleport;
      // Ilha dos Desafios (v0.37): o barco só leva grupos de 2 ou mais jogadores
      if (C().maps[t.map] && C().maps[t.map].challenge && world.partySize(ctx.account.id) < G.CHALLENGE_PLAYERS) {
        fail(409, C().maps[t.map].name + ': só levo grupos de ' + G.CHALLENGE_PLAYERS + ' ou mais jogadores. Monte um grupo no menu Social e volte aqui!');
      }
      p.talk = null;
      res.dialog = null;
      p.world = { map: t.map, x: t.x, y: t.y, channel: 1 };
      ctx.after = () => world.teleport(ctx.account.id, t.map, t.x, t.y);
    }
    return res;
  };
  Cmd['npc.leave'] = (ctx) => {
    const p = need(ctx);
    if (p.talk) { p.talk = null; ctx.dirty = true; }
    return {};
  };
  // o diário: as missões e, depois de vencer A Verdade, a Caçada aos Soberanos do dia (v0.33, server/bosses.js)
  Cmd['quests.log'] = (ctx) => {
    const p = need(ctx), here = world.presence(ctx.account.id);
    const quests = story.log(p, here);
    const hunt = bosses.huntLog(p, here);
    if (hunt) quests.push(hunt);
    return { quests };
  };

  // volta para a cidade (ponto de retorno) — fora de combate
  Cmd['world.recall'] = (ctx) => {
    const p = need(ctx);
    if (p.encounter) fail(409, 'Termine ou saia do encontro antes.');
    if (!world.canRecall(ctx.account.id)) fail(429, 'Espere um pouco para voltar de novo.');
    const map = C().maps[C().world.recallMap];
    p.world = { map: map.id, x: map.spawn[0], y: map.spawn[1], channel: 1 };
    p.talk = null;
    ctx.dirty = true;
    ctx.after = () => { world.markRecall(ctx.account.id); world.teleport(ctx.account.id, map.id, map.spawn[0], map.spawn[1]); };
    return { map: map.id };
  };

  // Viagem rápida: para um lugar já visitado, por cristais (grátis para assinantes). Os estabelecimentos
  // ficam na vila (entra-se pela porta) e a vila é de graça pelo "Voltar à vila".
  const travelPlaces = (p) => Object.keys(p.maps || {}).filter((id) => has(C().maps, id) && !C().maps[id].private && id !== C().world.recallMap);
  Cmd['world.places'] = (ctx) => {
    const p = need(ctx);
    const here = world.presence(ctx.account.id);
    return {
      places: travelPlaces(p).map((id) => ({ id, name: C().maps[id].name, biome: C().maps[id].biome, here: !!(here && here.map === id) })),
      price: G.TRAVEL.price, free: G.subActive(p, Date.now()),
    };
  };
  Cmd['world.travel'] = (ctx, a) => {
    const p = need(ctx);
    const map = typeof a.map === 'string' && has(C().maps, a.map) ? C().maps[a.map] : fail(404, 'Lugar desconhecido.');
    if (map.private) fail(409, 'Os estabelecimentos ficam na vila: entre pela porta.');
    if (map.id === C().world.recallMap) fail(409, 'Para a vila, use "Voltar à vila" (de graça).');
    if (!p.maps || !p.maps[map.id]) fail(409, 'Você ainda não conhece esse lugar.');
    if (p.encounter) fail(409, 'Termine ou saia do encontro antes.');
    const here = world.presence(ctx.account.id);
    if (!here) fail(409, 'Entre no mundo antes de viajar.');
    if (here.map === map.id) fail(409, 'Você já está aí.');
    if (!world.canRecall(ctx.account.id)) fail(429, 'Espere um pouco para viajar de novo.');
    const free = G.subActive(p, Date.now());
    if (!free) progress.spendCrystals(p, G.TRAVEL.price, 'viagem rápida: ' + map.name);
    p.world = { map: map.id, x: map.spawn[0], y: map.spawn[1], channel: 1 };
    p.talk = null;
    ctx.dirty = true;
    ctx.after = () => { world.markRecall(ctx.account.id); world.teleport(ctx.account.id, map.id, map.spawn[0], map.spawn[1]); };
    return { map: map.id, free, notes: ['Viagem rápida: ' + map.name + (free ? ' (grátis para assinantes).' : ' (−' + G.TRAVEL.price + ' cristais).')] };
  };

  // ---------------- encontros e batalhas ----------------
  // encontro com um monstro do mapa: chamado pelo mundo quando o jogador chega perto dele
  function engage(account, wm) {
    return db.tx(() => {
      const ctx = { account, p: upgrade(db.loadPlayer(account.id)), dirty: false };
      const p = need(ctx);
      if (!teamMons(p).some((m) => !m.ko)) fail(409, 'Todos os monstros da equipe estão nocauteados. Cure-os antes de lutar.');
      levelCapRefuse(p, wm.pack || [wm.mon], wm.pack ? 'Esse bando' : 'Esse monstro');
      if (p.encounter && p.encounter.worldMon && p.encounter.worldMon !== wm.id) world.releaseMonster(account.id, p.encounter.worldMon);
      db.closeOpenBattles(account.id);
      p.encounter = { id: newId('e'), kind: 'wild', biome: wm.biome, map: wm.map, monster: clone(wm.mon), pack: wm.pack ? clone(wm.pack) : null, worldMon: wm.id, spawn: wm.spawn, arena: wm.arena, created: Date.now() };
      p.talk = null;
      for (const m of wm.pack || [wm.mon]) progress.seen(p, m);
      db.savePlayer(account.id, p, Date.now());
      return { encounter: p.encounter, state: p };
    });
  }
  // o jogador entrou num mapa (missões do tipo "vá até...")
  function visit(account, mapId) {
    return db.tx(() => {
      const p = upgrade(db.loadPlayer(account.id));
      if (!p || p.phase !== 'playing') return [];
      const notes = [];
      // lugares conhecidos (destinos da viagem rápida)
      let dirty = false;
      if (!p.maps) p.maps = {};
      if (!p.maps[mapId]) { p.maps[mapId] = Date.now(); dirty = true; }
      if (story.event(p, { type: 'visit', map: mapId }, notes, { map: mapId })) dirty = true;
      if (dirty) db.savePlayer(account.id, p, Date.now());
      return notes;
    });
  }

  Cmd['encounter.leave'] = (ctx) => {
    need(ctx);
    dropEncounter(ctx);
    ctx.dirty = true;
    return {};
  };

  // luta decidida aqui; o aparelho recebe a montagem + semente para reproduzi-la
  Cmd['battle.start'] = (ctx, a) => {
    const p = need(ctx);
    const enc = p.encounter;
    if (!enc || enc.id !== a.encounterId) fail(409, 'Esse encontro não existe mais.');
    checkFighters(p, a.monsterIds);
    if (enc.kind === 'wild' && enc.worldMon && !world.holdsMonster(ctx.account.id, enc.worldMon)) {
      p.encounter = null;
      ctx.dirty = true;
      ctx.keepOnFail = true;
      fail(409, 'Esse monstro não está mais esperando por você.');
    }
    // bando: todos contra a equipe (mesma dificuldade do Alfa, ver PACK em js/battle.js)
    const enemies = enc.kind === 'wild' ? (enc.pack || [enc.monster]) : enc.team;
    levelCapFail(a.monsterIds.map((id) => p.monsters[id]), enemies);
    const arena = arenaLayout(enc.arena);
    db.closeOpenBattles(ctx.account.id);
    const ids = a.monsterIds.slice();
    // dificuldade da região: tática dos inimigos (líderes de treinadores, um nível acima) e o Alfa
    const tier = G.regionTier(enc.biome);
    const setup = clone({
      teamA: ids.map((id) => p.monsters[id]), teamB: enemies, biome: arena ? arena.biome : enc.biome, mode: enc.pack ? 'pack' : enc.kind,
      bonds: battleBonds(p, ids), seed: newSeed(), trainerName: enc.kind === 'trainer' ? enc.name : null,
      arena, arenaSeed: arena ? arena.bgSeed : undefined,
      tactics: [3, enc.kind === 'trainer' ? Math.min(3, tier + (enc.leader ? 1 : 0)) : enc.pack ? G.packTierOf(tier) : tier],
      alpha: enc.kind === 'wild' && !enc.pack ? tier : undefined,
      pack: enc.pack ? G.packTierOf(tier) : undefined,   // v0.42: o bando caça junto (uma região acima)
      auras: H.auraMap([[p, ids]]),
    });
    // comida com bônus do Cozinheiro: vale nesta luta (gasta uma das lutas dela)
    const food = jobs.foodFor(p, setup.teamA);
    const b = simulate(setup);
    const rec = {
      id: newId('b'), accountId: ctx.account.id, kind: enc.kind, biome: setup.biome, map: enc.map || null,
      trainerId: enc.kind === 'trainer' ? enc.trainerKey : null, npc: enc.npc || null, worldMon: enc.worldMon || null,
      participants: ids, setup, refights: 0, created: Date.now(),
    };
    persistHp(p, b);
    const rewards = reward(p, rec, b);
    if (enc.kind === 'trainer') for (const m of enemies) progress.seen(p, m);
    if (rewards.won && enc.kind === 'wild') {
      const d = progress.drops(p, enemies.slice(0, 1), rand);
      rewards.drops = d.items;
      if (Object.keys(d.potions).length) rewards.dropPotions = d.potions;
      // Caçador: extrai recursos de cada monstro vencido (docilizado ou não); receitas às vezes caem
      rewards.extract = jobs.trapperExtract(p, enemies, rand);
      const avg = enemies.reduce((s, m) => s + m.level, 0) / enemies.length;
      rewards.recipe = jobs.recipeDrop(p, 'wild', avg, rand);
    }
    if (food) rewards.food = food;
    rec.status = rewards.won && enc.kind === 'wild' ? 'docilize' : 'done';
    db.insertBattle(rec, rec.created);
    p.encounter = null;
    const notes = [];
    if (rewards.won) {
      for (const m of enemies) notes.push(...questNotes(ctx, { type: 'defeat', kind: enc.kind, map: enc.map, family: m.family, element: m.element }));
      if (enc.kind === 'trainer') notes.push(...questNotes(ctx, { type: 'trainer', npc: enc.npc }));
      progress.dailyTask(p, enc.kind === 'trainer' ? 'trainerWin' : 'wildWin');   // missões diárias
    }
    ctx.dirty = true;
    // mundo: monstro vencido some do mapa (volta depois); se perdeu, ele fica livre de novo
    ctx.after = () => {
      if (enc.worldMon) {
        if (rewards.won) world.monsterDefeated(ctx.account.id, enc.worldMon);
        else world.releaseMonster(ctx.account.id, enc.worldMon);
      }
      world.battleStarted(ctx.account.id);
    };
    return { battle: { id: rec.id, setup }, result: Object.assign(outcome(b), { rewards, canDocilize: rec.status === 'docilize' }), notes };
  };

  // docilização: o sorteio é do servidor; se o monstro recusar, a revanche também
  Cmd['battle.docilize'] = (ctx, a) => {
    const p = need(ctx);
    const rec = ownBattle(ctx, a.battleId);
    if (rec.kind !== 'wild' || rec.status !== 'docilize') fail(409, 'Não há monstro para docilizar nesta batalha.');
    const potion = oneOf(a.potion, G.POTION_IDS, 'Poção');
    if (G.POTIONS[potion].boss) fail(409, G.POTIONS[potion].name + ' é só para chefes.');
    if (!(p.potions[potion] > 0)) fail(409, 'Você não tem essa poção.');
    // bando: escolhe qual dos vencidos docilizar (fica valendo nas tentativas seguintes)
    let pick = 0;
    if (rec.setup.mode === 'pack') {
      pick = rec.pick != null ? rec.pick : a.pick != null ? int(a.pick, 'Monstro', 0, rec.setup.teamB.length - 1) : 0;
      rec.pick = pick;
    }
    const pot = G.POTIONS[potion];
    p.potions[potion]--;
    progress.dailyTask(p, 'tame');   // missão diária: tentar docilizar
    ctx.dirty = true;
    const wild = rec.setup.teamB[pick];
    // joias (e algumas montarias) do treinador e o petisco do Domador (v0.30) aumentam a docilidade dos monstros enfrentados
    // (a garantida não depende da chance: o petisco fica para a próxima tentativa)
    const treat = !pot.sure && p.treat && p.treat.tries > 0 ? p.treat.bonus : 0;
    if (!pot.sure && p.treat) { p.treat.tries--; if (!(p.treat.tries > 0)) p.treat = null; }
    // diferença de nível (v0.34): o selvagem comparado ao monstro mais forte de quem lutou (o nível de quando a luta começou)
    const top = Math.max(1, ...rec.setup.teamA.map((m) => m.level || 1));
    // a Harmonia Garantida (Loja de Cristais, v0.40) docila sem sorteio; o resto das regras (nível máximo) vale igual
    // v0.42: as especiais valem mais no caso delas (a do Bando contra bando, a Divina contra raça rara: potionEfficacy)
    const eff = G.potionEfficacy(potion, wild, { pack: rec.setup.mode === 'pack' });
    const chance = pot.sure ? 1 : G.tameChance(wild, top, eff, (G.trainerFx(p).docility || 0) + treat);
    if (G.tameSucceeds(pot, chance, rand())) {
      // nível máximo de docilização (v0.36): acima do 90, vem no 90 (com os atributos do 90; o resto, só com XP)
      // caught (v0.46): docilizado com poção pelo próprio dono, conta na trava das trocas (G.tradeLevelMax)
      const mon = Object.assign(clone(wild), { level: G.capturedLevel(wild.level), hpFrac: E.refightHpFrac, ko: false, xp: 0, battles: 0, wins: 0, caught: true });
      if (p.monsters[mon.id]) mon.id = newId('m');
      const where = addMonster(p, mon);
      p.stats.docilized++;
      progress.tamed(p, mon);
      rec.status = 'docilized';
      db.saveBattle(rec);
      const notes = questNotes(ctx, { type: 'docilize', map: rec.map, family: mon.family, element: mon.element });
      return { success: true, monster: mon, where, notes, chance };
    }
    // recusou: volta a lutar com 15% da vida (mesma arena, mesmo estado)
    const b = battleAt(rec);
    b.refight(E.refightHpFrac, rec.pick);
    G.runToEnd(b);
    rec.refights++;
    persistHp(p, b);
    // na tentativa REFIGHT_MAX, mesmo vencido ele foge (fled: a tela mostra a fuga)
    const fled = b.winner === 0 && rec.refights >= REFIGHT_MAX;
    rec.status = b.winner === 0 && !fled ? 'docilize' : 'escaped';
    db.saveBattle(rec);
    if (rec.status === 'docilize') keepBattle(rec, b);
    return { success: false, chance, refight: Object.assign(outcome(b), { canDocilize: rec.status === 'docilize', fled: fled || undefined }) };
  };
  Cmd['battle.release'] = (ctx, a) => {
    need(ctx);
    const rec = ownBattle(ctx, a.battleId);
    if (rec.status === 'docilize') { rec.status = 'released'; db.saveBattle(rec); }
    return {};
  };

  // ---------- desenvolvimento: teleporte e cura para testar mapas ----------
  Cmd['dev.teleport'] = (ctx, a) => {
    const p = need(ctx);
    const map = has(C().maps, a.map) ? C().maps[a.map] : fail(404, 'Mapa desconhecido.');
    const x = a.x != null ? int(a.x, 'x', 0, map.width - 1) : map.spawn[0];
    const y = a.y != null ? int(a.y, 'y', 0, map.height - 1) : map.spawn[1];
    dropEncounter(ctx);
    p.world = { map: map.id, x, y, channel: 1 };
    p.talk = null;
    ctx.dirty = true;
    ctx.after = () => world.teleport(ctx.account.id, map.id, x, y);
    return {};
  };
  // (modo dev) cura todos os monstros e enche a energia
  Cmd['dev.heal'] = (ctx) => {
    const p = need(ctx);
    for (const id in p.monsters) { p.monsters[id].hpFrac = 1; p.monsters[id].ko = false; }
    const en = progress.energySync(p);
    if (p.energy.v < en.max) p.energy.v = en.max;
    ctx.dirty = true;
    return {};
  };

  // ---------- Arena de Testes: gera e simula no servidor, não mexe no progresso ----------
  Cmd['dev.sandbox.teams'] = (ctx, a) => {
    const rng = G.makeRng(newSeed());
    return { A: sandboxTeam(ctx.p, a.A, rng), B: sandboxTeam(ctx.p, a.B, rng) };
  };
  Cmd['dev.sandbox.watch'] = (ctx, a) => {
    const A = sandboxTeamArg(a.A), B = sandboxTeamArg(a.B);
    const arena = a.arena != null ? arenaLayout(str(a.arena, 'Arena', 40)) : null;
    if (a.arena != null && !arena) fail(404, 'Arena desconhecida.');
    return { setup: { teamA: A, teamB: B, biome: arena ? arena.biome : checkBiome(a.biome), mode: 'test', bonds: sandboxBonds(A, a.bond), seed: newSeed(), arena, arenaSeed: arena ? arena.bgSeed : undefined } };
  };
  Cmd['dev.sandbox.simulate'] = (ctx, a) => {
    const n = int(a.n, 'Quantidade', 1, SANDBOX_MAX_SIMS);
    const biome = checkBiome(a.biome);
    const fixed = !a.fresh ? { A: sandboxTeamArg(a.teamA), B: sandboxTeamArg(a.teamB) } : null;
    const rng = G.makeRng(newSeed());
    const res = { n: 0, winsA: 0, time: 0, timeouts: 0, reactions: {}, crits: 0, joint: 0, dodges: 0, props: 0, uses: {}, fresh: !!a.fresh, famWins: {}, famGames: {} };
    for (let i = 0; i < n; i++) {
      const A = fixed ? clone(fixed.A) : sandboxTeam(ctx.p, a.A, rng);
      const B = fixed ? clone(fixed.B) : sandboxTeam(ctx.p, a.B, rng);
      const b = G.simulateBattle({ teamA: A, teamB: B, biome, seed: rng.int(1, 2e9), bonds: sandboxBonds(A, a.bond) });
      res.n++;
      if (b.winner === 0) res.winsA++;
      if (b.endReason === 'time') res.timeouts++;
      res.time += b.fightTime;
      for (const k in b.stats.reactions) res.reactions[k] = (res.reactions[k] || 0) + b.stats.reactions[k];
      for (const k in b.stats.abilityUses) res.uses[k] = (res.uses[k] || 0) + b.stats.abilityUses[k];
      res.crits += b.stats.crits; res.joint += b.stats.joint; res.dodges += b.stats.dodges; res.props += b.stats.propUses;
      for (const f of b.realFighters()) {
        res.famGames[f.family] = (res.famGames[f.family] || 0) + 1;
        if (f.side === b.winner) res.famWins[f.family] = (res.famWins[f.family] || 0) + 1;
      }
    }
    return { sim: res };
  };
  Cmd['dev.arenas'] = () => ({ arenas: Object.values(C().arenas).map((a) => ({ id: a.id, name: a.name, biome: a.biome })) });
  // ---------- módulos (cada um acrescenta os seus comandos) ----------
  Object.assign(H, {
    str, int, oneOf, has, own, need, cleanName, cleanCharName, teamMons, addMonster, bondKey, battleBonds, character, here, needWorld, needRole,
    storyCtx, simulate, outcome, persistHp, reward, arenaLayout, checkFighters, questNotes, upgrade, dropEncounter,
  });
  const social = createSocial(H);
  H.social = social;
  const challenge = createChallenge(H);   // Ilha dos Desafios (v0.37)
  H.challenge = challenge;
  const ranked = createRanked(H, rankedTimes);   // Ranqueado (v0.50; rankedTimes: os tempos curtos dos testes)
  H.ranked = ranked;
  const store = createStore(H);
  H.pushCosmetics = store.pushCosmetics;
  const market = createMarket(H);
  const payments = createPayments(H, paymentsOpts || {});
  progress.register(Cmd);
  social.register(Cmd);
  pvp.register(Cmd);
  ranked.register(Cmd);
  bosses.register(Cmd);
  moderation.register(Cmd);
  store.register(Cmd);
  market.register(Cmd);
  payments.register(Cmd);
  season.register(Cmd);
  events.register(Cmd);
  jobs.register(Cmd);
  social.attach();
  jobs.attach();
  moderation.attach();
  store.attach();
  ranked.attach();
  for (const k of Object.keys(Cmd)) if (k.startsWith('dev.')) Cmd[k].dev = true;
  // comandos que só leem (não precisam de transação de escrita)
  const READ_ONLY = new Set(['state', 'quests.log', 'shop.list', 'world.places', 'dev.sandbox.teams', 'dev.sandbox.watch', 'dev.sandbox.simulate', 'dev.arenas'].concat(progress.READ_ONLY, social.READ_ONLY, pvp.READ_ONLY, ranked.READ_ONLY, bosses.READ_ONLY, moderation.READ_ONLY, store.READ_ONLY, market.READ_ONLY, payments.READ_ONLY, jobs.READ_ONLY));
  // conta de convidado (v0.40): o que só vale com a conta Google vinculada (o resto da lista fica no tempo real: chat,
  // sussurro e grupo em server/social.js; e a compra pela Play em server/index.js)
  const LINK_REQUIRED = {
    'market.create': 'negociar no Mercado', 'market.fill': 'negociar no Mercado', 'market.cancel': 'negociar no Mercado',
    'store.test': 'comprar',
  };

  return {
    // testes: o tempo de espera depois de uma luta contra chefe ou jogador (null = o da luta; 0 = sem espera)
    setFightWatch(ms) { fightWatch = ms == null ? undefined : ms; fightUntil.clear(); },
    // o servidor desligou: para o relógio do Ranqueado
    close() { ranked.stop(); },
    // testes: a fila, as partidas e as contas do Ranqueado
    _ranked: ranked,
    // executa um comando para a conta; devolve { ...resposta, state }
    run(account, cmd, args) {
      const h = Object.prototype.hasOwnProperty.call(Cmd, cmd) ? Cmd[cmd] : null;
      if (!h || (h.dev && !dev)) fail(404, 'Comando desconhecido.');
      if (account.guest && Object.prototype.hasOwnProperty.call(LINK_REQUIRED, cmd)) throw linkNeeded(LINK_REQUIRED[cmd]);
      const argv = args && typeof args === 'object' && !Array.isArray(args) ? args : {};
      const ctx = { account, p: null, dirty: false, after: null, keepOnFail: false };
      const exec = () => {
        ctx.p = upgrade(db.loadPlayer(account.id));
        const out = h(ctx, argv) || {};
        // conquistas conferidas depois de toda ação que mudou o progresso
        if (ctx.dirty && ctx.p && ctx.p.phase === 'playing') {
          const notes = [];
          // etapas "faça X" do tutorial (v0.44): o comando deu certo, a história conta
          if (Object.prototype.hasOwnProperty.call(QUEST_ACTS, cmd)) story.event(ctx.p, { type: 'do', act: cmd }, notes, here(ctx));
          story.event(ctx.p, { type: 'items' }, notes, null);   // missões de juntar itens
          notes.push(...progress.check(ctx.p));
          if (notes.length) out.notes = (out.notes || []).concat(notes);
        }
        if (ctx.dirty && ctx.p) db.savePlayer(account.id, ctx.p, Date.now());
        out.state = ctx.p;
        return out;
      };
      const refresh = () => { if (ctx.dirty && ctx.p && ctx.p.phase === 'playing') world.refreshVisibility(account.id, ctx.p); };
      let out;
      if (READ_ONLY.has(cmd)) out = exec();
      else {
        try { out = db.tx(exec); }
        catch (e) {
          // algumas recusas também limpam estado que ficou inválido (ex.: encontro vencido)
          if (ctx.keepOnFail && ctx.dirty && ctx.p) db.tx(() => db.savePlayer(account.id, ctx.p, Date.now()));
          throw e;
        }
      }
      // ações no mundo só depois de gravar (teleporte, monstro vencido...)
      if (ctx.after) ctx.after();
      refresh();
      return out;
    },
    // o que um jogador vê num mapa: NPCs escondidos pela história e portais fechados
    visibility(account, map, p) {
      const st = p || upgrade(db.loadPlayer(account.id));
      if (!st || st.phase !== 'playing') return { hidden: map.npcs.filter((n) => n.if).map((n) => n.id), locked: map.portals.map((pt) => !!pt.requires) };
      // a conta de teste do administrador (v0.47.1, mod.unlockAll) passa por todos os portais (story.portalOpen, a mesma
      // regra da seta das missões); os NPCs seguem a história
      return {
        hidden: map.npcs.filter((n) => n.if && !story.test(st, n.if)).map((n) => n.id),
        locked: map.portals.map((pt) => !story.portalOpen(st, pt)),
      };
    },
    character: (accountId) => db.characterByAccount(accountId),
    engage,
    visit,
    // chefes (chamados pelo mundo): quem pode entrar e a luta
    bossCheck: (account, def, monsterIds) => bosses.check(account, def, monsterIds),
    bossFight: (def, mapId, members) => bosses.fight(def, mapId, members),
    // Ilha dos Desafios (chamados pelo mundo): a luta do grupo e quem é o líder
    challengeFight: (memberIds, wm) => challenge.fight(memberIds, wm),
    partyLeader: (partyId) => challenge.leaderOf(partyId),
    // aparência do Soberano de cada jogador no mapa (a mesma da luta)
    bossLook: (account, def) => bosses.lookFor(account.id, def),
    // Caçada aos Soberanos: o chefe do dia, o mesmo para todos (testes conferem o sorteio por ciclo)
    huntToday: (p, now) => bosses.huntToday(p, now),
    // (v0.49.1, chamados pelo mundo) o chefe do dia na área da caçada e a saída dela (de volta para onde o jogador estava)
    huntBoss: (now) => bosses.huntBoss(now),
    huntExit: (accountId) => bosses.huntExit(accountId),
    // recursos das profissões (chamados pelo mundo): quem pode coletar e a coleta
    gatherCheck: (account, node) => jobs.gatherCheck(account, node),
    gather: (account, node) => jobs.gather(account, node),
    // compra feita no app da Google Play: confere o token e entrega o pacote (assíncrono)
    verifyPlay: (account, body) => payments.verifyPlay(account, body),
    // reembolso pelo painel da equipe (v0.51): só administrador; fora dos comandos porque espera a resposta da Google
    async modRefund(account, a) {
      if (moderation.roleOf(account.id) !== 'admin') fail(404, 'Comando desconhecido.');
      const id = int(a.purchase, 'Compra', 1, 1e12);
      const reason = a.reason == null || a.reason === '' ? '' : str(a.reason, 'Motivo', 200);
      const pur = db.purchaseById(id);
      if (!pur) fail(404, 'Compra não encontrada.');
      const row = await payments.refundPurchase(id, reason);
      db.insertModLog(account.id, 'reembolso', pur.account_id || null, moderation.packName(pur.product_id) + ' · compra ' + id + (pur.order_id ? ' · ' + pur.order_id : '') + (reason ? ' · ' + reason : ''), Date.now());
      return { purchase: { id: row.id, status: row.status, voided: row.voided } };
    },
    checkVoided: () => payments.checkVoided(),
    refreshSubs: () => payments.refreshSubs(),
    // lançamento (v0.39): pagamentos pendentes (Pix, boleto), confirmação na Play de novo e os avisos
    // em tempo real da Google Play (RTDN, rota /api/play/rtdn em server/index.js)
    checkPending: (token) => payments.checkPending(token),
    retryAcks: () => payments.retryAcks(),
    playNotify: (msg) => payments.rtdn(msg),
    playOn: payments.play,
    // carta (com anexos) para uma conta: eventos, prêmios de temporada, moderação
    sendMail: (accountId, m) => progress.sendMail(accountId, m),
    // tarefas de hora em hora (fim de temporada do Coliseu...)
    hourly() {
      try { pvp.rollover(false); } catch (e) { console.error('[coliseu] temporada', e); }
      try { ranked.rollover(false); } catch (e) { console.error('[ranqueado] temporada', e); }
      try { market.sweep(200); } catch (e) { console.error('[mercado] ofertas vencidas', e); }
      payments.checkVoided().catch((e) => console.error('[play] estornos', e.message));
      payments.refreshSubs().catch((e) => console.error('[play] assinaturas', e.message));
      payments.checkPending().catch((e) => console.error('[play] pagamentos pendentes', e.message));
      payments.retryAcks().catch((e) => console.error('[play] confirmações', e.message));
    },
    // administração (tools/admin.js e testes)
    admin: {
      endSeason: () => pvp.rollover(true),
      endRankedSeason: () => ranked.rollover(true),
    },
    // monstros da tela inicial (só enfeite, mas também gerados aqui)
    showcase() {
      const rng = G.makeRng(newSeed());
      const out = [];
      for (let i = 0; i < 6; i++) out.push(clone(G.generateMonster({ family: G.FAMILY_IDS[(i * 3 + Math.floor(rng() * 11)) % G.FAMILY_IDS.length], level: 1, rng })));
      return out;
    },
  };
}

module.exports = { createGame, nameKey };
