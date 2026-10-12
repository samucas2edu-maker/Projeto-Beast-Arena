'use strict';
// =============================================================
// Motor de batalha automática em tempo real.
// O jogador não interfere: cada monstro decide sozinho com base na
// função (que sai da build), nos traços, na energia, nas habilidades e no cenário.
// Não depende do DOM (roda também em Node para simulações).
//
// O que decide uma luta, além dos números:
//  - funções (tanque, suporte, atacante, atirador, controlador) e a
//    Formação (funções diferentes na mesma equipe);
//  - traços com efeitos reais (e afinidade com a função);
//  - elementos: marcas e reações, Ressonância (aliados do mesmo
//    elemento) e Ataques Combinados (dois elementos atacando juntos);
//  - controle com retornos decrescentes (repetir controle vale menos);
//  - tamanho: maior é mais lento e pesado; menor corre mais;
//  - esquiva só para quem tem fonte (passiva ágil, traço evasivo ou habilidade
//    evasiva), e a velocidade pesa: lento quase não esquiva (agilityOf);
//    a esquiva aparece: um passo rápido deixando rastros;
//  - a função (tanque, suporte, dano) sai da build e não dá atributos: os
//    efeitos vêm das próprias habilidades, traços e reforços;
//  - tática da IA (0 a 3): monstros das primeiras regiões lutam no
//    instinto; os das regiões avançadas focam, interrompem e combinam.
// =============================================================

const ARENA_W = 480, ARENA_H = 360;
const ARENA = { x0: 30, y0: 62, x1: 450, y1: 334 };
const SIM_DT = 1 / 60;
// Empurrão (knockback): o alvo sai a força × 2,2 × √(Força de quem empurra ÷ 15) ÷ √(peso do alvo ÷ 50) px/s
// (até 420) e freia 7/s; bater em parede ou obstáculo a mais de 110 px/s dá impacto. Puxão (chicote, corrente):
// sai a puxão × 4 px/s, sem depender de peso nem de Força. As fichas mostram as distâncias por knockDistance.
const KNOCK = { mult: 2.2, max: 420, strRef: 15, weightRef: 50, fade: 7, pullMult: 4, slam: 110 };
const KNOCK_FADE = dexp(-KNOCK.fade * SIM_DT);   // empurrão perde força a cada passo (a conta não muda: calcula uma vez)
// Arremesso (Agarrar e Arremessar): 75 px × √(Força ÷ 15) ÷ √(peso ÷ 50), até 180; abaixo de 22 px, pesado demais
const THROW = { base: 75, max: 180, min: 22 };
// Corpo: raio de 8,5 + 5 × tamanho px (tamanho 1,0 -> 13,5 px). Golpes corpo a corpo e áreas em volta de si
// contam a partir da borda do corpo: um monstro maior alcança mais longe do centro.
const BODY = { base: 8.5, perSize: 5 };
const bodyRadius = (size) => BODY.base + BODY.perSize * size;
// distâncias (sem bater em nada) para as fichas: empurrão, puxão e arremesso
const KNOCK_TRAVEL = SIM_DT / (1 - KNOCK_FADE);   // px andados por px/s de empurrão até parar (~0,15)
function knockDistance(force, str, weight) {
  const imp = clamp(force * Math.sqrt(Math.max(1, str) / KNOCK.strRef) / Math.sqrt(Math.max(1, weight) / KNOCK.weightRef) * KNOCK.mult, 0, KNOCK.max);
  return imp * KNOCK_TRAVEL;
}
function pullDistance(pull) { return pull * KNOCK.pullMult * KNOCK_TRAVEL; }
function throwDistance(str, weight) { return clamp(THROW.base * Math.sqrt(str / KNOCK.strRef) / Math.sqrt(Math.max(1, weight) / KNOCK.weightRef), 0, THROW.max); }
const OVERTIME_START = 50;   // após isso o dano cresce ("Fúria da Arena")
const OVERTIME_RATE = 0.05;  // +5% de dano por segundo de prorrogação
const MAX_FIGHT_TIME = 200;  // segurança: decide pela vida restante

// Comportamentos de chefe (conteudo/bosses.json › "mechanics"). Cada um pede uma estratégia:
//  (o dano de charge e pulse é "power" x a vida do chefe como monstro normal do nível dele: quem está
//   acima do nível do chefe sente menos)
//  charge: golpe carregado devastador na equipe toda, conjuração longa e fixa
//          -> atordoar, petrificar, apavorar ou silenciar durante a conjuração interrompe ("resist":
//             quantos controles na mesma conjuração são precisos; os que não bastam são absorvidos).
//             Interromper a carga funciona mesmo com o chefe imune a controle. Fora da carga o chefe resiste a
//             controle (atordoar, petrificar, apavorar, confundir, silenciar, enraizar): só a carga se quebra assim.
//  pulse:  onda que atinge a equipe toda de tempos em tempos -> cura, escudo, muita vida
//  regen:  o chefe se cura sozinho (fração da vida por s), menos enquanto sangra ou está envenenado (e 4 s depois)
//  shell:  carapaça que corta o dano, menos com o chefe com a Defesa Reduzida (controle não abre)
//  enrage: depois de "after" s, fica mais forte a cada "every" s; enfraquecido ou cansado, a fúria diminui
// Provas que quebram a equipe genérica (tanque que atordoa + curandeiro + dano), cada uma de um jeito:
//  thorns:      quem acerta o chefe corpo a corpo leva de volta "power" do dano      -> atiradores, dano à distância
//  ethereal:    o dano físico que ele leva cai "power" (o elemental entra inteiro)      -> dano elemental
//  noheal:      a cada "every" s, Ferida Profunda (cura −"power") na equipe por "dur" s -> purificar, escudos
//  silence:     a cada "every" s, silencia a equipe por "dur" s                        -> ataque básico, passivas
//  unstoppable: nem o golpe carregado se interrompe com controle                         -> escudo, Casulo, cura
//  hunt:        a cada "every" s mira o inimigo com menos vida (ignora Provocação), salta e golpeia
//               ("power" x a vida de um monstro do nível dele)                         -> Proteger, Casulo, escudo
// Provas da v0.32 (chefes do 51 ao 100; mecânicas pedidas pelo dono do jogo):
//  hitshield: a cada "every" s ergue uma couraça que segura todo o dano e só quebra com "hits" golpes (conta acertos,
//             não dano) em "dur" s; se não quebrar, a Nevasca tira "power" da vida máxima de cada um (atravessa
//             escudos); quebrada, ele fica atordoado "stun" s                          -> golpes rápidos (rajada)
//  toxic:     a arena envenena: a cada "every" s cada inimigo ganha uma dose de Intoxicado ("power" da vida por dose
//             por segundo; as doses só acabam purificando)                              -> purificação
//  flee:      foge o tempo todo, "speed" vezes mais rápido, atacando quem chega perto  -> velocidade (e dano)
//  crush:     a cada "every" s conjura "cast" s um golpe num alvo só ("power" x a vida de um monstro do nível dele);
//             se derruba, golpeia de novo na hora o próximo. Provocado, vai no provocador; senão em quem chama a
//             atenção perto dele (Guardião, Presença Imponente); senão no de menos vida -> provocação e tanque
//  summon:    a cada "every" s chama a versão fraca de outro chefe ("hp" e "dmg" da força dele; um de cada vez; some
//             quando ele cai). A lista vem da montagem da luta (mon.boss.summons)      -> as provas de quem vier
//  chaos:     a cada conjuração sorteia o multiplicador do dano dele (de "min" a "max"; com menos vida, mais chance
//             ("spike" com ele quase caindo) de um dano imenso, "huge"), e a cada "every" s rompe a equipe toda
//             ("power")                                                                 -> escudos (proteção)
// Cada prova tem a sua resposta (KEY_FUNCTIONS em js/data/abilities.js); o efeito que responde pega no chefe vindo de
// qualquer monstro (a resposta é o efeito, não quem o aplica).
function bossMech(m) {
  if (!m || typeof m !== 'object') return null;
  const name = (d) => (typeof m.name === 'string' && m.name ? m.name.slice(0, 30) : d);
  switch (m.type) {
    case 'charge': {
      const every = clamp(+m.every || 14, 4, 60);
      const mech = { type: 'charge', every, cast: clamp(+m.cast || 3, 0.8, 8), power: clamp(+m.power || 0.5, 0.05, 2), name: name('Golpe Carregado'), t: clamp(m.first != null ? +m.first : every * 0.5, 1, 60), resist: Math.round(clamp(+m.resist || 1, 1, 4)) };
      mech.ab = { id: 'bossCharge', slot: 'special', name: mech.name, kind: 'bossCharge', dmg: null, power: 0, cost: 0, cast: mech.cast, fixedCast: true, tags: ['damage', 'aoe'], bossMove: mech };
      return mech;
    }
    case 'pulse': {
      const every = clamp(+m.every || 7, 2, 60);
      return { type: 'pulse', every, power: clamp(+m.power || 0.1, 0.01, 1), name: name('Onda'), t: clamp(m.first != null ? +m.first : every, 1, 60) };
    }
    case 'regen': return { type: 'regen', power: clamp(+m.power || 0.01, 0.001, 0.1), cut: 0 };
    case 'shell': return { type: 'shell', power: clamp(+m.power || 0.5, 0, 0.9) };
    case 'enrage': return { type: 'enrage', after: clamp(m.after != null ? +m.after || 0 : 30, 0, 200), every: clamp(+m.every || 10, 1, 60), step: clamp(+m.step || 0.2, 0.01, 2), max: clamp(+m.max || 2, 1, 6), t: 0, n: 0 };
    case 'thorns': return { type: 'thorns', power: clamp(+m.power || 0.3, 0.05, 1), name: name('Espinhos') };
    case 'ethereal': return { type: 'ethereal', power: clamp(+m.power || 0.6, 0.1, 0.9), name: name('Forma Etérea') };
    case 'unstoppable': return { type: 'unstoppable', name: name('Imparável') };
    case 'noheal': {
      const every = clamp(+m.every || 10, 3, 60);
      return { type: 'noheal', every, dur: clamp(+m.dur || 6, 1, 30), power: clamp(m.power != null ? +m.power : 0.5, 0.3, 1), name: name('Miasma'), t: clamp(m.first != null ? +m.first : 3, 0.5, 60) };
    }
    case 'silence': {
      const every = clamp(+m.every || 12, 3, 60);
      return { type: 'silence', every, dur: clamp(+m.dur || 2.5, 0.5, 8), name: name('Silêncio'), t: clamp(m.first != null ? +m.first : every * 0.6, 0.5, 60) };
    }
    case 'hunt': {
      const every = clamp(+m.every || 12, 4, 60);
      const mech = { type: 'hunt', every, cast: clamp(+m.cast || 1, 0.4, 3), power: clamp(+m.power || 0.4, 0.05, 2), name: name('Caçada'), t: clamp(m.first != null ? +m.first : every * 0.6, 1, 60) };
      mech.ab = { id: 'bossHunt', slot: 'special', name: mech.name, kind: 'bossHunt', dmg: null, power: 0, cost: 0, cast: mech.cast, fixedCast: true, tags: ['damage'], hunt: mech };
      return mech;
    }
    // (v0.32)
    case 'hitshield': {
      const every = clamp(+m.every || 20, 6, 90);
      return { type: 'hitshield', every, hits: Math.round(clamp(+m.hits || 25, 3, 200)), dur: clamp(+m.dur || 8, 2, 30), power: clamp(m.power != null ? +m.power : 0.99, 0.1, 0.99),
        stun: clamp(m.stun != null ? +m.stun : 1.5, 0, 5), name: name('Couraça de Gelo'), t: clamp(m.first != null ? +m.first : every * 0.5, 1, 90), on: false, left: 0, n: 0, shown: 0 };
    }
    case 'toxic': return { type: 'toxic', every: clamp(+m.every || 1.5, 0.3, 10), power: clamp(+m.power || 0.0025, 0.0005, 0.05), max: Math.round(clamp(+m.max || 40, 1, 100)), name: name('Ar Tóxico'), t: clamp(m.first != null ? +m.first : 1, 0, 30) };
    case 'flee': return { type: 'flee', speed: clamp(+m.speed || 1.3, 0.5, 3), name: name('Fuga'), goal: null, planT: 0 };
    case 'crush': {
      const every = clamp(+m.every || 9, 3, 60);
      const mech = { type: 'crush', every, cast: clamp(+m.cast || 1.6, 0.4, 5), power: clamp(+m.power || 1, 0.1, 5), name: name('Golpe Devastador'), t: clamp(m.first != null ? +m.first : every * 0.6, 1, 60) };
      mech.ab = { id: 'bossCrush', slot: 'special', name: mech.name, kind: 'bossCrush', dmg: null, power: 0, cost: 0, cast: mech.cast, fixedCast: true, tags: ['damage'], crush: mech };
      return mech;
    }
    case 'summon': {
      const every = clamp(+m.every || 25, 5, 120);
      return { type: 'summon', every, hp: clamp(+m.hp || 0.35, 0.05, 1), dmg: clamp(+m.dmg || 0.6, 0.05, 1.5), name: name('Canto dos Ecos'), t: clamp(m.first != null ? +m.first : 6, 1, 120) };
    }
    case 'chaos': {
      const every = clamp(+m.every || 12, 3, 60);
      const mech = { type: 'chaos', every, min: clamp(m.min != null ? +m.min : 0.2, 0, 5), max: clamp(+m.max || 2.2, 0.1, 10), spike: clamp(m.spike != null ? +m.spike : 0.6, 0, 1), huge: clamp(+m.huge || 7, 1, 30),
        power: clamp(+m.power || 0.25, 0.01, 3), cast: clamp(+m.cast || 1.2, 0.3, 5), shield: clamp(m.shield != null ? +m.shield : 3, 1, 6),
        name: name('Verdade Caótica'), t: clamp(m.first != null ? +m.first : every * 0.5, 1, 60), mult: 1 };
      mech.ab = { id: 'bossChaos', slot: 'special', name: mech.name, kind: 'bossChaos', dmg: null, power: 0, cost: 0, cast: mech.cast, fixedCast: true, tags: ['damage', 'aoe'], chaos: mech };
      return mech;
    }
    default: return null;
  }
}
const bossMechs = (list) => (Array.isArray(list) ? list.slice(0, 4).map(bossMech).filter(Boolean) : []);
// chaves dos comportamentos que valem o tempo todo (carapaça, espinhos, forma etérea, imparável)
function bossKeys(B) {
  let shell = 0, thorns = 0, ethereal = 0, unstoppable = false;
  // (v0.32) comportamentos com estado que o dano, o movimento e as conjurações consultam a toda hora
  B.hitshield = B.flee = B.chaos = null;
  for (const m of B.mechs) {
    if (m.type === 'shell') shell = Math.max(shell, m.power);
    else if (m.type === 'thorns') thorns = Math.max(thorns, m.power);
    else if (m.type === 'ethereal') ethereal = Math.max(ethereal, m.power);
    else if (m.type === 'unstoppable') unstoppable = true;
    else if (m.type === 'hitshield' || m.type === 'flee' || m.type === 'chaos') B[m.type] = m;
  }
  B.shell = shell; B.thorns = thorns; B.ethereal = ethereal; B.unstoppable = unstoppable;
}
const START_ENERGY = 20;
const ENERGY_MAX = 100;
// posições de entrada de cada equipe (1 a 6 lutadores por lado; 4+ só em Boss Global)
const MAX_SIDE = 6;
const TEAM_SPREAD = { 1: [0], 2: [-45, 45], 3: [-80, 0, 80], 4: [-105, -35, 35, 105], 5: [-120, -60, 0, 60, 120], 6: [-125, -75, -25, 25, 75, 125] };

// Alfa: o monstro selvagem (modo 'wild') luta sozinho contra a equipe inteira, com muito mais vida e dano.
// O nível do Alfa (setup.alpha, 0 a 3, cresce com a região) acrescenta comportamentos que pedem estratégia.
// Desde a v0.34 (pedido do dono do jogo: os selvagens estavam fracos demais) o Alfa vale mesmo por 3 monstros: no mesmo
// nível, 3 monstros sem plano vencem ~50% (como contra outra equipe sem plano) e uma equipe planejada ~80%.
// Metas e medições em tools/sim-estrategia.js (3 monstros de jogador; LEVEL_GAP faz o nível pesar; regiões iniciais
// um pouco mais fáceis, as finais um pouco mais difíceis).
const ALPHA = {
  hp: 3.7, dmg: 1.46, atkSpd: 1.3, regen: 1.5, cc: 0.25, weight: 1.8,
  cleave: 0.6, cleaveRange: 30,                 // o ataque básico acerta também um segundo inimigo por perto
  rageBelow: 0.5, rageDur: 6,                   // nível 1+: enfurece abaixo de metade da vida (uma vez)
  shellEvery: 12, shellPct: 0.05, shellDur: 4,  // nível 2+: escudo de tempos em tempos (quebre com dano rápido)
  quakeEvery: 10, quakePct: 0.03, quakeRadius: 85,  // nível 3: onda de choque em quem está perto (fique longe)
};
// Bando (modo 'pack'): de 3 a 6 selvagens contra a equipe. Desde a v0.42 (pedido do dono do jogo: "batalhas contra
// grupos de monstros estão muito fáceis") é bem mais difícil que o Alfa: caça junto (o servidor dá ao bando a tática e
// os comportamentos de uma região acima, `packTierOf`), com 20% mais vida e 10% mais dano, e rende 1,4 Alfa
// (ECONOMY.packMult). Cada um vale menos quanto maior o bando (hp e dmg por tamanho); o primeiro é o Líder.
//  todos os níveis: Liderança (+dano do bando enquanto o líder está de pé); o líder caído abala o bando (Enfraquecido)
//  nível 1+: Uivo do líder de tempos em tempos (cura o bando e acelera)
//  nível 2+: Cerco (cada outro membro no mesmo alvo dá +dano)
//  nível 3: Emboscada (1 ou 2 começam escondidos nos flancos, perto da retaguarda)
// Metas e medições em tools/sim-estrategia.js.
const PACK = {
  hp: { 3: 1.188, 4: 0.858, 5: 0.648, 6: 0.516 }, dmg: { 3: 0.957, 4: 0.693, 5: 0.5225, 6: 0.4125 },   // v0.42: ×1,2 e ×1,1
  leaderHp: 1.5, lead: 0.1, moraleDur: 5,
  howlEvery: 14, howlHeal: 0.08, howlHaste: 3,
  gang: 0.06, gangMax: 3, ambushDur: 2.5,
};
// Ilha dos Desafios (v0.37, pedido do dono do jogo): os bandos de lá (setup.challenge, só no modo 'pack') enfrentam
// grupos de 2 a 4 jogadores (até 6 monstros) e são muito mais difíceis: cada membro com mais vida e mais dano, por
// cima do PACK. Metas e medições em tools/sim-estrategia.js (a seção da ilha). Na v0.42 o PACK subiu ×1,2 na vida e ×1,1
// no dano; aqui desceu na mesma proporção (era 3,5 e 2,8) para a ilha continuar igual
const CHALLENGE = { hp: 3.5 / 1.2, dmg: 2.8 / 1.1 };
// Tática da IA (0 a 3): o quanto o monstro acerta na execução (o jeito de lutar é do traço principal, o cérebro:
// ver js/data/traits.js). Os jogadores lutam sempre com 3; os selvagens e treinadores, conforme a região.
//  exec: chance de o cérebro fazer o que quer na hora certa (interromper, erguer a defesa, segurar energia...)
//  dodge: esquiva de ataques anunciados (só vale para quem tem fonte de esquiva)
//  focus: foco em marcados e em quem está mais perto de cair
//  interrupt: chance de quem não é Estrategista largar tudo para interromper uma conjuração | combos: ataques conjuntos
//  noise: quanto a escolha de alvo é no impulso
const TACTICS = [
  { exec: 0.4, dodge: 0.45, focus: 0, interrupt: 0, combos: 0.3, noise: 1.0 },
  { exec: 0.65, dodge: 0.75, focus: 0.5, interrupt: 0.12, combos: 0.6, noise: 0.5 },
  { exec: 0.85, dodge: 1, focus: 1, interrupt: 0.3, combos: 1, noise: 0.15 },
  { exec: 1, dodge: 1.15, focus: 1.5, interrupt: 0.4, combos: 1.4, noise: 0.1 },
];
// Esquiva de ataque anunciado: passo rápido (dash) com um instante de invulnerabilidade a ele
const DODGE = { cd: 1.6, dash: 0.22, mult: 3.4, iframes: 0.26 };
// Crítico: dano x1,25 (habilidades e passivas somam com critDmg: Instinto Letal, Bote Preciso...)
const CRIT_MULT = 1.25;
// Correntes de Ar: alcance da aura de velocidade
const SPEED_AURA_R = 110;
// efeitos que guardam quem os aplicou (o dano conta para ele, Presença Funesta vale, o Apavorado foge dele)
const SRC_STATUS = { feared: 1, taunted: 1, bleeding: 1, withering: 1 };
// danos ao longo do tempo (a Colheita consome todos)
const DOT_STATUS = ['bleeding', 'poisoned', 'burning', 'plague', 'toxin', 'withering', 'toxic'];
// Guarda (Guardião, Protetor, Proteger Aliado): dano de aliados ao lado que vai para quem protege
const GUARD_RANGE = 55, GUARD_MAX = 0.7, GUARD_TAKEN = 0.8;
// quem protege (guarda ou Presença Imponente) chama a atenção dos inimigos a até 70 px
const TAUNT_RANGE = 70;
// Exposto (aplicado por quem tem Perturbador): +12% de dano recebido
const EXPOSED_DUR = 3;   // (o dano a mais do Exposto: STATUS_TUNING.exposed)
// Diferença de nível (v0.19, regra do dono do jogo, igual em todos os modos de luta): quem ataca causa +10% de
// dano para cada nível acima do alvo e -5% para cada nível abaixo, até 10 níveis (+100% / -50%). Vale para todo
// dano de um monstro em outro: golpes, habilidades, comportamentos de chefe e danos ao longo do tempo (o que
// nasce de outro golpe — respingo de reação, espinhos — já veio com a diferença e não conta de novo).
// LEVEL_CAP: lutas contra monstros mais de 10 níveis acima do monstro mais fraco da equipe não começam
// (levelCapIssue, conferido no servidor em cada tipo de luta e avisado na tela).
const LEVEL_GAP = { above: 0.10, below: 0.05, max: 10 };
const LEVEL_CAP = 10;
function levelGapMult(attackerLevel, targetLevel) {
  const d = clamp((attackerLevel || 1) - (targetLevel || 1), -LEVEL_GAP.max, LEVEL_GAP.max);
  return d >= 0 ? 1 + d * LEVEL_GAP.above : 1 + d * LEVEL_GAP.below;
}
// Teto das lutas: o monstro mais forte do outro lado pode estar no máximo LEVEL_CAP níveis acima do monstro mais
// fraco da equipe. Devolve null (pode lutar) ou { min, max, cap } (o mais fraco, o mais forte do outro lado e o teto).
function levelCapIssue(team, enemies) {
  const lv = (m) => (m && m.level) || 1;
  if (!team || !team.length || !enemies || !enemies.length) return null;
  const min = Math.min(...team.map(lv)), max = Math.max(...enemies.map(lv));
  return max > min + LEVEL_CAP ? { min, max, cap: min + LEVEL_CAP } : null;
}
// Agilidade: quanto a velocidade de movimento deixa esquivar (0 = não esquiva). 38 px/s ou menos: 0;
// 60 px/s: 1; 73 px/s ou mais: 1,6. Multiplica as fontes de esquiva (não cria esquiva sozinha).
const AGILITY = { slow: 38, span: 22, max: 1.6 };
// Tamanho: maior -> mais lento (1,0 = normal; 1,5 = ~73%; chefes ~55%)
const sizeSpeed = (size) => clamp(1.35 / (size + 0.35), 0.55, 1.4);

// Multiplicador de dano por atributo (Força ou Elemento). 15 -> 1.0x
function dmgMult(stat) { return 0.5 + stat / 30; }

// Habilidades "virtuais" usadas por interações de cenário e reações
const PROP_THROW_AB = { id: 'propThrow', slot: 'special', name: 'Arremesso de Objeto', kind: 'projectile', dmg: 'physical', power: 16, knock: 70, crit: { stun: 0.6 }, vfx: 'rock' };
const PSY_ORB_AB = { id: 'psyOrb', slot: 'special', name: 'Orbe Psíquico', kind: 'projectile', dmg: 'elemental', power: 20, speed: 220, range: 170, crit: { stun: 0.6 }, vfx: 'orb' };
const SOFT_TRICKS = ['slowed', 'weakened', 'blinded'];
const MOBILITY_KINDS = ['dash', 'leap', 'dive', 'swoop', 'blink', 'retreat', 'phase', 'swap'];
// Terreno (v0.14): habilidades de área deixam o chão com o efeito do elemento de quem usou
//  fogo: fere e faz pegar fogo (e incendeia arbustos, juncos e caixotes); água: molha e atrasa;
//  eletricidade: choques que eletrizam; terra: fere pouco e atola (Lento).
// Os chãos reagem entre si e com as zonas do mapa: fogo na água (ou água no fogo/lava) vira vapor,
// terra na água vira areia movediça e eletricidade numa poça eletrifica a poça inteira.
const GROUND = { burnDps: 0.5, burnDur: 2, wetSlow: 0.6, earthSlow: 0.8, steamDur: 3, steamPad: 6, sandDur: 3.5, spread: 3 };
// Cura que salva (Coração Generoso), abaixo desta fração da vida
const RESCUE_BELOW = 0.35;
// objetos que reagem a golpes em área e explosões (explodem, quebram em áreas, desabam, soltam esporos)
const BREAKABLE = (def) => !!(def.explosive || def.breakInto || def.shots || def.topple || def.puff);
// cor dos pedaços quando um objeto quebra
const PROP_DEBRIS = { crate: '#a0703c', barricade: '#a0703c', waterBarrel: '#7ab8e8', oilBarrel: '#3a3440', sandbags: '#d8c088', termiteMound: '#b08a5a',
  hive: '#e8b23a', sacredUrn: '#f0e0b0', crackedPillar: '#d8d2c0', totem: '#8a8f86' };

class Battle {
  constructor(opts) {
    this.opts = opts;
    this.seed = opts.seed != null ? opts.seed >>> 0 : randomSeed();
    this.rng = makeRng(this.seed);
    this.biomeId = BIOMES[opts.biome] ? opts.biome : 'forest';
    this.biome = BIOMES[this.biomeId];
    this.mode = opts.mode || 'test';
    this.headless = !!opts.headless;
    this.time = 0;          // tempo total da simulação
    this.fightTime = 0;     // tempo de luta (reinicia na revanche de docilização)
    this.state = 'intro';
    this.introT = opts.introTime != null ? opts.introTime : 1.6;
    this.endT = 0;
    this.fighters = [];
    this.props = [];
    this.zones = [];
    this.projectiles = [];
    this.aoes = [];
    this.fx = [];
    this.particles = [];
    this.texts = [];
    this.log = [];
    this.nextId = 1;
    this.bonds = opts.bonds || {};
    this.winner = null;
    this.endReason = null;
    this.lastAction = null;
    this.shake = 0;
    this.stats = { reactions: {}, crits: 0, kos: 0, dodges: 0, joint: 0, combos: 0, propUses: 0, abilityUses: {} };
    this.trainerName = opts.trainerName || null;
    // tática de cada lado (sem informar: 3) e Alfa (selvagem que vale por 3)
    const tac = Array.isArray(opts.tactics) ? opts.tactics : [];
    this.tactics = [0, 1].map((s) => clamp(Math.round(tac[s] != null ? +tac[s] || 0 : 3), 0, 3));
    this.alphaTier = this.mode === 'wild' ? clamp(Math.round(+opts.alpha || 0), 0, 3) : null;
    this.packTier = this.mode === 'pack' ? clamp(Math.round(+opts.pack || 0), 0, 3) : null;
    this.challenge = this.mode === 'pack' && !!opts.challenge;   // bando da Ilha dos Desafios (CHALLENGE)
    this.teams = [null, null];
    // cérebro dos traços: o alvo que o Líder escolheu para a equipe e quem derrubou um aliado (Vingativo), por lado
    this.calls = [null, null];
    this.grudge = [null, null];

    this.buildArena(opts.arenaSeed != null ? opts.arenaSeed : this.seed);
    (opts.teamA || []).forEach((m, i, arr) => this.spawnFighter(m, 0, i, arr.length));
    (opts.teamB || []).forEach((m, i, arr) => this.spawnFighter(m, 1, i, arr.length));
    const lv = this.fighters.reduce((s, f) => s + f.level, 0) / Math.max(1, this.fighters.length);
    this.envStat = 14 + lv * 0.4; // atributo "do ambiente" para explosões/raios
    this.initTeams();
    this.initPassives();
    if (this.packTier != null) this.initPack();
  }

  // -----------------------------------------------------------
  // Arena
  // -----------------------------------------------------------
  buildArena(seed) {
    const rng = makeRng((seed ^ 0xA5A5A5) >>> 0);
    this.arenaSeed = seed;
    const b = this.biome, B = ARENA;
    // arena desenhada (conteudo/arenas): zonas e objetos nos lugares escolhidos
    const L = this.opts.arena;
    if (L && Array.isArray(L.props) && Array.isArray(L.zones)) {
      this.arenaId = L.id || null;
      this.arenaName = L.name || null;
      for (const z of L.zones) if (ZONE_DEFS[z.type]) this.zones.push(this.makeZone({ type: z.type, x: z.x, y: z.y, r: z.r, rng, duration: Infinity }));
      for (const p of L.props) if (PROP_DEFS[p[0]]) this.addProp(p[0], p[1], p[2], rng);
      return;
    }
    for (const zc of b.zones) {
      const n = rng.int(zc.count[0], zc.count[1]);
      for (let i = 0; i < n; i++) {
        for (let tries = 0; tries < 40; tries++) {
          const r = rng.range(zc.size[0], zc.size[1]);
          const x = rng.range(B.x0 + r + 6, B.x1 - r - 6);
          const y = rng.range(B.y0 + 48 + r * 0.4, B.y1 - 48 - r * 0.4);
          if (this.zones.some((z) => dist(x, y, z.x, z.y) < z.r + r + 14)) continue;
          this.zones.push(this.makeZone({ type: zc.type, x, y, r, rng, duration: Infinity }));
          break;
        }
      }
    }
    const count = rng.int(b.propCount[0], b.propCount[1]);
    for (let i = 0; i < count; i++) {
      const type = rng.weighted(b.props);
      const def = PROP_DEFS[type];
      for (let tries = 0; tries < 50; tries++) {
        const x = rng.range(B.x0 + 14, B.x1 - 14);
        const y = rng.range(B.y0 + 14, B.y1 - 10);
        // mantém livres as áreas de entrada das equipes
        if (Math.abs(x - ARENA_W / 2) < 115 && (y > B.y1 - 52 || y < B.y0 + 48)) continue;
        if (this.props.some((p) => dist(x, y, p.x, p.y) < p.radius + def.radius + 16)) continue;
        if (this.zones.some((z) => dist(x, y, z.x, z.y) < z.r + def.radius + (def.solid ? 4 : -4))) continue;
        this.addProp(type, x, y, rng);
        break;
      }
    }
  }

  // style: zonas de habilidade com efeito próprio (santuário, fumaça, vórtice, armadilha, vapor, areia movediça)
  makeZone({ type, x, y, r, rng, duration, owner, ab, element, style }) {
    rng = rng || this.rng;
    const blobs = [{ x, y, r: r * 0.72 }];
    const n = 3 + Math.floor(rng() * 3);
    for (let i = 0; i < n; i++) {
      const a = rng() * Math.PI * 2, d = r * rng.range(0.25, 0.55);
      blobs.push({ x: x + dcos(a) * d, y: y + dsin(a) * d * 0.8, r: r * rng.range(0.35, 0.55) });
    }
    return {
      id: this.nextId++, type, x, y, r, blobs, duration, t: 0, tickT: rng() * 0.5,
      owner: owner || null, side: owner ? owner.side : null, ab: ab || null,
      element: element !== undefined ? element : (ZONE_DEFS[type] ? ZONE_DEFS[type].element : null),
      style: style || null,
      seed: Math.floor(rng() * 1e9),
    };
  }

  zoneContains(z, x, y, pad = 0) {
    for (const b of z.blobs) if (dist2(x, y, b.x, b.y) <= (b.r + pad) * (b.r + pad)) return true;
    return false;
  }
  inZoneStyle(f, style, side) {
    for (const z of this.zones) if (z.style === style && (side == null || z.side === side) && dist2(f.x, f.y, z.x, z.y) <= z.r * z.r) return z;
    return null;
  }
  inSmoke(f) { return !!this.inZoneStyle(f, 'smoke', f.side); }
  inSanctuary(f) { return !!this.inZoneStyle(f, 'sanctuary', f.side); }

  addProp(type, x, y, rng) {
    const def = PROP_DEFS[type];
    const p = {
      id: this.nextId++, type, def, x, y, radius: def.radius, hp: def.hp || 0,
      solid: !!def.solid, gone: false, carriedBy: null, lifted: false,
      variant: Math.floor((rng || this.rng)() * 4), rodT: def.rod ? (rng || this.rng).range(2, def.rod.every) : 0,
      hitFlash: 0,
    };
    if (def.vent) p.ventT = (rng || this.rng).range(2, def.vent.every);
    if (def.shots) p.shots = def.shots;
    this.props.push(p);
    return p;
  }

  // -----------------------------------------------------------
  // Lutadores
  // -----------------------------------------------------------
  spawnFighter(mon, side, idx, total) {
    const st = computeStats(mon);
    const ab = monsterAbilities(mon);
    const mods = Object.assign({}, (ab.passive && ab.passive.mods) || {});
    // nível da parte especial (elemento): as marcas que aplica duram mais e as reações que causa ficam mais fortes
    const elv = partLv(mon, 'special');
    if (elv > 1) { mods.statusDurMult = (mods.statusDurMult || 1) * (1 + PART_LV.mark * (elv - 1)); mods.reactionLv = PART_LV.reaction * (elv - 1); }
    const B = ARENA;
    const spread = TEAM_SPREAD[Math.min(total, MAX_SIDE)];
    const x = ARENA_W / 2 + (spread[idx] || 0) + (side === 0 ? -10 : 10);
    const stagger = total === 3 ? (idx === 1 ? 10 : 0) : total > 3 ? (idx % 2) * 14 : 0;
    // chefe grande entra mais para o meio (o corpo inteiro aparece na arena); só em luta de chefe
    const bossDrop = mon.boss && typeof mon.boss === 'object' ? clamp((mon.size - 1) * 50, 0, 100) : 0;
    const y = side === 0 ? B.y1 - 26 - stagger : B.y0 + 30 + stagger + bossDrop;
    // Chefe: mais vida, mais dano e menos tempo atordoado ({ hp, dmg, cc } na montagem da luta),
    // mais comportamentos ("mechanics", ver bossMech) que pedem estratégia, e fases (abaixo de uma
    // fração da vida, troca de comportamentos e/ou de dano).
    const boss = mon.boss && typeof mon.boss === 'object' ? {
      hp: Math.max(1, +mon.boss.hp || 1), dmg: Math.max(0.1, +mon.boss.dmg || 1), cc: clamp(+mon.boss.cc || 0, 0, 0.9),
      mechs: bossMechs(mon.boss.mechanics),
      phases: Array.isArray(mon.boss.phases) ? mon.boss.phases.slice(0, 3).map((ph) => ({ below: clamp(+ph.below || 0, 0.05, 0.95), mechanics: Array.isArray(ph.mechanics) ? ph.mechanics : null, dmg: ph.dmg != null ? Math.max(0.1, +ph.dmg) : null })).sort((x, y) => y.below - x.below) : [],
      phase: 0, shell: 0, rage: 0, thorns: 0, ethereal: 0, unstoppable: false,
      // (v0.32) Canto dos Ecos: os chefes que ele pode chamar (montados pelo servidor) e o que está na luta agora
      summons: Array.isArray(mon.boss.summons) ? mon.boss.summons.slice(0, 24) : [], minion: null,
    } : null;
    if (boss) { boss.baseDmg = boss.dmg; bossKeys(boss); }
    const alpha = !boss && side === 1 && this.alphaTier != null
      ? { tier: this.alphaTier, raged: false, shellT: ALPHA.shellEvery * 0.6, quakeT: ALPHA.quakeEvery * 0.8 } : null;
    // Bando: cada membro vale menos quanto maior o bando; o primeiro é o líder
    const pn = !boss && side === 1 && this.packTier != null ? clamp(total, 3, MAX_SIDE) : 0;
    const pack = pn ? { n: pn, lead: idx === 0, tier: this.packTier, howlT: PACK.howlEvery * 0.6 } : null;
    // função (sai da build: só conta para Formação, afinidade do traço e IA) e traços com efeitos;
    // chefes lutam só com os comportamentos deles
    const role = boss ? null : monsterRole(mon);
    const tfx = boss ? {} : traitFx(mon.traits, role, mon.btraits);   // o natural e os traços de batalha (v0.43)
    const ai = traitAi(mon.traits);
    if (tfx.noFlee) ai.flee = 0;
    // ataque básico à distância: mantém distância (vem da build, não de um rótulo)
    if (ab.basic && ab.basic.kind === 'projectile') ai.keepDist += 40;
    // comida do Cozinheiro (v0.20): o servidor põe mon.food só nas lutas que não são PvP; + fração dos atributos
    // (sem comida nada muda: as lutas de sempre dão o mesmo resultado)
    const food = !boss && mon.food && typeof mon.food === 'object' ? mon.food : null;
    const fd = (k) => (food && typeof food[k] === 'number' ? clamp(food[k], 0, 0.5) : 0);
    const hpMul = (mods.hpMult || 1) * Math.max(0.5, 1 + (tfx.hp || 0)) * (1 + fd('hp'));
    const normalHp = st.hp * hpMul;
    const maxHp = normalHp * (boss ? boss.hp : 1) * (alpha ? ALPHA.hp : 1) * (pack ? PACK.hp[pack.n] * (pack.lead ? PACK.leaderHp : 1) * (this.challenge ? CHALLENGE.hp : 1) : 1);
    const startFrac = mon.hpFrac != null ? clamp(mon.hpFrac, 0, 1) : 1;
    const f = {
      id: this.nextId++, mon, uid: mon.id, side, name: mon.name, element: mon.element, family: mon.family,
      level: mon.level, size: mon.size, traits: mon.traits.slice(), ai, brain: boss ? {} : brainOf(mon.traits),
      role, tfx, alpha, pack, tactics: this.tactics[side], team: null, keys: boss ? [] : monsterKeys(mon),
      basic: ab.basic, specials: [ab.special1, ab.special2].filter(Boolean), passive: ab.passive, mods,
      rangeMult: mods.rangeMult || 1,
      radius: BODY.base + BODY.perSize * mon.size,
      x, y, vx: 0, vy: 0, kx: 0, ky: 0, z: 0, facing: side === 0 ? 1 : -1,
      maxHp, hp: maxHp * startFrac, energy: Math.min(ENERGY_MAX, START_ENERGY + (tfx.startEnergy || 0)), energyMax: ENERGY_MAX,
      base: {
        regen: st.enRegen, castSpd: st.castSpd, atkSpd: st.atkSpd * (1 + fd('spd')), move: st.moveSpd,
        elem: st.elem * (1 + fd('elem')), str: st.str * (1 + fd('str')), def: st.def * (1 + fd('def')), edef: st.edef * (1 + fd('def')), crit: st.crit,
        weight: mon.weight * (mods.weightMult || 1) * (boss ? 4 : alpha ? ALPHA.weight : 1),
      },
      statuses: [], shield: 0, shieldT: 0,
      ko: mon.ko || startFrac <= 0, cast: null, action: null, dodge: null, threat: null,
      basicCd: 0.3 + this.rng() * 0.6, aiT: this.rng() * 0.2, target: null, intent: null, intentT: 0, intentStale: 0,
      prop: { goal: null, cd: 1 + this.rng() * 2.5, carrying: null, interacting: null },
      strafe: this.rng() < 0.5 ? -1 : 1, strafeT: 1 + this.rng() * 3,
      anim: { hit: 0, attack: 0, attackDx: 0, attackDy: 0, bob: this.rng() * 10, castGlow: 0 },
      stats: { dmgDealt: 0, dmgTaken: 0, healed: 0, kos: 0, crits: 0, reactions: 0, dodges: 0, guarded: 0, uses: {}, shieldGiven: 0, dotDealt: 0, ccTime: 0, interrupts: 0 },
      nextCrit: false, lastAttacker: null, lastHitT: -99, slamCd: 0, isClone: false, dead: false,
      jointGlow: 0, zone: null,
      // retornos decrescentes de controle; contadores de acertos e de reações
      dr: { hardUntil: -1, soft: {} }, hitN: 0, dodgeCd: 0.4 + this.rng() * 0.6, ghostT: 0,
      careCd: 0, tauntPulseT: mods.tauntPulse ? mods.tauntPulse * 0.5 : 0, auraT: 0,
      lastStandUsed: false, wallStunUntil: -1,
      // chefe e Alfa: danos, curas e escudos que são "% da vida" usam a vida de um monstro normal (senão
      // queimar um chefe seria forte demais, e ele se curaria demais com a própria passiva)
      // (membro de bando: a vida "normal" dele já é a do bando)
      boss, pctHp: normalHp * (pack ? PACK.hp[pack.n] : 1),
    };
    f.evasion = boss ? 0 : this.baseEvasion(f);
    if (f.ko) f.hp = 0;
    this.fighters.push(f);
    return f;
  }

  // Agilidade (0 a 1,6): a velocidade de movimento (com o tamanho) decide quanto as fontes de esquiva valem
  agilityOf(f) { return clamp((this.moveSpeed(f) - AGILITY.slow) / AGILITY.span, 0, AGILITY.max); }
  // Esquiva contra ataques básicos: só com fonte (traço evasivo ou passiva ágil), vezes a agilidade;
  // sem fonte, nenhuma (esquivar não é de todo monstro)
  baseEvasion(f) {
    const src = f.ai.evade + (f.mods.evadeAdd || 0) + (f.tfx.evade || 0);
    if (src <= 0) return 0;
    return clamp(src * this.agilityOf(f) + Math.max(0, 1 - f.size) * 0.06, 0, 0.4);
  }

  // Formação (funções diferentes) e Ressonância (2+ do mesmo elemento): valem para a equipe toda
  initTeams() {
    for (const side of [0, 1]) {
      const fs = this.realFighters(side);
      const team = { formation: null, resonance: [], dmg: 0, dmgTaken: 0, heal: 0, hp: 0, atkSpd: 0, regen: 0 };
      if (fs.length >= 2 && !fs.some((f) => f.boss)) {
        team.formation = formationOf(fs.map((f) => f.role).filter(Boolean));
        const counts = {};
        for (const f of fs) counts[f.element] = (counts[f.element] || 0) + 1;
        for (const el of ELEMENT_IDS) if (counts[el] >= 2) team.resonance.push({ element: el, mult: counts[el] >= 3 ? RESONANCE_TRIO : 1 });
      }
      // contra chefes a Formação vale o dobro (FORMATION.bossMult): planejar a equipe decide a luta
      const fk = this.mode === 'boss' ? FORMATION.bossMult : 1;
      if (team.formation) { team.dmg += FORMATION[team.formation].dmg * fk; team.dmgTaken += FORMATION[team.formation].dmgTaken * fk; }
      for (const r of team.resonance) {
        const R = RESONANCE[r.element];
        for (const k of ['dmg', 'dmgTaken', 'heal', 'hp', 'atkSpd', 'regen']) if (R[k]) team[k] += R[k] * r.mult;
      }
      this.teams[side] = team;
      for (const f of fs) {
        f.team = team;
        if (team.hp) {
          const frac = f.maxHp > 0 ? f.hp / f.maxHp : 0;
          f.maxHp *= 1 + team.hp; f.pctHp *= 1 + team.hp; f.hp = f.maxHp * frac;
        }
      }
      const who = side === 0 ? 'Sua equipe' : 'Inimigos';
      if (team.formation) this.addLog(who + ': ' + FORMATION[team.formation].name + (fk > 1 ? ' (dobrada contra o chefe)' : '') + '!', 'sys', side);
      for (const r of team.resonance) this.addLog(who + ': Ressonância ' + RESONANCE[r.element].name + (r.mult > 1 ? ' (tripla)' : '') + '!', 'sys', side);
    }
  }

  initPassives() {
    for (const f of this.fighters) {
      if (f.mods.unstable) {
        const keys = ['str', 'elem', 'atkSpd', 'move', 'regen', 'crit'];
        const k = this.rng.pick(keys);
        f.base[k] *= 1 + f.mods.unstable;
        f.unstableStat = k;
        if (k === 'move' && !f.boss) f.evasion = this.baseEvasion(f);
      }
    }
  }

  alive(f) { return f && !f.ko && !f.dead; }
  targetable(f) {
    if (!this.alive(f)) return false;
    if (this.hasStatus(f, 'stealth') || this.hasStatus(f, 'phased') || this.hasStatus(f, 'cocooned')) return false;
    if (f.action && (f.action.type === 'leap' || f.action.type === 'dive' || f.action.type === 'swoop' || f.action.type === 'thrown')) return false;
    return true;
  }
  realFighters(side) { return this.fighters.filter((f) => !f.isClone && (side == null || f.side === side)); }
  alliesOf(f, includeSelf = true) {
    return this.fighters.filter((o) => o.side === f.side && !o.isClone && this.alive(o) && (includeSelf || o !== f));
  }
  enemiesOf(f, includeClones = true) {
    return this.fighters.filter((o) => o.side !== f.side && this.targetable(o) && (includeClones || !o.isClone));
  }
  koAllies(f) { return this.fighters.filter((o) => o.side === f.side && !o.isClone && o.ko).length; }
  edgeDist(a, b) { return dhypot(b.x - a.x, b.y - a.y) - a.radius - b.radius; }
  bondOf(a, b) {
    if (!a || !b || !a.uid || !b.uid) return null;
    const key = a.uid < b.uid ? a.uid + '|' + b.uid : b.uid + '|' + a.uid;
    return this.bonds[key] || null;
  }
  isAlone(f) {
    for (const o of this.fighters) if (o !== f && o.side === f.side && !o.isClone && this.alive(o) && dist2(o.x, o.y, f.x, f.y) < 90 * 90) return false;
    return true;
  }
  // melhor aura de líder (de outro aliado de pé)
  leaderBonus(f, key) {
    let best = 0;
    for (const a of this.fighters) if (a !== f && a.side === f.side && !a.isClone && this.alive(a) && a.tfx && a.tfx[key] > best) best = a.tfx[key];
    return best;
  }
  debuffCount(f) { let n = 0; for (const s of f.statuses) { const k = STATUS_DEFS[s.id].kind; if (k === 'debuff' || k === 'mark') n++; } return n; }

  // ----------------- status -----------------
  hasStatus(f, id) { for (const s of f.statuses) if (s.id === id) return s; return null; }
  removeStatus(f, id) { f.statuses = f.statuses.filter((s) => s.id !== id); }
  // src: quem aplicou (controlador: dura mais e expõe o alvo)
  addStatus(f, id, dur, data, src) {
    if (!this.alive(f) || f.isClone) return null;
    const def = STATUS_DEFS[id];
    if (!def || !(dur > 0)) return null;
    const hardish = def.dr === 'hard' || id === 'silenced';
    // Chefe: controle (atordoar, petrificar, apavorar, confundir, silenciar, enraizar) só serve para quebrar o golpe
    // carregado; fora da carga ele resiste (cada comportamento tem a sua resposta: controle não é resposta para tudo).
    // Imparável (comportamento): nem na carga.
    if (f.boss && (hardish || def.dr === 'root')) {
      const charging = f.cast && f.cast.ab.bossMove;
      if (f.boss.unstoppable || !charging || !hardish) {
        if (!(data && data.quiet) && !(this.time - (f.boss.resistT == null ? -9 : f.boss.resistT) < 1.2)) {
          f.boss.resistT = this.time;
          this.addText(f.x, f.y - 28, f.boss.unstoppable ? 'IMPARÁVEL' : 'RESISTIU', '#ffb13b');
        }
        return null;
      }
    }
    // golpe carregado de chefe: cada controle conta; os primeiros são absorvidos pela carga, e o que
    // completa a conta quebra a carga mesmo se o chefe estiver imune ao controle em si
    if (f.boss && f.cast && f.cast.ab.bossMove && hardish) {
      f.cast.hits = (f.cast.hits || 0) + 1;
      if (f.cast.hits < f.cast.ab.bossMove.resist) {
        this.addText(f.x, f.y - 30, 'RESISTIU ' + f.cast.hits + '/' + f.cast.ab.bossMove.resist, '#ffd27a');
        return null;
      }
      this.interruptCast(f, 'CARGA QUEBRADA!', src);
    }
    if (def.kind === 'cc' || def.dr === 'silence' || def.dr === 'root') {
      const red = Math.min(0.75, (f.mods.ccReduce || 0) + (f.tfx.ccReduce || 0));
      dur *= 1 - red;
      if (f.boss) dur *= 1 - f.boss.cc;
      if (f.alpha) dur *= 1 - ALPHA.cc;
    }
    // imune a Defesa Reduzida (Couraça), menos o chefe: nele a Defesa Reduzida é a resposta da Carapaça
    if (id === 'armorBreak' && f.mods.noArmorBreak && !f.boss) return null;
    if (def.kind === 'mark') {
      if (f.mods.immuneOwnMark && ELEMENTS[f.element].status === id) return null;
      if (f.mods.markResist) dur *= 1 - f.mods.markResist;
    }
    const hostile = src && src !== f && src.side !== f.side && !src.isClone;
    if (hostile && (def.kind === 'debuff' || def.kind === 'cc')) dur *= src.mods.ccMult || 1;
    // retornos decrescentes (efeito de zona só renova, não conta)
    const noDr = data && data.noDr;
    if (def.dr && !noDr) {
      const m = this.drMult(f, def.dr);
      if (m <= 0) { if (!(data && data.quiet)) this.addText(f.x, f.y - 28, 'IMUNE', '#e8f1f2'); return null; }
      dur *= m;
    }
    let s = this.hasStatus(f, id);
    const before = s ? Math.max(0, s.dur - s.t) : 0;
    if (!this.headless) this.statusPop(f, id, def, !!s);
    if (s) {
      s.dur = Math.max(s.dur - s.t, dur);
      s.t = 0;
      s.done = 0; s.paidT = 0; // efeitos ao longo do tempo recomeçam a contagem (o restante já entra no novo total)
      if (data) Object.assign(s, data);
    } else {
      s = Object.assign({ id, t: 0, dur, tick: 0 }, data || {});
      f.statuses.push(s);
    }
    // (estatística: o tempo de controle que este efeito somou, para quem aplicou)
    if (hostile && (def.kind === 'cc' || def.dr === 'silence' || def.dr === 'root')) src.stats.ccTime += Math.max(0, s.dur - before);
    if (def.dr && !noDr) {
      if (def.dr === 'hard') f.dr.hardUntil = this.time + s.dur + (f.boss ? DR_TUNING.bossImmune : f.alpha ? DR_TUNING.alphaImmune : DR_TUNING.hardImmune);
      else { const g = f.dr.soft[def.dr]; g.end = Math.max(g.end, this.time + s.dur); }
    }
    if (def.kind === 'cc') {
      if (f.cast) this.interruptCast(f, null, hostile ? src : null);
      if (f.prop.interacting) f.prop.interacting = null;
      if (f.action && f.action.type !== 'thrown' && f.action.type !== 'pulled') this.endAction(f, true);
      f.dodge = null;
    }
    if (id === 'silenced' && f.cast && f.cast.kind === 'special') this.interruptCast(f, null, hostile ? src : null);
    if (id === 'rooted' && f.action && MOBILITY_KINDS.includes(f.action.type)) this.endAction(f, true);
    // Controlador: o alvo fica Exposto enquanto sofre um efeito negativo dele
    if (hostile && src.mods.exposes && (def.kind === 'debuff' || def.kind === 'cc') && id !== 'exposed') {
      this.addStatus(f, 'exposed', Math.max(s.dur, EXPOSED_DUR));
    }
    return s;
  }
  // efeito que acabou de pegar: setas subindo (buff) ou descendo (debuff) e o ícone do controle
  // saltando sobre o alvo; renovação só mostra de novo depois de um tempo (zonas renovam sem parar)
  statusPop(f, id, def, renewed) {
    if (def.kind === 'mark' || id === 'trailing') return;
    const pops = this.pops || (this.pops = new Map());
    const key = f.id + ':' + id, last = pops.get(key);
    if (renewed && last != null && this.time - last < 1.6) return;
    pops.set(key, this.time);
    this.addFx({ type: 'statusPop', f, kind: def.kind, icon: def.icon, color: def.color, dur: def.kind === 'cc' ? 1 : 0.9 });
  }
  // multiplicador de duração pelos retornos decrescentes (0 = imune agora)
  drMult(f, group) {
    if (group === 'hard') return this.time < f.dr.hardUntil ? 0 : 1;
    const g = f.dr.soft[group] || (f.dr.soft[group] = { end: -99, n: 0 });
    g.n = this.time < g.end + DR_TUNING.window ? Math.min(g.n + 1, DR_TUNING.steps.length - 1) : 0;
    return DR_TUNING.steps[g.n];
  }
  isCC(f) { return !!(this.hasStatus(f, 'stunned') || this.hasStatus(f, 'petrified') || this.hasStatus(f, 'feared') || this.hasStatus(f, 'confused')); }
  ccImmune(f) { return this.time < f.dr.hardUntil && !this.isCC(f); }
  addPoison(src, f, n) {
    const T = STATUS_TUNING.poisoned, s = this.hasStatus(f, 'poisoned');
    const stacks = Math.min(T.max, (s ? s.stacks || 1 : 0) + n);
    this.addStatus(f, 'poisoned', T.dur, { stacks, src }, src);
  }
  // Toxina (v0.18): cada dose nova renova todas (até o teto); o valor de cada dose é fixo (não escala com Força
  // nem com Elemento): cresce só com o nível de quem aplica, na mesma conta da vida (vale igual em qualquer nível)
  addToxin(src, f, n) {
    const T = STATUS_TUNING.toxin, s = this.hasStatus(f, 'toxin');
    const stacks = Math.min(T.max, (s ? s.stacks || 1 : 0) + n);
    const dps = Math.max(T.dps * levelHpScale(src && src.level ? src.level : 1), s ? s.dps || 0 : 0);
    this.addStatus(f, 'toxin', T.dur * ((src && src.mods && src.mods.toxinDur) || 1), { stacks, src, dps }, src);
  }

  // Chefe: fases e comportamentos (cada um com o seu jeito de ser combatido; ver bossMech)
  stepBoss(f, dt) {
    const B = f.boss;
    while (B.phase < B.phases.length && f.hp / f.maxHp < B.phases[B.phase].below) {
      const ph = B.phases[B.phase++];
      if (ph.mechanics) {
        if (f.cast && f.cast.ab.bossMove) { f.cast = null; f.anim.castGlow = 0; }
        B.mechs = bossMechs(ph.mechanics);
        bossKeys(B);
      }
      if (ph.dmg != null) B.baseDmg = ph.dmg;
      this.addText(f.x, f.y - 42, 'NOVA FASE!', '#ff6a5a', true);
      this.addLog(f.name + ' mudou de fase!', 'sys');
    }
    let mul = 1, shell = 0, rage = 0;
    for (const m of B.mechs) {
      switch (m.type) {
        case 'charge': {
          if (f.cast && f.cast.ab === m.ab) break;   // conjurando agora
          m.t -= dt;
          if (m.t > 0 || f.cast || f.action || this.isCC(f) || this.hasStatus(f, 'silenced') || !this.enemiesOf(f, true).length) break;
          m.t = m.every;
          this.startCast(f, m.ab, f, 'special', { noEnergy: true });
          this.addText(f.x, f.y - 42, 'CARREGANDO!', '#ffb13b', true);
          this.addLog(f.name + ' está carregando ' + m.name + '! ' + (m.resist > 1 ? m.resist + ' controles seguidos (atordoar, petrificar, apavorar ou silenciar) interrompem.' : 'Atordoar, petrificar, apavorar ou silenciar interrompe.'), 'sys');
          break;
        }
        case 'pulse':
          m.t -= dt;
          if (m.t > 0) break;
          m.t = m.every;
          this.addFx({ type: 'ring', x: f.x, y: f.y, r: 420, color: '#c9a0ff', dur: 0.5, vfx: 'quake' });
          this.addText(f.x, f.y - 42, m.name.toUpperCase() + '!', '#c9a0ff', true);
          for (const e of this.enemiesOf(f, true)) this.dealDamage(f, e, f.pctHp * m.power, { type: 'true', color: '#c9a0ff', mech: true });
          break;
        case 'regen':
          // com dano ao longo do tempo de Ferimentos (sangrar, veneno, Toxina, Definhar; até 4 s depois: a ferida demora a
          // fechar) o chefe não se cura
          if (this.hasStatus(f, 'bleeding') || this.hasStatus(f, 'poisoned') || this.hasStatus(f, 'toxin') || this.hasStatus(f, 'withering')) m.cut = 4;
          else if (m.cut > 0) m.cut -= dt;
          else if (f.hp < f.maxHp) this.heal(f, f, f.maxHp * m.power * dt, { silent: true, mech: true });
          break;
        case 'shell':
          shell = Math.max(shell, m.power);
          break;
        case 'noheal':
          m.t -= dt;
          if (m.t > 0) break;
          m.t = m.every;
          this.addFx({ type: 'ring', x: f.x, y: f.y, r: 420, color: '#8fd65a', dur: 0.5 });
          this.addText(f.x, f.y - 42, m.name.toUpperCase() + '!', '#8fd65a', true);
          this.addLog(f.name + ' usou ' + m.name + ': a cura da sua equipe cai ' + Math.round(m.power * 100) + '% por ' + m.dur + ' s (purificar tira).', 'sys');
          for (const e of this.enemiesOf(f, false)) this.addStatus(e, 'grievous', m.dur, { noDr: true, healMult: 1 - m.power }, f);
          break;
        case 'silence':
          m.t -= dt;
          if (m.t > 0) break;
          m.t = m.every;
          this.addFx({ type: 'ring', x: f.x, y: f.y, r: 420, color: '#b8c4ff', dur: 0.5 });
          this.addText(f.x, f.y - 42, m.name.toUpperCase() + '!', '#b8c4ff', true);
          this.addLog(f.name + ' usou ' + m.name + ': sua equipe fica sem habilidades especiais por ' + m.dur + ' s.', 'sys');
          for (const e of this.enemiesOf(f, false)) this.addStatus(e, 'silenced', m.dur, null, f);
          break;
        case 'hunt': {
          if (f.cast && f.cast.ab === m.ab) break;   // mirando agora
          m.t -= dt;
          if (m.t > 0 || f.cast || f.action || this.isCC(f) || this.hasStatus(f, 'silenced')) break;
          const prey = this.huntTarget(f);
          if (!prey) break;
          m.t = m.every;
          this.startCast(f, m.ab, prey, 'special', { noEnergy: true });
          this.addText(prey.x, prey.y - 30, 'PRESA!', '#ff6a5a', true);
          this.addLog(f.name + ' mira ' + prey.name + ', o de menos vida (' + m.name + ')! Proteger, Casulo ou escudo salvam; Provocar não segura.', 'sys');
          break;
        }
        case 'enrage': {
          // enfraquecido ou cansado, a fúria diminui em vez de crescer
          if (this.hasStatus(f, 'weakened') || this.hasStatus(f, 'tired')) m.t = Math.max(0, m.t - dt);
          else m.t += dt;
          const n = m.t < m.after ? 0 : 1 + Math.floor((m.t - m.after) / m.every);
          if (n > m.n) this.addText(f.x, f.y - 42, 'ENFURECIDO!', '#ff3b3b', true);
          else if (n < m.n) this.addText(f.x, f.y - 42, 'FÚRIA CONTIDA', '#b38bd9');
          m.n = n;
          if (!n) break;
          mul *= Math.min(m.max, 1 + m.step * n);
          rage = n;
          break;
        }
        // ---------- provas da v0.32 ----------
        case 'hitshield': {
          if (m.on) {
            m.left -= dt;
            if (m.left > 0) break;
            // ninguém quebrou a couraça a tempo: a Nevasca leva quase toda a vida de cada um
            m.on = false; m.t = m.every;
            this.addFx({ type: 'ring', x: f.x, y: f.y, r: 480, color: '#dff6ff', dur: 0.9, vfx: 'quake' });
            this.shake = Math.max(this.shake, 9);
            this.addText(f.x, f.y - 46, 'NEVASCA ABSOLUTA!', '#dff6ff', true);
            this.addLog(f.name + ': a ' + m.name + ' não quebrou e a nevasca varreu a equipe!', 'sys');
            for (const e of this.fighters) {
              if (e.side === f.side || e.isClone || !this.alive(e)) continue;
              this.dealDamage(f, e, e.maxHp * m.power, { type: 'true', raw: true, pierce: true, noGuard: true, color: '#dff6ff', mech: true });
            }
            break;
          }
          m.t -= dt;
          if (m.t > 0 || f.cast || this.isCC(f)) break;
          m.on = true; m.left = m.dur; m.n = 0; m.shown = 0;
          this.addFx({ type: 'shieldForm', f, dur: 0.6 });
          this.addText(f.x, f.y - 46, m.name.toUpperCase() + '!', '#bfe8ff', true);
          this.addLog(f.name + ' ergueu a ' + m.name + ': ' + m.hits + ' golpes em ' + m.dur + ' s a quebram (conta cada acerto, não o dano: golpes rápidos e que acertam várias vezes). Se não quebrar, a nevasca leva quase toda a vida da equipe!', 'sys');
          break;
        }
        case 'toxic': {
          m.t -= dt;
          if (m.t > 0) break;
          m.t = m.every;
          // o ar da arena envenena todos (as doses acumulam; só purificar zera)
          for (const e of this.fighters) {
            if (e.side === f.side || e.isClone || !this.alive(e)) continue;
            const s = this.hasStatus(e, 'toxic');
            this.addStatus(e, 'toxic', 600, { stacks: Math.min(m.max, (s ? s.stacks || 1 : 0) + 1), pct: m.power, src: f, noDr: true, quiet: true }, f);
          }
          break;
        }
        case 'crush': {
          if (f.cast && f.cast.ab === m.ab) break;   // mirando agora
          m.t -= dt;
          if (m.t > 0 || f.cast || f.action || this.isCC(f) || this.hasStatus(f, 'silenced')) break;
          const v = this.crushTarget(f);
          if (!v) break;
          m.t = m.every;
          this.startCast(f, m.ab, v, 'special', { noEnergy: true });
          this.addText(v.x, v.y - 30, 'NA MIRA!', '#ff6a3d', true);
          this.addLog(f.name + ' mira ' + v.name + ' com ' + m.name + '! Se derrubar, golpeia o próximo na hora: Provocar (ou quem chama a atenção) leva o golpe para o tanque.', 'sys');
          break;
        }
        case 'summon': {
          if (B.minion && this.alive(B.minion)) break;   // um eco de cada vez
          m.t -= dt;
          if (m.t > 0 || f.cast || this.isCC(f) || !B.summons.length) break;
          m.t = m.every;
          this.summonBoss(f, B.summons[Math.floor(this.rng() * B.summons.length)], m);
          break;
        }
        case 'chaos':
          // o sorteio de cada conjuração vale para todo o dano dele até a próxima (ver startCast)
          mul *= m.mult;
          if (f.cast && f.cast.ab === m.ab) break;
          m.t -= dt;
          if (m.t > 0 || f.cast || f.action || this.isCC(f)) break;
          m.t = m.every;
          this.startCast(f, m.ab, f, 'special', { noEnergy: true });
          this.addText(f.x, f.y - 46, 'A VERDADE SE ROMPE...', '#e9d8ff', true);
          break;
      }
    }
    B.dmg = B.baseDmg * mul;
    bossKeys(B);
    B.rage = rage;
  }

  // ---------- (v0.32) ----------
  // Verdade Caótica: o chefe inimigo sorteou um dano forte (o próximo golpe dele dói): hora de erguer escudos
  chaosThreat(f) {
    for (const e of this.fighters) if (e.side !== f.side && e.boss && e.boss.chaos && e.boss.chaos.mult >= 1.8 && this.alive(e)) return true;
    return false;
  }
  // Golpe Devastador: provocado, no provocador; senão em quem chama a atenção perto dele (Guardião, Presença Imponente);
  // senão no inimigo com menos vida
  crushTarget(f) {
    const tt = this.hasStatus(f, 'taunted');
    if (tt && tt.src && tt.src.side !== f.side && this.targetable(tt.src)) return tt.src;
    const foes = this.enemiesOf(f, false);
    let best = null, bv = Infinity;
    for (const e of foes) {
      if (!(this.guardOf(e) > 0 || e.mods.tauntAura)) continue;
      const d = this.edgeDist(f, e);
      if (d < TAUNT_RANGE * (e.mods.tauntAura || 1) && d < bv) { bv = d; best = e; }
    }
    if (best) return best;
    for (const e of foes) { const v = e.hp + (e.hp / e.maxHp) * 1e-3; if (v < bv) { bv = v; best = e; } }
    return best;
  }
  // Couraça de Gelo: conta acertos (não dano) de monstros inimigos; danos ao longo do tempo, reflexos e respingos não contam
  hitShieldHit(src, f, m, o) {
    if (!src || src.isClone || src.side === f.side || o.dot || o.raw || o.guardHit || o.mech) return;
    m.n++;
    if (m.n < m.hits) {
      if (this.time - m.shown >= 0.15 || m.n === m.hits - 1) { m.shown = this.time; this.addText(f.x, f.y - 40, m.n + '/' + m.hits, '#bfe8ff'); }
      return;
    }
    // quebrou: o gelo estilhaça e atordoa o chefe um instante (mesmo ele resistindo a controle)
    m.on = false; m.t = m.every;
    this.spawnParticles(f.x, f.y - 10, '#dff6ff', 24);
    this.shake = Math.max(this.shake, 5);
    this.addText(f.x, f.y - 46, 'COURAÇA PARTIDA!', '#dff6ff', true);
    this.addLog(src.name + ' deu o golpe que partiu a ' + m.name + '!', 'sys');
    if (m.stun > 0) {
      if (f.cast) this.interruptCast(f);
      f.action = null; f.dodge = null;
      f.statuses = f.statuses.filter((x) => x.id !== 'stunned');
      f.statuses.push({ id: 'stunned', t: 0, dur: m.stun, tick: 0 });
      if (!this.headless) this.statusPop(f, 'stunned', STATUS_DEFS.stunned, false);
    }
  }
  // Canto dos Ecos: a versão fraca de outro chefe entra na luta ao lado de quem chamou (com os comportamentos dele)
  summonBoss(f, spec, m) {
    if (!spec || !spec.mon) return null;
    const mon = JSON.parse(JSON.stringify(spec.mon));
    mon.id = 'eco' + this.nextId;
    mon.hpFrac = 1; mon.ko = false;
    // (mais fraco também nos comportamentos: a força de cada um vezes a do eco)
    const mechanics = (Array.isArray(spec.mechanics) ? spec.mechanics : []).filter((x) => x && x.type !== 'summon').map((x) => Object.assign({}, x, x.power != null ? { power: x.power * m.dmg } : null));
    mon.boss = { hp: Math.max(0.2, (+spec.hp || 1) * m.hp), dmg: Math.max(0.1, (+spec.dmg || 1) * m.dmg), cc: clamp(+spec.cc || 0, 0, 0.9), mechanics, phases: [] };
    const e = this.spawnFighter(mon, f.side, 0, 1);
    const sideX = f.x < (ARENA.x0 + ARENA.x1) / 2 ? 1 : -1;
    e.x = clamp(f.x + sideX * (f.radius + e.radius + 24), ARENA.x0 + e.radius, ARENA.x1 - e.radius);
    e.y = clamp(f.y + 16, ARENA.y0 + e.radius, ARENA.y1 - e.radius);
    e.minionOf = f;
    e.team = f.team;
    f.boss.minion = e;
    this.addFx({ type: 'ring', x: e.x, y: e.y, r: 70, color: '#bfe8ff', dur: 0.7 });
    this.addFx({ type: 'link', a: f, b: e, dur: 0.7, color: '#bfe8ff' });
    this.addText(e.x, e.y - 40, 'ECO: ' + e.name.toUpperCase() + '!', '#bfe8ff', true);
    this.addLog(f.name + ' cantou e chamou o eco de ' + e.name + ' (' + m.name + ')!', 'sys');
    return e;
  }
  // Verdade Caótica: cada conjuração sorteia o dano até a próxima; quanto menos vida, mais chance de um dano imenso
  chaosRoll(f) {
    const m = f.boss.chaos;
    const spike = m.spike * (1 - clamp(f.hp / f.maxHp, 0, 1));
    const huge = this.rng() < spike;
    m.mult = huge ? m.huge * (0.85 + 0.3 * this.rng()) : m.min + (m.max - m.min) * this.rng();
    this.addText(f.x + 18, f.y - 34, 'x' + fmtNum(m.mult, 1) + (huge ? '!!' : ''), huge ? '#ff4d6d' : m.mult >= 1 ? '#ffd27a' : '#9fd8ff', huge);
    if (huge) { this.shake = Math.max(this.shake, 5); this.addLog(f.name + ': a verdade se distorce, o próximo golpe é imenso (x' + fmtNum(m.mult, 1) + ')!', 'sys'); }
  }
  // Fuga: o melhor ponto da arena para ficar longe de todos (sem passar no meio deles), refeito a cada 0,4 s
  fleeGoal(f, enemies) {
    const m = f.boss.flee;
    m.planT -= SIM_DT;
    if (m.goal && m.planT > 0 && dhypot(m.goal.x - f.x, m.goal.y - f.y) > 8) return m.goal;
    m.planT = 0.4;
    const B = ARENA, pad = f.radius + 6;
    let best = null, bs = -Infinity;
    for (let i = 0; i < 6; i++) {
      for (let j = 0; j < 4; j++) {
        const x = B.x0 + pad + (B.x1 - B.x0 - 2 * pad) * i / 5, y = B.y0 + pad + (B.y1 - B.y0 - 2 * pad) * j / 3;
        let safe = Infinity, block = 0;
        const dx = x - f.x, dy = y - f.y, L2 = dx * dx + dy * dy || 1;
        for (const e of enemies) {
          safe = Math.min(safe, dhypot(e.x - x, e.y - y) - e.radius);
          // passar perto de um inimigo no caminho é arriscado
          const k = clamp(((e.x - f.x) * dx + (e.y - f.y) * dy) / L2, 0, 1);
          if (dhypot(f.x + dx * k - e.x, f.y + dy * k - e.y) < e.radius + f.radius + 12) block++;
        }
        const sc = safe - 0.35 * Math.sqrt(L2) - 120 * block;
        if (sc > bs) { bs = sc; best = { x, y }; }
      }
    }
    m.goal = best ? { x: best.x, y: best.y, stop: 6 } : null;
    return m.goal;
  }

  // presa da Caçada: o inimigo com menos vida (em pontos: passa por cima do tanque e cai em quem é frágil ou já
  // está ferido; empate pela fração da vida)
  huntTarget(f) {
    let best = null, bv = Infinity;
    for (const e of this.enemiesOf(f, false)) {
      const v = e.hp + (e.hp / e.maxHp) * 1e-3;
      if (v < bv) { bv = v; best = e; }
    }
    return best;
  }

  // Alfa (selvagem que vale por 3): comportamentos por nível
  stepAlpha(f, dt) {
    const A = f.alpha;
    if (A.tier >= 1 && !A.raged && f.hp / f.maxHp < ALPHA.rageBelow) {
      A.raged = true;
      this.addStatus(f, 'enraged', ALPHA.rageDur);
      this.addText(f.x, f.y - 40, 'FÚRIA DO ALFA!', '#ff3b3b', true);
      this.addLog(f.name + ' ficou furioso!', 'rage', f.side);
    }
    if (A.tier >= 2) {
      A.shellT -= dt;
      if (A.shellT <= 0) {
        A.shellT = ALPHA.shellEvery;
        this.addShield(f, f.maxHp * ALPHA.shellPct, ALPHA.shellDur, f);
        this.addFx({ type: 'shield', x: f.x, y: f.y, dur: 0.6 });
        this.addText(f.x, f.y - 40, 'COURAÇA!', '#9fd8ff', true);
      }
    }
    if (A.tier >= 3) {
      A.quakeT -= dt;
      if (A.quakeT <= 0 && !f.cast && !this.isCC(f)) {
        A.quakeT = ALPHA.quakeEvery;
        this.addFx({ type: 'ring', x: f.x, y: f.y, r: ALPHA.quakeRadius, color: '#ffb13b', dur: 0.45, vfx: 'quake' });
        this.shake = Math.max(this.shake, 4);
        this.addText(f.x, f.y - 40, 'ONDA DE CHOQUE!', '#ffb13b', true);
        for (const e of this.enemiesOf(f, false)) {
          if (this.edgeDist(f, e) > ALPHA.quakeRadius) continue;
          if (this.dodging(e)) { this.dodged(e, f, 'ESQUIVOU'); continue; }
          this.dealDamage(f, e, f.pctHp * ALPHA.quakePct, { type: 'true', color: '#ffb13b' });
          if (this.alive(e)) this.knockback(f, e, 70, f.x, f.y);
        }
      }
    }
  }

  // Passivas que agem com o tempo (provocação, aura curativa)
  stepRole(f, dt) {
    if (f.mods.tauntPulse) {
      f.tauntPulseT -= dt;
      if (f.tauntPulseT <= 0) {
        const near = this.enemiesOf(f, false).filter((e) => this.edgeDist(f, e) < 70);
        if (near.length && !this.isCC(f)) {
          f.tauntPulseT = f.mods.tauntPulse;
          for (const e of near) if (this.addStatus(e, 'taunted', 2, { src: f, quiet: true }, f)) e.target = f;
          this.addFx({ type: 'ring', x: f.x, y: f.y, r: 70, color: '#ff7a3d', dur: 0.4, vfx: 'roar' });
          this.addText(f.x, f.y - 30, 'PROVOCOU!', '#ff7a3d');
        } else f.tauntPulseT = 1;
      }
    }
    if (f.mods.healAura) {
      f.auraT -= dt;
      if (f.auraT <= 0) {
        f.auraT = 0.5;
        for (const a of this.alliesOf(f, true)) {
          if (a.hp < a.maxHp && dist2(a.x, a.y, f.x, f.y) < 80 * 80) this.heal(f, a, a.pctHp * f.mods.healAura * 0.5, { silent: true, ability: true });
        }
      }
    }
  }

  // Efeitos ao longo do tempo (queimadura, sangramento, veneno, regeneração):
  // aplicados a cada 0,5s e, ao expirar, o restante — o total é sempre exato.
  dotRate(f, s) {
    const m = (s.src && s.src.mods && s.src.mods.dotMult) || 1;   // Presença Funesta: dano ao longo do tempo maior
    if (s.id === 'burning') return s.dps * m;
    if (s.id === 'bleeding') return f.pctHp * 0.015 * m;
    // Veneno (v0.18): % da vida ATUAL por dose, até o teto (5%/s; em chefe, 2,5%/s)
    if (s.id === 'poisoned') { const T = STATUS_TUNING.poisoned; return f.hp * Math.min(T.pct * (s.stacks || 1), f.boss ? T.bossCap : T.cap) * m; }
    // Toxina (v0.18): dano FIXO por dose (o valor vem de quem aplicou: não depende da vida do alvo)
    if (s.id === 'toxin') return (s.dps || 0) * (s.stacks || 1) * m;
    // Definhando (v0.18): % da vida que sobe do começo ao fim do efeito
    if (s.id === 'withering') { const T = STATUS_TUNING.withering, k = clamp(s.t / s.dur, 0, 1); return f.pctHp * (T.start + (T.end - T.start) * k) * m; }
    if (s.id === 'plague') return f.pctHp * (s.pct || 0.012) * m;
    // Intoxicado (v0.32, o ar da arena de um chefe): % da vida por dose por segundo; as doses só acabam purificando
    if (s.id === 'toxic') return f.pctHp * (s.pct || 0.0025) * (s.stacks || 1);
    return s.hps != null ? s.hps : f.pctHp * 0.02;
  }

  updateStatuses(f, dt) {
    for (const s of f.statuses) {
      s.t += dt;
      if (s.id === 'burning' || s.id === 'bleeding' || s.id === 'regen' || s.id === 'poisoned' || s.id === 'plague' || s.id === 'toxin' || s.id === 'withering' || s.id === 'toxic') {
        s.tick += dt;
        const finished = s.t >= s.dur;
        if (s.tick >= 0.5 || finished) {
          s.tick = 0;
          // taxa que muda com o tempo (vida atual, rampa, doses do ar tóxico): paga o trecho desde o último pulso
          const upto = Math.min(s.t, s.dur), variable = s.id === 'poisoned' || s.id === 'withering' || s.id === 'toxic';
          const due = variable ? this.dotRate(f, s) * (upto - (s.paidT || 0)) : this.dotRate(f, s) * upto - (s.done || 0);
          if (variable) s.paidT = upto;
          if (due > 1e-6) {
            s.done = (s.done || 0) + due;
            if (s.id === 'burning') this.dealDamage(s.src || null, f, due, { type: 'true', dot: true, color: ELEMENTS.fire.color });
            else if (s.id === 'bleeding') this.dealDamage(s.src || null, f, due, { type: 'true', dot: true, color: '#e0445a' });
            else if (s.id === 'poisoned') this.dealDamage(s.src || null, f, due, { type: 'true', dot: true, color: '#8fd14f' });
            else if (s.id === 'plague') this.dealDamage(s.src || null, f, due, { type: 'true', dot: true, color: '#9bd14f' });
            else if (s.id === 'toxin') this.dealDamage(s.src || null, f, due, { type: 'true', dot: true, color: '#3fd6c0' });
            else if (s.id === 'withering') this.dealDamage(s.src || null, f, due, { type: 'true', dot: true, color: '#a98ae0' });
            else if (s.id === 'toxic') this.dealDamage(s.src || null, f, due, { type: 'true', dot: true, color: '#9cf06a' });
            else this.heal(s.src || f, f, due, { silent: true });
          }
          if (!this.alive(f)) return;
        }
      }
    }
    // fim da praga: pula para o aliado mais perto; fim do casulo: recupera vida
    let over = null;
    for (const s of f.statuses) if (s.t >= s.dur && (s.id === 'plague' || s.id === 'cocooned')) (over || (over = [])).push(s);
    f.statuses = f.statuses.filter((s) => s.t < s.dur);
    if (over) {
      for (const s of over) {
        if (s.id === 'plague') this.spreadPlague(f, s);
        else if (s.healAmt) this.heal(this.alive(s.src) ? s.src : f, f, s.healAmt, { ability: true });
        else if (s.healPct) this.heal(this.alive(s.src) ? s.src : f, f, f.pctHp * s.healPct, { ability: true });
      }
    }
  }

  // ----------------- atributos efetivos -----------------
  moveSpeed(f) {
    let v = f.base.move * (f.boss ? Math.max(0.72, sizeSpeed(f.size)) : sizeSpeed(f.size)) * (f.mods.moveMult || 1) * (1 + (f.tfx.move || 0));
    if (f.tfx.lowHpMove && f.hp < f.maxHp * 0.5) v *= 1 + f.tfx.lowHpMove;
    if (f.mods.chaseMove && f.target && !f.target.isClone && f.target.hp < f.target.maxHp * 0.5) v *= 1 + f.mods.chaseMove;
    if (this.hasStatus(f, 'tired')) v *= ELEMENT_TUNING.tiredMult;
    if (this.hasStatus(f, 'slowed')) v *= STATUS_TUNING.slowed.move;
    if (this.hasStatus(f, 'hasted')) v *= STATUS_TUNING.hasted.move;
    if (this.hasStatus(f, 'enraged')) v *= STATUS_TUNING.enraged.move;
    v *= 1 + this.speedAura(f);
    if (this.hasStatus(f, 'avenging')) v *= 1.2;
    if (this.hasStatus(f, 'trailing')) v *= 1.3;
    if (f.boss && f.boss.flee) v *= f.boss.flee.speed;   // (v0.32) Fuga
    if (this.hasStatus(f, 'stealth')) v *= 1.3;
    if (f.prop.carrying) v *= 0.85;
    // (Afinidade com o Terreno: a água e a lama do próprio elemento não atrasam)
    const home = f.mods.terrain && f.homeGround;
    if (f.zone === 'water' || f.zone === 'puddle') v *= f.family === 'fish' ? 1.25 : home ? 1 : 0.75;
    else if (f.zone === 'mud' && !home) v *= 0.65;
    else if (f.zone === 'pit') v *= 0.5;
    return v;
  }
  atkSpeed(f) {
    let v = f.base.atkSpd * (f.mods.atkSpdMult || 1) * ((f.basic && f.basic.atkSpdMult) || 1) * (1 + (f.tfx.atkSpd || 0) + (f.team ? f.team.atkSpd : 0));
    if (this.hasStatus(f, 'tired')) v *= ELEMENT_TUNING.tiredMult;
    if (this.hasStatus(f, 'hasted')) v *= STATUS_TUNING.hasted.atk;
    if (this.hasStatus(f, 'enraged')) v *= STATUS_TUNING.enraged.atk;
    v *= 1 + this.speedAura(f);
    if (f.mods.lowHpAtkSpd && f.hp < f.maxHp * 0.5) v *= 1 + f.mods.lowHpAtkSpd;
    if (f.alpha) v *= ALPHA.atkSpd;
    return Math.max(0.2, v);
  }
  // Correntes de Ar (v0.18): o monstro e os aliados perto dele atacam e andam mais rápido (vale a maior aura)
  speedAura(f) {
    let best = 0;
    for (const o of this.fighters) {
      if (!o.mods.auraSpeed || o.side !== f.side || o.isClone || !this.alive(o)) continue;
      if (o === f || dist2(o.x, o.y, f.x, f.y) < SPEED_AURA_R * SPEED_AURA_R) best = Math.max(best, o.mods.auraSpeed);
    }
    return best;
  }
  energyRegen(f) {
    let v = f.base.regen * (f.mods.regenMult || 1) * (1 + (f.tfx.regen || 0) + (f.team ? f.team.regen : 0) + this.leaderBonus(f, 'leaderRegen'));
    if (this.hasStatus(f, 'tired')) v *= ELEMENT_TUNING.tiredMult;
    if (this.hasStatus(f, 'energized')) v *= STATUS_TUNING.energized.regen;
    if (f.alpha) v *= ALPHA.regen;
    for (const o of this.fighters) {
      if (o === f || o.side !== f.side || o.isClone || !this.alive(o)) continue;
      if (o.mods.auraEnergy && dist2(o.x, o.y, f.x, f.y) < 95 * 95) v += o.mods.auraEnergy;
    }
    return v;
  }
  castTime(f, ab) { return ab.fixedCast ? ab.cast : (ab.cast || 0) * (1 - clamp(f.base.castSpd, 0, 0.6)); }
  strPower(f) { return f.base.str; }
  elemPower(f) { return f.base.elem * (f.mods.elemMult || 1); }
  defense(f) {
    let d = f.base.def + (f.mods.defAdd || 0) + (f.tfx.def || 0);
    if (f.mods.guardDef && !this.isAlone(f)) d += f.mods.guardDef;
    if (this.hasStatus(f, 'armorBreak')) d *= STATUS_TUNING.armorBreak.def;
    return clamp(d, 0, 0.8);
  }
  edefense(f) {
    let d = f.base.edef + (f.mods.edefAdd || 0) + (f.tfx.def || 0);
    if (this.hasStatus(f, 'armorBreak')) d *= STATUS_TUNING.armorBreak.def;
    return clamp(d, 0, 0.8);
  }
  dmgDealtMult(src, tgt) {
    if (!src || src.isClone) return 1;
    let m = 1;
    if (this.hasStatus(src, 'weakened')) m *= STATUS_TUNING.weakened.dmg;
    if (this.hasStatus(src, 'enraged')) m *= STATUS_TUNING.enraged.dmg;
    if (this.hasStatus(src, 'avenging')) m *= 1 + Math.max(0.2, src.tfx.avenge || 0);
    if (src.mods.allyKoDmg) m *= 1 + src.mods.allyKoDmg * this.koAllies(src);
    if (src.mods.lowHpDmg && src.hp < src.maxHp * 0.5) m *= 1 + src.mods.lowHpDmg;
    if (src.boss) m *= src.boss.dmg;
    if (src.alpha) m *= ALPHA.dmg;
    if (src.pack) m *= this.packDmg(src, tgt);
    const tf = src.tfx;
    m *= Math.max(0.3, 1 + (tf.dmg || 0) + (src.team ? src.team.dmg : 0) + this.leaderBonus(src, 'leaderDmg'));
    if (tgt && !tgt.isClone) {
      m *= this.levelGap(src, tgt);
      const hpf = tgt.hp / tgt.maxHp;
      if (tf.execute && hpf < 0.4) m *= 1 + tf.execute;
      // traços de batalha (v0.43): Matador de Gigantes e Caçador de Bandos
      if (tf.vsBoss && tgt.boss) m *= 1 + tf.vsBoss;
      if (tf.vsPack && tgt.pack) m *= 1 + tf.vsPack;
      if (src.mods.execute && hpf < 0.35) m *= 1 + src.mods.execute;
      if (src.mods.farDmg && dist2(src.x, src.y, tgt.x, tgt.y) > 90 * 90) m *= 1 + src.mods.farDmg;
    }
    if (tf.loner && this.isAlone(src)) m *= 1 + tf.loner;
    // Instinto de Bando: +dano por aliado por perto; Afinidade com o Terreno: no chão do próprio elemento
    if (src.mods.packDmg) {
      let n = 0;
      for (const a of this.fighters) if (a !== src && a.side === src.side && !a.isClone && this.alive(a) && dist2(a.x, a.y, src.x, src.y) < 80 * 80) n++;
      m *= 1 + src.mods.packDmg * Math.min(3, n);
    }
    if (src.mods.terrain && src.homeGround) m *= 1 + src.mods.terrain;
    return m;
  }
  // Bando: dano por tamanho, Liderança (líder de pé) e Cerco (nível 2+: outros membros no mesmo alvo)
  packDmg(src, tgt) {
    const P = src.pack;
    let m = PACK.dmg[P.n] * (this.challenge ? CHALLENGE.dmg : 1);
    if (!P.lead && this.packLeader && this.alive(this.packLeader)) m *= 1 + PACK.lead;
    if (P.tier >= 2 && tgt && !tgt.isClone) {
      let n = 0;
      for (const o of this.fighters) if (o !== src && o.pack && o.target === tgt && this.alive(o)) n++;
      m *= 1 + PACK.gang * Math.min(PACK.gangMax, n);
    }
    return m;
  }
  initPack() {
    this.packLeader = this.realFighters(1).find((f) => f.pack && f.pack.lead) || null;
    const members = this.realFighters(1).filter((f) => f.pack);
    if (!members.length) return;
    const fam = members[0].family;
    this.addLog('Um bando de ' + members.length + ' ' + (FAMILIES[fam] ? FAMILIES[fam].plural.toLowerCase() : 'monstros') + '! O líder é ' + (this.packLeader ? this.packLeader.name : '?') + '.', 'sys', 1);
    // nível 3: emboscada — os últimos começam escondidos nos flancos, perto da retaguarda (desde a v0.42 o bando caça
    // uma região acima: a emboscada vem a partir das regiões de nível 2)
    if (this.packTier >= 3 && members.length >= 3) {
      const B = ARENA, flank = members.slice(members.length >= 5 ? -2 : -1);
      flank.forEach((f, i) => {
        f.x = i % 2 ? B.x1 - 40 : B.x0 + 40;
        f.y = B.y1 - 70;
        this.addStatus(f, 'stealth', PACK.ambushDur);
      });
      this.addLog('Parte do bando está escondida nos flancos!', 'sys', 1);
    }
  }
  // Líder do bando (nível 1+): uivo que cura e acelera o bando
  stepPack(f, dt) {
    const P = f.pack;
    if (!P.lead || P.tier < 1) return;
    P.howlT -= dt;
    if (P.howlT > 0 || f.cast || this.isCC(f)) return;
    P.howlT = PACK.howlEvery;
    this.addFx({ type: 'ring', x: f.x, y: f.y, r: 90, color: '#ffcc4d', dur: 0.5, vfx: 'roar' });
    this.addText(f.x, f.y - 40, 'UIVO DO BANDO!', '#ffcc4d', true);
    this.addLog(f.name + ' uivou: o bando se recupera!', 'rage', f.side);
    for (const a of this.alliesOf(f, true)) {
      if (!a.pack) continue;
      this.heal(f, a, a.maxHp * PACK.howlHeal, { silent: true });
      this.addStatus(a, 'hasted', PACK.howlHaste);
    }
  }

  // diferença de nível entre quem ataca e o alvo (LEVEL_GAP: +10% por nível acima, -5% por nível abaixo, até 10)
  levelGap(src, tgt) { return levelGapMult(src.level, tgt.level); }
  dmgTakenMult(tgt) {
    let m = 1;
    if (this.hasStatus(tgt, 'fortified')) m *= STATUS_TUNING.fortified.taken;
    if (this.hasStatus(tgt, 'taunting')) m *= STATUS_TUNING.taunting.taken;
    if (this.hasStatus(tgt, 'marked')) m *= STATUS_TUNING.marked.taken;
    if (this.hasStatus(tgt, 'exposed')) m *= STATUS_TUNING.exposed.taken;
    if (this.hasStatus(tgt, 'armorBreak')) m *= STATUS_TUNING.armorBreak.taken;
    const tf = tgt.tfx || {};
    m *= Math.max(0.3, 1 + (tf.dmgTaken || 0) + (tgt.team ? tgt.team.dmgTaken : 0));
    if (tf.loner && this.isAlone(tgt)) m *= 1 - tf.loner * 0.67;
    if (tf.lastStand && tgt.hp < tgt.maxHp * 0.3) m *= 1 - Math.min(0.6, tf.lastStand);
    if (tgt.mods.allyKoDef) m *= Math.max(0.5, 1 - tgt.mods.allyKoDef * this.koAllies(tgt));
    if (this.inSanctuary(tgt)) m *= 0.85;
    return m;
  }
  healPower(src) { return src && !src.isClone && src.tfx ? 1 + (src.mods.healPower || 0) + (src.tfx.heal || 0) : 1; }
  // cura e escudo na escala do dano (Poder x (0,5 + Elemento / 30)); o escudo já sai com o poder de cura de quem dá
  // (as habilidades antigas de chefe ainda usam % da vida: shieldPct)
  healBase(src, power) { return power * dmgMult(this.elemPower(src)); }
  shieldOf(src, tgt, ab, fallbackPct) {
    if (ab.shield) return this.healBase(src, ab.shield) * this.healPower(src);
    return tgt.pctHp * (ab.shieldPct || fallbackPct || 0) * this.healPower(src);
  }
  critShield(src, a, c) { if (c && (c.shield || c.shieldPct)) this.addShield(a, c.shield ? this.healBase(src, c.shield) * this.healPower(src) : a.pctHp * c.shieldPct * this.healPower(src), 4, src); }
  healTakenMult(tgt) {
    let m = 1 + (tgt.team ? tgt.team.heal : 0);
    for (const o of this.fighters) {
      if (o.side === tgt.side && !o.isClone && this.alive(o) && o.mods.auraHeal && dist2(o.x, o.y, tgt.x, tgt.y) < 95 * 95) { m += o.mods.auraHeal; break; }
    }
    const gv = this.hasStatus(tgt, 'grievous');
    if (gv) m *= gv.healMult != null ? gv.healMult : STATUS_TUNING.grievous.heal;   // (o Miasma de chefe corta mais: healMult)
    return m;
  }
  // (luta de chefe não tem Fúria da Arena: quem pressiona é o próprio chefe, e o tempo acaba em MAX_FIGHT_TIME)
  overtimeMult() {
    if (this.mode === 'boss') return 1;
    return this.fightTime > OVERTIME_START ? 1 + OVERTIME_RATE * (this.fightTime - OVERTIME_START) : 1;
  }
  // Tamanho: maior -> causa e recebe críticos mais facilmente
  critChance(src, tgt) {
    if (!src || src.isClone) return 0;
    let c = src.base.crit + (src.mods.critAdd || 0) + (src.size - 1) * 0.1;
    if (tgt) {
      c += (tgt.size - 1) * 0.1;
      if (src.mods.lowHpCrit && tgt.hp < tgt.maxHp * 0.5) c += src.mods.lowHpCrit;
    }
    return clamp(c, 0, 0.9);
  }

  // -----------------------------------------------------------
  // Loop principal
  // -----------------------------------------------------------
  update(dt) {
    this.time += dt;
    this.updateVisuals(dt);
    if (this.state === 'intro') {
      this.introT -= dt;
      if (this.introT <= 0) {
        this.state = 'running';
        if (this.fightTime === 0) this.addLog('A batalha começou!', 'sys');
      }
      return;
    }
    if (this.state === 'ended') { this.endT += dt; return; }

    this.fightTime += dt;
    this.updateZones(dt);
    this.updateProps(dt);
    for (const f of this.fighters) {
      if (f.dead) continue;
      if (f.isClone) this.stepClone(f, dt);
      else this.stepFighter(f, dt);
    }
    this.updateProjectiles(dt);
    this.updateAoes(dt);
    if (this.fighters.some((f) => f.dead)) this.fighters = this.fighters.filter((f) => !f.dead);
    this.checkVictory();
    if (this.state === 'running' && this.fightTime >= MAX_FIGHT_TIME) this.timeoutEnd();
  }

  stepFighter(f, dt) {
    if (f.ko) return;
    this.updateStatuses(f, dt);
    if (f.ko) return;
    if (f.boss && (f.boss.mechs.length || f.boss.phases.length)) this.stepBoss(f, dt);
    if (f.alpha) this.stepAlpha(f, dt);
    if (f.pack) this.stepPack(f, dt);
    if (!f.ko) this.stepRole(f, dt);
    if (f.ko) return;
    if (f.mods.regenPct) {
      const wounded = this.hasStatus(f, 'bleeding') || this.hasStatus(f, 'burning') || this.hasStatus(f, 'poisoned') || this.hasStatus(f, 'toxin') || this.hasStatus(f, 'withering');
      this.heal(f, f, f.pctHp * f.mods.regenPct * (wounded ? 0.25 : 1) * dt, { silent: true });
    }
    f.energy = Math.min(f.energyMax, f.energy + this.energyRegen(f) * dt);
    f.basicCd -= dt; f.prop.cd -= dt; f.slamCd -= dt; f.dodgeCd -= dt; f.careCd -= dt;
    if (f.shield > 0) { f.shieldT -= dt; if (f.shieldT <= 0) f.shield = 0; }
    if (this.hasStatus(f, 'trailing')) this.dropTrail(f, dt);
    f.strafeT -= dt;
    if (f.strafeT <= 0) { f.strafe = -f.strafe; f.strafeT = (1.5 + this.rng() * 3) * (1 - 0.6 * (f.brain.agitated || 0)); }
    if (f.rescueCd > 0) f.rescueCd -= dt;

    // zona fixa do mapa em que está
    f.zone = null;
    if (!f.action || f.action.type === 'spin' || f.action.type === 'dash' || f.action.type === 'flurry' || f.action.type === 'channel') {
      for (const z of this.zones) if (!z.owner && this.zoneContains(z, f.x, f.y)) { f.zone = z.type; break; }
    }
    // Afinidade com o Terreno: no chão do próprio elemento, mais dano e um pouco de vida
    if (f.mods.terrain) {
      f.homeGround = this.onOwnGround(f);
      if (f.homeGround && f.hp < f.maxHp) this.heal(f, f, f.pctHp * 0.01 * dt, { silent: true });
    }
    // Pegadas Elementais: deixa o chão com o efeito do elemento por onde anda
    if (f.mods.steps && !f.action && Math.abs(f.vx) + Math.abs(f.vy) > 15) {
      f.stepT = (f.stepT || 0) - dt;
      if (f.stepT <= 0) { f.stepT = 0.9; this.leaveGround(f, f.x, f.y + 2, 13, 3, f.mods.steps); }
    }
    // casulo: não age nem se move (e não pode ser alvo)
    if (this.hasStatus(f, 'cocooned')) { f.cast = null; f.dodge = null; this.physics(f, dt, false); return; }

    if (f.action) { this.updateAction(f, dt); return; }
    if (this.isCC(f)) {
      if (f.cast) this.interruptCast(f);
      if (this.hasStatus(f, 'feared')) this.fearMove(f, dt);
      else if (this.hasStatus(f, 'confused')) this.confusedMove(f, dt);
      else this.physics(f, dt, false);
      return;
    }
    if (f.cast) {
      f.cast.t += dt;
      if (f.cast.kind === 'special' && this.hasStatus(f, 'silenced')) this.interruptCast(f);
      else if (f.cast.t >= f.cast.total) this.finishCast(f);
      this.physics(f, dt, false);
      return;
    }
    if (f.prop.interacting) {
      const it = f.prop.interacting;
      it.t += dt;
      if (it.prop.gone || it.prop.carriedBy) f.prop.interacting = null;
      else if (it.t >= it.dur) this.finishInteract(f, it.prop);
      this.physics(f, dt, false);
      return;
    }

    f.aiT -= dt;
    if (f.aiT <= 0) {
      this.think(f);
      f.aiT = 0.18 + this.rng() * 0.08;
    }
    this.checkThreats(f);
    if (f.action || f.cast) { this.physics(f, dt, false); return; }
    this.tryAct(f);
    if (!f.cast && !f.action) this.moveFighter(f, dt);
    this.physics(f, dt, !f.cast && !f.action);
  }

  // Confuso: anda sem rumo e golpeia quem estiver mais perto (aliado ou inimigo), só com o ataque básico
  confusedMove(f, dt) {
    const s = this.hasStatus(f, 'confused');
    s.pickT = (s.pickT || 0) - dt;
    if (!s.victim || !this.targetable(s.victim) || s.pickT <= 0) {
      s.pickT = 0.7;
      const near = this.fighters.filter((o) => o !== f && !o.isClone && this.targetable(o) && dist2(o.x, o.y, f.x, f.y) < 130 * 130);
      s.victim = near.length ? near[Math.floor(this.rng() * near.length)] : null;
    }
    const v = s.victim;
    let mvx = 0, mvy = 0;
    if (v) {
      const dx = v.x - f.x, dy = v.y - f.y, l = dhypot(dx, dy) || 1;
      if (this.edgeDist(f, v) > 8) { const sp = this.moveSpeed(f) * 0.7; mvx = dx / l * sp; mvy = dy / l * sp; }
      else if (f.basicCd <= 0) {
        f.basicCd = 1 / this.atkSpeed(f);
        this.faceTo(f, v.x);
        f.anim.attack = 0.2; f.anim.attackDx = dx / l; f.anim.attackDy = dy / l;
        this.fxMelee(f, v, f.basic);
        this.applyAbilityHit(f, v, f.basic, { melee: true, isBasic: true, confused: true, fromX: f.x, fromY: f.y });
      }
    }
    const k = 1 - dexp(-8 * dt);
    f.vx += (mvx - f.vx) * k; f.vy += (mvy - f.vy) * k;
    if (Math.abs(f.vx) > 4) f.facing = f.vx > 0 ? 1 : -1;
    this.physics(f, dt, true);
  }

  // Apavorado: foge de quem o assustou
  fearMove(f, dt) {
    const s = this.hasStatus(f, 'feared');
    const src = s && s.src && this.alive(s.src) ? s.src : this.nearestEnemyTo(f, f);
    if (src) {
      let dx = f.x - src.x, dy = f.y - src.y;
      const l = dhypot(dx, dy) || 1;
      const sp = this.moveSpeed(f) * 0.9;
      const k = 1 - dexp(-10 * dt);
      f.vx += (dx / l * sp - f.vx) * k; f.vy += (dy / l * sp - f.vy) * k;
      if (Math.abs(f.vx) > 4) f.facing = f.vx > 0 ? 1 : -1;
    }
    this.physics(f, dt, true);
  }

  // -----------------------------------------------------------
  // IA
  // -----------------------------------------------------------
  think(f) {
    const enemies = this.enemiesOf(f, true);
    if (!enemies.length) { f.target = null; return; }
    f.target = this.chooseTarget(f, enemies);
    // Líder: o alvo dele vira o alvo da equipe
    if (f.brain.leader && f.target) this.calls[f.side] = { by: f, t: f.target };
    f.intentT -= 0.2;
    if (f.intent && f.energy >= f.intent.cost && this.abilityTarget(f, f.intent) === null) f.intentStale += 0.2;
    else f.intentStale = 0;
    if (!f.intent || f.intentT <= 0 || f.intentStale > 1.5 || !this.intentStillValid(f)) {
      f.intent = this.chooseIntent(f);
      f.intentT = 3 + this.rng() * 1.5;
      f.intentStale = 0;
    }
    // alguém conjurando: quem consegue interromper (atordoar, apavorar, silenciar, reação) decide uma vez por
    // conjuração se larga o resto e tenta. O Estrategista sempre tenta (a tática é a qualidade da execução) e vê até
    // as conjurações curtas; os outros, às vezes, só nas demoradas; contra o golpe carregado do chefe, todos.
    const T = TACTICS[f.tactics], ws = this.tw(f, 'strategist');
    let c = null;
    for (const e of enemies) {
      if (!e.cast || e.cast.kind !== 'special' || !(e.cast.ab.bossMove || e.cast.total >= 0.6 || (ws && e.cast.total >= 0.25))) continue;
      if (!c || e === f.target) c = e;
    }
    if (c) {
      const seen = c.cast.seen || (c.cast.seen = {});
      if (seen[f.id] == null) seen[f.id] = !!c.cast.ab.bossMove || this.rng() < Math.max(ws * T.exec, T.interrupt);
      const ab = seen[f.id] ? this.interruptAbility(f, c) : null;
      if (ab && (c.cast.ab.bossMove || !this.ccImmune(c))) {
        f.target = c;
        if (f.intent !== ab) { f.intent = ab; f.intentT = 2; f.intentStale = 0; }
        this.thinkProps(f);
        return;
      }
    }
    // Cuidador: aliado quase caindo -> larga o resto e vai salvá-lo (a melhor cura, escudo ou proteção que tiver)
    const wc = this.tw(f, 'caretaker');
    if (wc && !this.hasStatus(f, 'silenced')) {
      const low = this.weakestAlly(f, true);
      if (low && low.hp / low.maxHp < (0.15 + 0.2 * wc) * (0.6 + 0.4 * T.exec)) {
        const h = this.rescueAbility(f);
        if (h && f.intent !== h) { f.intent = h; f.intentT = 2; f.intentStale = 0; }
      }
    }
    this.thinkProps(f);
  }

  // peso de um traço no cérebro do monstro (1 se é o principal, 0,5 se é o segundo, 0 se não tem)
  tw(f, id) { return f.brain[id] || 0; }
  // habilidade de controle de verdade (interrompe: atordoar, silenciar, apavorar, confundir)
  ctlAbility(ab) {
    const ap = ab.apply;
    return !!(ab.interrupt || (ap && (ap.stun || ap.status === 'silenced' || ap.status === 'feared' || ap.status === 'confused')));
  }
  rescueTag(ab) { const t = ab.tags || []; return t.includes('heal') || t.includes('shield') || t.includes('guard'); }
  // a especial que mais salva um aliado agora (cura, escudo ou proteção), se houver alvo para ela
  rescueAbility(f) {
    let best = null, bv = 0;
    for (const ab of f.specials) {
      if (!this.rescueTag(ab) || this.abilityTarget(f, ab) == null) continue;
      const v = 1 + (ab.power || 0) + (ab.shield || 0) * 1.2 + (ab.tickHeal || 0) * (ab.duration || 0) * 2;
      if (v > bv) { bv = v; best = ab; }
    }
    return best;
  }
  // energia que o cérebro guarda para outra coisa: o Estrategista, para o controle; o Cuidador (com aliado ferido),
  // para a cura (nada a guardar quando a própria habilidade já é essa)
  reserveFor(f, ab) {
    const W = f.brain;
    let r = 0;
    if (W.strategist && ab && !this.ctlAbility(ab)) {
      let c = Infinity;
      for (const x of f.specials) if (x !== ab && this.ctlAbility(x)) c = Math.min(c, x.cost);
      if (c < Infinity) r = c * W.strategist;
    }
    if (W.caretaker && ab && !this.rescueTag(ab) && this.alliesOf(f, true).some((a) => a.hp / a.maxHp < 0.7)) {
      let c = Infinity;
      for (const x of f.specials) if (x !== ab && this.rescueTag(x)) c = Math.min(c, x.cost);
      if (c < Infinity) r = Math.max(r, c * W.caretaker);
    }
    return r;
  }
  // o aliado mais frágil (menos vida máxima e Defesa), que o Protetor acompanha
  fragileAlly(f) {
    let best = null, bv = Infinity;
    for (const a of this.alliesOf(f, false)) {
      const v = a.maxHp * (1 + this.defense(a)) * (a.role === 'support' ? 0.8 : 1);
      if (v < bv) { bv = v; best = a; }
    }
    return best;
  }
  // inimigo longe dos aliados dele (Solitário): 0 colado, 1,5 sozinho
  isolation(e) {
    let d = Infinity;
    for (const o of this.alliesOf(e, false)) d = Math.min(d, dhypot(o.x - e.x, o.y - e.y));
    return d === Infinity ? 1.5 : Math.min(1.5, d / 100);
  }

  // habilidade especial que interrompe a conjuração de "e" com certeza (ou por reação elemental). Chefe: o
  // "interromper" do Rugido não mexe com ele (só controle de verdade quebra a carga)
  interruptAbility(f, e) {
    for (const ab of f.specials) {
      const ap = ab.apply;
      if ((ab.interrupt && !e.boss) || (ap && (ap.stun || ap.status === 'silenced' || ap.status === 'feared' || ap.status === 'confused'))) return ab;
    }
    if (reactionsFor(f.element, e.statuses).some((r) => r.id === 'petrify' || r.id === 'overload' || r.id === 'shortCircuit')) {
      for (const ab of f.specials) if (ab.dmg === 'elemental') return ab;
    }
    return null;
  }

  chooseTarget(f, enemies) {
    const W = f.brain;
    // Teimoso (traço principal): não troca de alvo até ele cair, nem com Provocação
    if (W.stubborn >= 1 && f.target && f.target.side !== f.side && enemies.includes(f.target) && this.targetable(f.target)) return f.target;
    // provocado: só quem provocou
    const tt = this.hasStatus(f, 'taunted');
    if (tt && tt.src && tt.src.side !== f.side && this.targetable(tt.src)) return tt.src;
    const ai = f.ai, T = TACTICS[f.tactics];
    const weak = ai.protect > 0.5 || W.caretaker ? this.weakestAlly(f, false) : null;
    const guardian = f.role === 'tank' || ai.protect > 0.5;
    const smart = f.tactics >= 2;
    // cérebro: alvo escolhido pelo Líder da equipe, quem derrubou um aliado (Vingativo), o aliado que o Protetor acompanha
    const call = this.calls[f.side], callT = call && call.by !== f && this.alive(call.by) ? call.t : null;
    const grudge = W.vengeful ? this.grudge[f.side] : null;
    const frag = W.protector ? this.fragileAlly(f) : null;
    let best = null, bestS = -Infinity, near = null, nd = Infinity;
    for (const e of enemies) {
      const d = dhypot(e.x - f.x, e.y - f.y);
      if (d < nd) { nd = d; near = e; }
      if (d > 90 && this.inSmoke(e)) continue;   // na fumaça: só dá para mirar de perto
      let s = -d / 90 * (0.6 + ai.approach);
      const hpf = e.isClone ? 1 : e.hp / e.maxHp;
      s += ai.focusLow * (1 - hpf) * 2 * (0.5 + T.focus * 0.5);
      if (this.hasReactableMark(e, f.element)) s += ai.strat * 1.4 * (f.tactics >= 1 ? 1 : 0.3);
      if (f.lastAttacker === e && this.time - f.lastHitT < 3) s += 0.4 + (ai.dodge > 0.6 ? 0.6 : 0) + (this.hasStatus(f, 'avenging') ? 0.6 : 0);
      if (weak && weak !== f) {
        const dw = dhypot(e.x - weak.x, e.y - weak.y);
        if (dw < 70) s += ai.protect * 1.2;
      }
      if (e === f.target) s += 0.35;
      if (!e.isClone) {
        // quem protege (guarda da build ou Presença Imponente) chama a atenção por perto
        if (this.guardOf(e) > 0 || e.mods.tauntAura) {
          const R = TAUNT_RANGE * (e.mods.tauntAura || 1);
          if (d < R + e.radius) s += (f.tactics >= 2 ? 1.1 : 1.6) * (e.mods.tauntAura || 1);
        }
        if (this.hasStatus(e, 'marked')) s += 0.6 + 0.8 * T.focus;
        // quem protege: vai em quem ameaça um aliado
        if (guardian && e.target && e.target !== f && e.target.side === f.side && dhypot(e.x - e.target.x, e.y - e.target.y) < 80) s += 0.9;
        // tática: prefere quem está mais perto de cair (vida efetiva baixa), não quem está longe
        // (simulado: correr atrás de curandeiros ou juntar todos no mesmo alvo rende menos)
        if (smart) s += T.focus * (1 - Math.min(1, e.hp * (1 - this.defense(e)) / (1.1 * f.pctHp)));
        if (f.role === 'striker' && hpf < 0.35) s += 0.5;
        // cérebro (o traço principal vale inteiro; o segundo, metade)
        if (W.aggressive) s -= d / 90 * 1.4 * W.aggressive;                                   // o mais perto
        if (W.reckless) s -= d / 90 * 0.8 * W.reckless;
        if (W.hunter) s += W.hunter * ((1 - hpf) * 3.2 + (e === f.target && hpf < 0.7 ? 1.2 : 0));   // o de menos vida, até cair
        if (W.stubborn && e === f.target) s += 2 * W.stubborn;
        if (W.agitated && e === f.target) s -= 0.9 * W.agitated;                               // troca de alvo o tempo todo
        if (W.defensive && f.lastAttacker === e && this.time - f.lastHitT < 4) s += 1.6 * W.defensive;   // revida
        if (W.resilient && e.target === f && f.hp < f.maxHp * 0.4) s += 1.2 * W.resilient;
        if (W.cowardly && e.target === f) s -= W.cowardly;                                      // quem não está olhando para ele
        // (a distância quase não pesa para o Vingativo atrás de quem derrubou um aliado, nem para o Protetor atrás de quem
        //  ameaça o aliado frágil; o Solitário roda o campo atrás de isolados que ninguém da equipe ataca)
        const far = d / 90 * (0.6 + ai.approach);
        if (W.vengeful) s += W.vengeful * (e === grudge ? 2 + far : this.alliesOf(f, false).some((a) => a.lastAttacker === e && this.time - a.lastHitT < 3) ? 1 : 0);
        if (frag && e.target === frag) s += W.protector * (2.2 + far * 0.8);
        if (W.caretaker && weak && e.target === weak) s += 0.8 * W.caretaker;
        if (W.loner) s += W.loner * (1.6 * this.isolation(e) - (this.alliesOf(f, false).some((a) => a.target === e) ? 1.4 : 0) + far * 0.5);
        if (W.strategist && e.cast && e.cast.kind === 'special') s += 1.2 * W.strategist;
        if (callT === e) s += 1.1;                                                              // o alvo do Líder
      }
      s += this.rng() * T.noise * (1 + (W.agitated || 0));
      if (s > bestS) { bestS = s; best = e; }
    }
    return best || near;
  }

  hasReactableMark(e, element) {
    if (!e || e.isClone || !element) return false;
    return REACTIONS.some((r) => r.trigger === element && this.hasStatus(e, r.on));
  }

  weakestAlly(f, includeSelf = true) {
    let best = null, bestF = 2;
    for (const a of this.alliesOf(f, includeSelf)) {
      const hf = a.hp / a.maxHp;
      if (hf < bestF) { bestF = hf; best = a; }
    }
    return best;
  }
  // aliado em mais perigo: pouca vida e inimigos em cima (para Proteger e Barreira)
  endangeredAlly(f, includeSelf) {
    let best = null, bs = -Infinity;
    for (const a of this.alliesOf(f, includeSelf)) {
      let s = 1 - a.hp / a.maxHp;
      for (const e of this.enemiesOf(f, false)) if (e.target === a) s += 0.25;
      if (a.shield > a.pctHp * 0.05) s -= 0.4;
      if (s > bs) { bs = s; best = a; }
    }
    return bs > 0.3 ? best : null;
  }

  nearestEnemyTo(f, pt) {
    let best = null, bd = Infinity;
    for (const e of this.enemiesOf(f, true)) {
      const d = dist2(e.x, e.y, pt.x, pt.y);
      if (d < bd) { bd = d; best = e; }
    }
    return best;
  }

  enemyWithin(f, r) {
    for (const e of this.enemiesOf(f, false)) if (this.edgeDist(f, e) < r) return e;
    return null;
  }

  chooseIntent(f) {
    if (!f.specials.length) return null;
    const W = f.brain;
    const allies = this.alliesOf(f, true);
    const enemies = this.enemiesOf(f, false);
    const casting = enemies.some((e) => e.cast && e.cast.kind === 'special');
    const lowAlly = allies.reduce((m, a) => Math.min(m, a.hp / a.maxHp), 1);
    const koCount = this.koAllies(f);
    const hpFrac = f.hp / f.maxHp;
    const t = f.target && !f.target.isClone ? f.target : null;
    const negStatuses = allies.reduce((n, a) => n + a.statuses.filter((s) => STATUS_DEFS[s.id].kind !== 'buff').length, 0);
    const T = f.tactics;
    let threatened = 0;
    for (const e of enemies) if (e.target === f) threatened++;
    let best = null, bestS = -Infinity;
    for (const ab of f.specials) {
      const tags = ab.tags || [];
      let s = 1;
      if (ab.reactive && !tags.includes('mobility')) s *= 0.15;   // Passo Fantasma: só como reação
      if (tags.includes('damage')) s *= 1 + 0.3 * f.ai.approach;
      if (tags.includes('aoe')) s *= 1 + 0.25 * Math.max(0, enemies.length - 1);
      if (tags.includes('heal')) {
        const need = 1 - lowAlly;
        s *= (need < 0.2 && koCount === 0 ? 0.1 : 0.5 + need * 2.5) * f.ai.heal * (f.role === 'support' ? 1.3 : 1);
      }
      if (tags.includes('revive')) s *= koCount > 0 ? 4 * f.ai.heal : 0.3 + (1 - lowAlly) * f.ai.heal;
      if (tags.includes('cleanse')) s *= 1 + 0.4 * Math.min(4, negStatuses);
      if (tags.includes('selfheal')) s *= 0.7 + (1 - hpFrac) * 1.5;
      if (tags.includes('defensive')) s *= (hpFrac < 0.6 || this.enemyWithin(f, 45) || threatened >= 2 ? 1.6 : 0.45) * f.ai.defensive;
      if (tags.includes('buff')) s *= 0.6 + 0.35 * allies.length;
      if (tags.includes('control')) s *= 1.1 + (t && t.cast ? 0.6 * (T >= 2 ? 2 : 1) : 0);
      if (tags.includes('interrupt') && T >= 2) s *= t && t.cast && t.cast.kind === 'special' ? 2 : 0.9;
      if (tags.includes('cc') && t && (this.isCC(t) || this.ccImmune(t))) s *= T >= 2 ? 0.2 : 0.7;
      if (tags.includes('zone')) s *= 1 + f.ai.prop * 0.5;
      if (tags.includes('prop')) s *= this.nearestThrowable(f, 170) ? 1.6 : 0.8;
      if (tags.includes('mobility')) s *= t && dhypot(t.x - f.x, t.y - f.y) > 70 ? 1.3 : 0.8;
      if (tags.includes('trick')) s *= 0.8 + f.ai.dodge;
      if (tags.includes('taunt')) s *= (allies.some((a) => a !== f && enemies.some((e) => e.target === a && this.edgeDist(e, a) < 60)) ? 2.2 : 0.5) * (f.role === 'tank' ? 1.4 : 1)
        * (enemies.some((e) => e.cast && e.cast.ab.crush && e.cast.tgt !== f) ? 4 : 1);   // (v0.32) o chefe mira outro com o Golpe Devastador
      if (tags.includes('guard')) s *= lowAlly < 0.65 ? 1.9 : 0.4;
      if (tags.includes('shield')) s *= this.chaosThreat(f) ? 3 : lowAlly < 0.75 ? 1 + (1 - lowAlly) * 2 : 0.3;   // (v0.32) a Verdade anunciou um golpe forte
      if (tags.includes('hot')) s *= allies.filter((a) => a.hp / a.maxHp < 0.85).length >= 2 ? 1.6 : 0.6;
      if (tags.includes('energy')) s *= allies.some((a) => a !== f && a.intent && a.intent.cost - a.energy >= 15) ? 1.4 : 0.2;
      if (tags.includes('mark')) s *= t && !this.hasStatus(t, 'marked') ? (T >= 2 ? 1.5 : 1.1) : 0.1;
      if (tags.includes('execute')) s *= t && t.hp / t.maxHp < 0.35 ? 2.5 : 0.65;
      if (tags.includes('evasive')) s *= hpFrac < 0.6 || threatened >= 1 ? 1.4 : 0.35;
      if (tags.includes('reflect')) s *= enemies.some((e) => e.target === f && e.basic.kind === 'projectile') ? 1.7 : 0.3;
      if (tags.includes('wall')) s *= enemies.some((e) => e.basic.kind === 'projectile' || e.role === 'ranged') ? 1.4 : 0.5;
      if (tags.includes('detonate')) s *= t ? 0.6 + 0.45 * this.debuffCount(t) : 0.5;
      if (tags.includes('pull')) s *= t && (t.role === 'support' || t.role === 'ranged') && dhypot(t.x - f.x, t.y - f.y) > 90 ? 1.7 : 0.8;
      if (tags.includes('selfbuff')) s *= t && this.edgeDist(f, t) < 50 ? 1.3 : 0.5;
      if (tags.includes('peel')) s *= allies.some((a) => a !== f && this.enemyWithin(a, 25)) ? 1.4 : 1;
      if (ab.dmg === 'elemental' && t && this.hasReactableMark(t, f.element)) s *= 1 + 1.2 * f.ai.strat;
      // cérebro: o traço principal decide o que vale usar (o segundo vale metade)
      const quick = (ab.cast || 0) <= 0.3, slow = (ab.cast || 0) >= 0.5;
      if (W.aggressive) s *= tags.includes('damage') ? 1 + 0.7 * W.aggressive : tags.some((x) => x === 'defensive' || x === 'heal' || x === 'shield') ? 1 - 0.5 * W.aggressive : 1;
      if (W.reckless) s *= (slow ? 1 - 0.6 * W.reckless : quick ? 1 + 0.5 * W.reckless : 1) * (tags.includes('mobility') ? 1 + 0.5 * W.reckless : 1);
      if (W.hunter && tags.some((x) => x === 'execute' || x === 'mobility' || x === 'mark')) s *= 1 + 0.9 * W.hunter;
      if (W.cowardly) s *= (tags.includes('evasive') || tags.includes('mobility') || ab.kind === 'retreat' || ab.kind === 'smoke' || ab.kind === 'stealth' ? 1 + (threatened ? 1.2 : 0.3) * W.cowardly : 1) * (tags.includes('melee') ? 1 - 0.4 * W.cowardly : 1);
      if (W.defensive && (tags.includes('defensive') || tags.includes('counter') || ab.kind === 'counter')) s *= 1 + 0.6 * W.defensive;
      if (W.protector && tags.some((x) => x === 'guard' || x === 'taunt' || x === 'shield' || x === 'peel')) s *= 1 + W.protector;
      if (W.caretaker && tags.some((x) => x === 'heal' || x === 'hot' || x === 'shield' || x === 'cleanse' || x === 'revive')) s *= 1 + W.caretaker;
      if (W.leader && (tags.includes('buff') || tags.includes('energy'))) s *= 1 + (f.buffed ? 0.4 : 1.6) * W.leader;   // buffs de equipe primeiro
      if (W.patient) s *= Math.max(0.2, 1 + 1.6 * W.patient * (Math.max(10, ab.cost) / 28 - 1));                      // a especial mais forte
      if (W.trickster && (ab.knock || ab.pull || ab.kind === 'swap' || ab.kind === 'grab' || tags.some((x) => x === 'pull' || x === 'trick' || x === 'prop' || x === 'zone'))) s *= 1 + 0.9 * W.trickster;
      if (W.agitated && tags.some((x) => x === 'mobility' || x === 'zone' || x === 'prop')) s *= 1 + 0.6 * W.agitated;
      if (W.resilient && hpFrac < 0.4 && tags.some((x) => x === 'selfheal' || x === 'defensive' || x === 'shield' || x === 'heal')) s *= 1 + 1.6 * W.resilient;
      if (W.loner && (tags.includes('buff') || tags.includes('heal'))) s *= 1 - 0.4 * W.loner;
      if (W.strategist && this.ctlAbility(ab)) s *= casting ? 1 + 2 * W.strategist : 1 - 0.7 * W.strategist;            // guarda o controle
      if (W.vengeful && tags.includes('damage') && t && t === this.grudge[f.side]) s *= 1 + 0.6 * W.vengeful;
      // variedade: evita repetir a mesma habilidade seguidas vezes
      if (f.lastSpecialId === ab.id) s *= 0.55;
      s *= 0.75 + 0.25 * (40 / Math.max(10, ab.cost));
      s *= T === 0 ? 0.5 + this.rng() : 0.85 + this.rng() * 0.3;
      if (s > bestS) { bestS = s; best = ab; }
    }
    return best;
  }

  intentStillValid(f) {
    const ab = f.intent;
    if (!ab) return false;
    if (ab.kind === 'heal' || ab.kind === 'healAoe' || ab.kind === 'hot' || ab.kind === 'healRain' || ab.kind === 'lifeGift' || ab.kind === 'garden') {
      return this.alliesOf(f, true).some((a) => a.hp / a.maxHp < 0.8);
    }
    if (ab.kind === 'revive') return this.koAllies(f) > 0 || this.alliesOf(f, true).some((a) => a.hp / a.maxHp < 0.7);
    return true;
  }

  // Alvo de uma habilidade (null = não há alvo útil agora)
  abilityTarget(f, ab) {
    const t = f.target && this.targetable(f.target) ? f.target : null;
    if (MOBILITY_KINDS.includes(ab.kind) && this.hasStatus(f, 'rooted')) return null;
    switch (ab.kind) {
      case 'heal': {
        const a = this.weakestAlly(f, true);
        return a && a.hp / a.maxHp < 0.85 ? a : null;
      }
      case 'healAoe': {
        const need = this.alliesOf(f, true).some((a) => dhypot(a.x - f.x, a.y - f.y) < ab.radius && a.hp / a.maxHp < 0.8);
        return need ? f : null;
      }
      case 'purify': {   // v0.42: a Purificar tira os efeitos negativos (cura quase nada)
        const need = this.alliesOf(f, true).some((a) => dhypot(a.x - f.x, a.y - f.y) < ab.radius && a.statuses.some((s) => STATUS_DEFS[s.id].kind !== 'buff'));
        return need ? f : null;
      }
      case 'revive': {
        const ko = this.fighters.find((o) => o.side === f.side && !o.isClone && o.ko);
        if (ko) return ko;
        const a = this.weakestAlly(f, true);
        return a && a.hp / a.maxHp < 0.7 ? a : null;
      }
      case 'hot': return this.alliesOf(f, true).some((a) => a.hp / a.maxHp < 0.85 && !this.hasStatus(a, 'regen')) ? f : null;
      case 'shieldAlly': return this.endangeredAlly(f, true);
      case 'shieldAoe': {
        // vale quando pelo menos 2 da equipe (contando este) estão perto e a luta está apertando para alguém ali
        const R = ab.radius || 100;
        const near = this.alliesOf(f, true).filter((a) => dhypot(a.x - f.x, a.y - f.y) <= R);
        if (near.length < 2) return null;
        const pressed = near.some((a) => a.hp / a.maxHp < 0.8 || this.enemiesOf(f, false).some((e) => e.target === a && this.edgeDist(e, a) < 60));
        return pressed && near.filter((a) => a.shield > a.pctHp * 0.05).length < near.length ? f : null;
      }
      case 'guard': {
        const a = this.endangeredAlly(f, false);
        return a && !this.hasStatus(a, 'guarded') ? a : null;
      }
      case 'energyGift': {
        let best = null, bn = 14;
        for (const a of this.alliesOf(f, false)) {
          const need = a.intent ? a.intent.cost - a.energy : 0;
          if (need > bn && dhypot(a.x - f.x, a.y - f.y) <= (ab.range || 160) + 60) { bn = need; best = a; }
        }
        return best;
      }
      case 'sanctuary': {
        const w = this.weakestAlly(f, true);
        if (!w || w.hp / w.maxHp > 0.75) return null;
        return this.alliesOf(f, true).filter((a) => dist2(a.x, a.y, w.x, w.y) < 60 * 60).length >= 2 || w.hp / w.maxHp < 0.45 ? w : null;
      }
      case 'taunt': return this.enemiesOf(f, false).some((e) => this.edgeDist(f, e) < (ab.radius || 90) && !this.hasStatus(e, 'taunted')) ? f : null;
      case 'counter': return !this.hasStatus(f, 'countering') && this.enemyWithin(f, 40) ? f : null;
      case 'smoke': return !this.inSmoke(f) && this.enemiesOf(f, false).some((e) => e.target && e.target.side === f.side && (e.basic.kind === 'projectile' || e.role === 'ranged')) ? f : null;
      case 'wall': return t && dhypot(t.x - f.x, t.y - f.y) > 60 ? t : null;
      case 'phase': return null;   // só como reação (checkThreats)
      case 'buffAllies': return t && this.alliesOf(f, true).some((a) => !this.hasStatus(a, ab.apply.status)) ? f : null;
      case 'selfBuff': {
        const st = ab.apply.status;
        if (this.hasStatus(f, st)) return null;
        if (st === 'fortified') return this.enemyWithin(f, 50) || f.hp / f.maxHp < 0.6 ? f : null;
        if (st === 'enraged') return t && this.edgeDist(f, t) < 60 ? f : null;
        if (st === 'reflecting') return this.projectiles.some((p) => p.side !== f.side && !p.dead && dist2(p.x, p.y, f.x, f.y) < 120 * 120) || this.enemiesOf(f, false).some((e) => e.target === f && e.basic.kind === 'projectile') ? f : null;
        return (f.hp / f.maxHp < 0.75 || this.enemiesOf(f, false).some((e) => e.target === f)) && this.enemyWithin(f, 120) ? f : null;
      }
      case 'retreat': return this.enemyWithin(f, 38) ? f : null;
      case 'clones': {
        if (this.fighters.some((c) => c.isClone && c.cloneOf === f && !c.dead)) return null;
        return t && (this.enemyWithin(f, 90) || this.enemiesOf(f, false).some((e) => e.target === f)) ? f : null;
      }
      case 'stealth': return t && !this.hasStatus(f, 'stealth') ? f : null;
      case 'trail': return t && !this.hasStatus(f, 'trailing') ? f : null;
      case 'gaze': return t && !t.isClone && !this.isCC(t) && !(ab.apply && this.hasStatus(t, ab.apply.status)) ? t : null;
      case 'aoeSelf': {
        const r = ab.radius;
        return this.enemiesOf(f, true).some((e) => this.edgeDist(f, e) < r - 4) ? f : null;
      }
      case 'spin': return this.enemiesOf(f, true).some((e) => this.edgeDist(f, e) < ab.radius + 8) ? f : null;
      case 'beam': return t && !t.isClone && ab.apply && ab.apply.status && !ab.dmg && this.hasStatus(t, ab.apply.status) ? null : t;
      case 'vortex': {
        if (!t) return null;
        if (f.tactics < 2) return t;
        const others = this.enemiesOf(f, false).filter((e) => e !== t && dist2(e.x, e.y, t.x, t.y) < 90 * 90).length;
        return others >= 1 || this.enemiesOf(f, false).length === 1 ? t : null;
      }
      // (v0.14)
      case 'channel': return t && !t.isClone ? t : null;
      case 'bomb': return t && !t.isClone && !this.aoes.some((a) => a.kind === 'bomb' && a.target === t) ? t : null;
      case 'quake': {
        const r = ab.radius;
        if (this.enemiesOf(f, true).some((e) => this.edgeDist(f, e) < r - 4)) return f;
        return t && this.edgeDist(f, t) < 190 && this.props.some((p) => !p.gone && !p.carriedBy && !p.lifted && p.def.throwable && dist2(p.x, p.y, f.x, f.y) < (ab.propRange || 110) * (ab.propRange || 110)) ? f : null;
      }
      case 'garden': {
        const mine = this.props.filter((p) => p.planted && p.side === f.side && !p.gone).length;
        return mine < 2 && this.alliesOf(f, true).some((a) => a.hp / a.maxHp < 0.75) ? f : null;
      }
      case 'totem': return t && !this.props.some((p) => p.def.totem && p.owner === f && !p.gone) ? t : null;
      case 'healRain': {
        const w = this.weakestAlly(f, true);
        const dots = this.alliesOf(f, true).some((a) => a.statuses.some((s) => DOT_STATUS.includes(s.id)));
        if (!w || (w.hp / w.maxHp > 0.75 && !dots)) return null;
        return w;
      }
      case 'lifeGift': {
        if (f.hp / f.maxHp < 0.45) return null;
        let best = null, bf = 0.6;
        for (const a of this.alliesOf(f, false)) { const hf = a.hp / a.maxHp; if (hf < bf) { bf = hf; best = a; } }
        return best;
      }
      case 'swap': {
        let best = null, bs = 0;
        for (const a of this.alliesOf(f, false)) {
          if (a.hp / a.maxHp > 0.6) continue;
          let n = 0;
          for (const e of this.enemiesOf(f, false)) if (e.target === a && this.edgeDist(e, a) < 40) n++;
          const sc = n + (1 - a.hp / a.maxHp);
          if (n && sc > bs) { bs = sc; best = a; }
        }
        return best;
      }
      case 'cocoon': {
        // chefe carregando o golpe: protege quem tem menos vida
        const charging = this.enemiesOf(f, false).some((e) => e.cast && e.cast.ab.bossMove) || this.chaosThreat(f);
        let best = null, bs = -1;
        for (const a of this.alliesOf(f, true)) {
          const hf = a.hp / a.maxHp;
          if (hf > (charging ? 0.6 : 0.35) || this.hasStatus(a, 'cocooned')) continue;
          let n = 0;
          for (const e of this.enemiesOf(f, false)) if (e.target === a) n++;
          const sc = 1 - hf + n * 0.2;
          if (sc > bs) { bs = sc; best = a; }
        }
        return best;
      }
      default: return t;
    }
  }

  inAbilityRange(f, ab, tgt) {
    if (!tgt) return false;
    if (tgt === f) return true;
    const d = dhypot(tgt.x - f.x, tgt.y - f.y);
    switch (ab.kind) {
      case 'melee': case 'grab': case 'flurry': return this.edgeDist(f, tgt) <= ab.range;
      case 'cone': case 'channel': return this.edgeDist(f, tgt) <= ab.range * 0.85;
      case 'heal': case 'revive': case 'shieldAlly': case 'guard': case 'energyGift': case 'sanctuary':
      case 'healRain': case 'lifeGift': case 'swap': case 'cocoon': return d <= ab.range;
      case 'projectile': case 'multiProjectile': case 'hook':
        return d <= ab.range * f.rangeMult;
      default: return d <= (ab.range || 60);
    }
  }

  wantsBasic(f) {
    if (!f.intent || this.hasStatus(f, 'silenced')) return true;
    const W = f.brain, need = f.intent.cost + this.reserveFor(f, f.intent);
    if (f.energy - f.basic.cost >= need) return true;
    // Agressivo e Impetuoso nunca seguram energia
    if ((W.aggressive || 0) + (W.reckless || 0) >= 1) return true;
    // falta muito para a especial: bater agora quase não a atrasa (o Paciente segura mesmo assim)
    if (!W.patient && (need - f.energy + f.basic.cost) / Math.max(1, this.energyRegen(f)) > 1.5) return true;
    // Paciente: guarda energia para a especial mais forte; Estrategista e Cuidador: guardam a do controle ou da cura
    if (W.patient && this.rng() < W.patient * TACTICS[f.tactics].exec) return false;
    if (need > f.intent.cost) return false;
    // quem luta com tática só segura energia quando a especial é urgente
    if (f.tactics >= 2 && !this.urgentIntent(f)) return true;
    // "Dependendo do traço ele pode optar por esperar a energia carregar"
    return this.rng() >= f.ai.hold;
  }
  // a especial pretendida resolve algo agora (cura, reviver, interromper, finalizar, se defender)
  urgentIntent(f) {
    const ab = f.intent, tags = ab.tags || [], t = f.target;
    if ((tags.includes('shield') || tags.includes('guard')) && this.chaosThreat(f)) return true;   // (v0.32)
    if (tags.includes('heal') || tags.includes('revive') || tags.includes('shield') || tags.includes('guard')) return this.alliesOf(f, true).some((a) => a.hp / a.maxHp < 0.5) || this.koAllies(f) > 0;
    if (t && t.cast && t.cast.kind === 'special' && (tags.includes('interrupt') || tags.includes('cc'))) return true;
    if (tags.includes('taunt') && this.enemiesOf(f, false).some((e) => e.cast && e.cast.ab.crush && e.cast.tgt !== f)) return true;   // (v0.32)
    if (tags.includes('execute')) return !!(t && t.hp / t.maxHp < 0.4);
    if (tags.includes('defensive') || tags.includes('evasive')) return f.hp / f.maxHp < 0.4;
    return false;
  }

  inBasicRange(f, t) {
    const b = f.basic;
    if (b.kind === 'projectile') return dhypot(t.x - f.x, t.y - f.y) <= b.range * f.rangeMult;
    return this.edgeDist(f, t) <= b.range;
  }

  tryAct(f) {
    const t = f.target && this.targetable(f.target) ? f.target : null;
    // 1) interação com o cenário (não gasta energia)
    if (f.prop.goal) {
      const p = f.prop.goal;
      if (p.gone || p.carriedBy) f.prop.goal = null;
      else if (dhypot(p.x - f.x, p.y - f.y) <= f.radius + p.radius + 5) {
        f.prop.goal = null;
        f.prop.interacting = { prop: p, t: 0, dur: 0.35 };
        return true;
      }
    }
    // 2) arremessar objeto carregado
    if (f.prop.carrying && t && dhypot(t.x - f.x, t.y - f.y) <= 150) {
      this.throwCarried(f, t);
      return true;
    }
    // 3) habilidade especial (quando a energia chega ao custo, mais o que o cérebro guarda para outra coisa)
    const ab = f.intent;
    if (ab && !this.hasStatus(f, 'silenced') && f.energy >= ab.cost + this.reserveFor(f, ab)) {
      const tgt = this.abilityTarget(f, ab);
      if (tgt && this.inAbilityRange(f, ab, tgt) && this.goodMoment(f, ab, tgt)) {
        f.waitT = null;
        this.startCast(f, ab, tgt, 'special');
        return true;
      }
    }
    // 3b) tática: acertar um objeto explosivo perto dos inimigos (e longe dos aliados)
    if (t && f.tactics >= 1 && f.basic.kind === 'projectile' && f.basicCd <= 0 && f.energy >= f.basic.cost && this.props.length) {
      const bomb = this.explosiveTarget(f);
      if (bomb && this.rng() < 0.6) {
        f.energy -= f.basic.cost;
        f.basicCd = 1 / this.atkSpeed(f);
        this.faceTo(f, bomb.x);
        f.anim.attack = 0.2; f.anim.attackDx = Math.sign(bomb.x - f.x); f.anim.attackDy = Math.sign(bomb.y - f.y);
        this.spawnProjectile(f, f.basic, bomb.x, bomb.y - 4, { isBasic: true });
        return true;
      }
    }
    // 4) ataque básico
    if (t && f.basicCd <= 0 && f.energy >= f.basic.cost && this.inBasicRange(f, t)) {
      if (this.wantsBasic(f)) this.doBasic(f, t);
      else f.basicCd = 1 / this.atkSpeed(f);
      return true;
    }
    return false;
  }

  // Paciente: o golpe em área espera ter vários inimigos dentro (até uns segundos; depois usa assim mesmo)
  goodMoment(f, ab, tgt) {
    const W = f.brain, tags = ab.tags || [];
    if (!W.patient || !tags.includes('aoe') || !tags.includes('damage') || !tgt || tgt.side === f.side) return true;
    const foes = this.enemiesOf(f, false);
    if (foes.length < 2) return true;
    const cx = ab.kind === 'aoeSelf' || ab.kind === 'spin' || ab.kind === 'quake' ? f.x : tgt.x, cy = ab.kind === 'aoeSelf' || ab.kind === 'spin' || ab.kind === 'quake' ? f.y : tgt.y;
    const R = (ab.radius || ab.range || 40) + 10;
    if (foes.filter((e) => dhypot(e.x - cx, e.y - cy) < R + e.radius).length >= 2) return true;
    if (f.waitT == null) f.waitT = this.time;
    return this.time - f.waitT > 2.5 * W.patient * TACTICS[f.tactics].exec;
  }

  // objeto explosivo ao alcance com inimigos em volta e nenhum aliado (o melhor: mais inimigos)
  explosiveTarget(f) {
    let best = null, bn = 0;
    const R = f.basic.range * f.rangeMult;
    for (const p of this.props) {
      const ex = p.def.explosive;
      if (!ex || p.gone || p.carriedBy || p.lifted || dist2(p.x, p.y, f.x, f.y) > R * R) continue;
      let foes = 0, mates = 0;
      for (const o of this.fighters) {
        if (o.isClone || !this.alive(o) || dist2(o.x, o.y, p.x, p.y) > (ex.radius + o.radius) * (ex.radius + o.radius)) continue;
        if (o.side === f.side) mates++; else foes++;
      }
      if (!mates && foes > bn) { bn = foes; best = p; }
    }
    return best;
  }

  // Reação a ameaças anunciadas (projéteis lentos, áreas marcadas, golpes carregados):
  // um passo rápido visível, ou uma habilidade de reação (Passo Fantasma, Recuo Ágil)
  checkThreats(f) {
    const th = f.threat;
    if (!th) return;
    if (this.time < th.at) return;
    f.threat = null;
    if (f.cast || f.action || f.dodge || this.isCC(f) || this.hasStatus(f, 'rooted')) return;
    const T = TACTICS[f.tactics];
    const evasive = !!this.hasStatus(f, 'evasive');
    if (!this.hasStatus(f, 'silenced')) {
      const re = f.specials.find((ab) => ab.reactive && f.energy >= ab.cost);
      if (re && (evasive || this.rng() < Math.max(0.6, f.ai.dodge) * T.dodge)) { this.useReactive(f, re, th); return; }
      // Defensivo: com o golpe anunciado vindo, ergue a defesa antes dele (escudo, Enraizar, contra-ataque)
      const wd = this.tw(f, 'defensive');
      const g = wd ? f.specials.find((ab) => f.energy >= ab.cost && ((ab.tags || []).some((x) => x === 'defensive' || x === 'shield') || ab.kind === 'counter')) : null;
      if (g && this.rng() < wd * T.exec) {
        const self = g.kind === 'selfBuff' || g.kind === 'counter';
        const tg = self ? (this.hasStatus(f, g.kind === 'counter' ? 'countering' : g.apply.status) ? null : f) : this.abilityTarget(f, g);
        if (tg) { this.startCast(f, g, tg, 'special'); return; }
      }
    }
    if (f.dodgeCd > 0 && !evasive) return;
    // passo de esquiva: só com fonte (traço evasivo ou passiva ágil), vezes a agilidade (lento quase não esquiva)
    const src = f.ai.dodge + (f.mods.dodgeAdd || 0);
    if (!evasive && src <= 0) return;
    const chance = evasive ? 1 : src * this.agilityOf(f) * T.dodge;
    if (this.rng() >= chance) return;
    const { dx, dy } = this.dodgeDir(f, th);
    f.dodge = { dx, dy, t: DODGE.dash, iframes: DODGE.iframes };
    f.dodgeCd = DODGE.cd * (f.mods.dodgeCd || 1);
    f.dodgeAttempt = true;
    f.ghostT = 0;
    this.addText(f.x, f.y - 24, 'ESQUIVA!', '#9fe0ff');
  }
  dodgeDir(f, th) {
    let dx, dy;
    if (th.type === 'proj') {
      // passo lateral perpendicular ao projétil
      const side = ((f.x - th.ox) * th.dy - (f.y - th.oy) * th.dx) >= 0 ? 1 : -1;
      dx = -th.dy * side; dy = th.dx * side;
    } else {
      dx = f.x - th.x; dy = f.y - th.y;
      const l = dhypot(dx, dy);
      if (l < 1) { const a = this.rng() * Math.PI * 2; dx = dcos(a); dy = dsin(a); }
      else { dx /= l; dy /= l; }
    }
    // longe das paredes
    if ((f.x < ARENA.x0 + 30 && dx < 0) || (f.x > ARENA.x1 - 30 && dx > 0)) dx = -dx;
    if ((f.y < ARENA.y0 + 24 && dy < 0) || (f.y > ARENA.y1 - 18 && dy > 0)) dy = -dy;
    return { dx, dy };
  }
  useReactive(f, ab, th, viaCast) {
    // (vindo de uma conjuração, executeAbility já mandou o visual)
    if (!this.headless && !viaCast) this.addFx({ type: 'skill', ab, f, tgt: f, x: f.x, y: f.y, tx: f.x, ty: f.y, el: f.element, dur: 0.3 });
    f.energy -= ab.cost;
    f.stats.uses[ab.id] = (f.stats.uses[ab.id] || 0) + 1;
    this.stats.abilityUses[ab.id] = (this.stats.abilityUses[ab.id] || 0) + 1;
    f.stats.dodges++; this.stats.dodges++;
    this.setLastAction(f, ab.name);
    this.addLog(`${f.name} usou ${ab.name}!`, 'ability', f.side);
    if (ab.kind === 'phase') {
      const { dx, dy } = this.dodgeDir(f, th);
      this.addFx({ type: 'smoke', ab: ab.id, x: f.x, y: f.y, dur: 0.4 });
      this.ghost(f);
      const d = ab.dashDist || 70;
      f.x = clamp(f.x + dx * d, ARENA.x0 + f.radius, ARENA.x1 - f.radius);
      f.y = clamp(f.y + dy * d * 0.8, ARENA.y0 + f.radius, ARENA.y1 - f.radius * 0.3);
      this.addStatus(f, 'phased', ab.duration || 0.45);
      this.addFx({ type: 'smoke', ab: ab.id, x: f.x, y: f.y, dur: 0.4 });
      this.addText(f.x, f.y - 26, 'PASSO FANTASMA!', '#b8b8e8');
      for (const e of this.fighters) if (e.target === f && e.side !== f.side && this.rng() < 0.5) e.target = null;
    } else this.executeAbility(f, ab, f, null);
  }

  notifyThreat(tgt, info) {
    if (!tgt || tgt.isClone || !this.alive(tgt)) return;
    tgt.threat = Object.assign({ at: this.time + 0.1 + this.rng() * 0.12 }, info);
  }
  dodging(f) { return !!(f && f.dodge && f.dodge.iframes > 0); }
  // esquivou: texto, conta e um passo lateral visível
  dodged(tgt, src, text) {
    this.addText(tgt.x, tgt.y - 20, text || 'ESQUIVA', '#9fe0ff');
    tgt.stats.dodges++; this.stats.dodges++;
    if (!tgt.dodge && !tgt.action && !this.isCC(tgt) && !this.hasStatus(tgt, 'rooted')) {
      const dx = tgt.x - (src ? src.x : tgt.x - 1), dy = tgt.y - (src ? src.y : tgt.y), l = dhypot(dx, dy) || 1;
      const side = this.rng() < 0.5 ? -1 : 1;
      tgt.kx += (-dy / l * side * 0.8 + dx / l * 0.4) * 90; tgt.ky += (dx / l * side * 0.8 + dy / l * 0.4) * 90;
    }
    this.ghost(tgt);
  }
  ghost(f) { if (!this.headless) this.addFx({ type: 'ghost', f, x: f.x, y: f.y, z: f.z || 0, dur: 0.32 }); }

  // Objetos do cenário: Agitado usa muito mais
  thinkProps(f) {
    if (f.prop.cd > 0 || f.prop.goal || f.prop.carrying || f.cast) return;
    const hpFrac = f.hp / f.maxHp;
    const chance = f.ai.prop + (f.mods.propUse || 0);
    const desperate = hpFrac < 0.35;
    const gift = hpFrac < 0.8 && this.props.some((p) => p.planted && p.side === f.side && !p.gone);
    if (!gift && this.rng() >= chance && !(desperate && this.rng() < 0.12)) return;
    let best = null, bestS = 0.5;
    for (const p of this.props) {
      if (p.gone || p.carriedBy || p.lifted || p.def.temp) continue;
      if (p.side != null && p.side !== f.side) continue;
      const d = dhypot(p.x - f.x, p.y - f.y);
      if (d > 220) continue;
      let s = 0;
      const def = p.def;
      if (def.use === 'heal') s = (1 - hpFrac) * (f.ai.prop > 0.3 ? 3.2 : 2.2) - 0.4 + (p.planted ? 0.6 : 0);
      else if (def.use === 'energy') s = f.energy < 60 ? (1 - f.energy / 100) * 1.8 : 0;
      else if (def.throwable && f.target) s = 1.1 + f.ai.prop + (this.strPower(f) / 40);
      else if (def.cover && (f.ai.dodge > 0.5) && this.enemiesOf(f, false).some((e) => e.basic.kind === 'projectile')) s = 0.7;
      s /= 1 + d / 90;
      if (s > bestS) { bestS = s; best = p; }
    }
    if (best) {
      f.prop.goal = best;
      f.prop.cd = 3 + this.rng() * 3;
    } else {
      f.prop.cd = 1 + this.rng();
    }
  }

  nearestThrowable(f, maxD) {
    let best = null, bd = maxD;
    for (const p of this.props) {
      if (p.gone || p.carriedBy || p.lifted || !p.def.throwable) continue;
      const d = dhypot(p.x - f.x, p.y - f.y);
      if (d < bd) { bd = d; best = p; }
    }
    return best;
  }

  finishInteract(f, p) {
    f.prop.interacting = null;
    const def = p.def;
    const bonus = 1 + (f.mods.propBonus || 0) + (f.tfx.propBonus || 0);
    this.stats.propUses++;
    f.stats.props = (f.stats.props || 0) + 1;
    if (def.use === 'heal') {
      const amt = f.pctHp * def.amount * bonus;
      this.heal(f, f, amt);
      this.removeProp(p);
      this.addLog(`${f.name} comeu ${def.label} e recuperou vida.`, 'prop', f.side);
      this.spawnParticles(p.x, p.y, '#ff9f43', 10);
    } else if (def.use === 'energy') {
      f.energy = Math.min(f.energyMax, f.energy + def.amount * bonus);
      this.removeProp(p);
      this.addText(f.x, f.y - 24, '+' + Math.round(def.amount * bonus) + ' EN', '#ffd43b');
      this.addLog(`${f.name} absorveu ${def.label} (+energia).`, 'prop', f.side);
      this.spawnParticles(p.x, p.y, '#7de3ff', 12);
    } else if (def.throwable) {
      p.carriedBy = f;
      f.prop.carrying = p;
      this.addLog(`${f.name} ergueu ${def.label}!`, 'prop', f.side);
    }
  }

  removeProp(p) {
    p.gone = true;
    if (p.carriedBy) { p.carriedBy.prop.carrying = null; p.carriedBy = null; }
    this.props = this.props.filter((q) => q !== p);
  }

  throwCarried(f, t) {
    const p = f.prop.carrying;
    f.prop.carrying = null;
    p.carriedBy = null;
    this.props = this.props.filter((q) => q !== p);
    const bonus = 1 + (f.tfx.propBonus || 0);
    const ab = Object.assign({}, PROP_THROW_AB, { power: p.def.power * (0.8 + 0.4 * (p.def.weight || 1)) * bonus, name: 'Arremesso de ' + p.def.name });
    this.faceTo(f, t.x);
    f.anim.attack = 0.25; f.anim.attackDx = Math.sign(t.x - f.x); f.anim.attackDy = Math.sign(t.y - f.y);
    this.spawnProjectile(f, ab, t.x, t.y, { speed: 230, range: 200, prop: p, radius: 6 });
    this.setLastAction(f, ab.name);
    this.addLog(`${f.name} arremessou ${p.def.label}!`, 'prop', f.side);
  }

  // -----------------------------------------------------------
  // Movimento
  // -----------------------------------------------------------
  movementGoal(f) {
    const enemies = this.enemiesOf(f, true);
    if (!enemies.length) return null;
    if (f.boss && f.boss.flee) return this.fleeGoal(f, enemies);   // (v0.32) chefe que foge o tempo todo
    const W = f.brain;
    const hpFrac = f.hp / f.maxHp;
    const readySoon = f.intent && f.energy >= f.intent.cost - this.energyRegen(f) * 0.6;
    // Fugir (Covarde etc.; o Resiliente e o Impetuoso nunca fogem)
    const fleeAt = W.resilient >= 1 || W.reckless >= 1 ? 0 : Math.max(f.ai.flee, 0.45 * (W.cowardly || 0));
    if (fleeAt > 0 && hpFrac < fleeAt && !readySoon) {
      let cx = 0, cy = 0;
      for (const e of enemies) { cx += e.x; cy += e.y; }
      cx /= enemies.length; cy /= enemies.length;
      let dx = f.x - cx, dy = f.y - cy;
      const l = dhypot(dx, dy) || 1;
      dx /= l; dy /= l;
      return { x: clamp(f.x + dx * 70, ARENA.x0 + 20, ARENA.x1 - 20), y: clamp(f.y + dy * 70, ARENA.y0 + 20, ARENA.y1 - 20), stop: 4 };
    }
    if (f.prop.goal && !f.prop.goal.gone) return { x: f.prop.goal.x, y: f.prop.goal.y, stop: f.radius + f.prop.goal.radius + 2 };
    const t = f.target && this.targetable(f.target) ? f.target : null;
    if (!t) return null;
    if (f.prop.carrying) return this.rangeGoal(f, t, 105);
    // Covarde: bate e recua de quem vem para cima dele
    if (W.cowardly >= 0.5 && !readySoon && f.basicCd > 0.15) {
      const ch = enemies.find((e) => e.target === f && this.edgeDist(f, e) < 40 + 40 * W.cowardly);
      if (ch) {
        let dx = f.x - ch.x, dy = f.y - ch.y;
        const l = dhypot(dx, dy) || 1;
        return { x: clamp(f.x + dx / l * 60, ARENA.x0 + 20, ARENA.x1 - 20), y: clamp(f.y + dy / l * 60, ARENA.y0 + 20, ARENA.y1 - 20), stop: 4 };
      }
    }
    // Protetor: colado no aliado mais frágil, entre ele e o perigo
    if (W.protector) {
      const w = this.fragileAlly(f);
      if (w && (W.protector >= 1 || w.hp / w.maxHp < 0.85)) {
        const threat = this.nearestEnemyTo(f, w);
        if (threat) return { x: w.x * 0.55 + threat.x * 0.45, y: w.y * 0.55 + threat.y * 0.45, stop: 6 };
      }
    }

    const ab = f.intent;
    if (ab && (ab.kind === 'heal' || ab.kind === 'revive' || ab.kind === 'shieldAlly' || ab.kind === 'guard' || ab.kind === 'energyGift' || ab.kind === 'sanctuary'
      || ab.kind === 'healRain' || ab.kind === 'lifeGift' || ab.kind === 'swap' || ab.kind === 'cocoon')) {
      const tgt = this.abilityTarget(f, ab);
      if (tgt && tgt !== f) return this.rangeGoal(f, tgt, Math.min((ab.range || 120) * 0.6, 80));
    }
    if (ab && ab.kind === 'healAoe' && this.abilityTarget(f, ab) === null) {
      const w = this.weakestAlly(f, false);
      if (w && w.hp / w.maxHp < 0.8) return this.rangeGoal(f, w, 30);
    }
    // Protetor e tanque: fica entre o aliado mais fraco e a ameaça
    if (f.ai.protect > 0.6 || (f.role === 'tank' && f.tactics >= 2)) {
      const w = this.weakestAlly(f, false);
      if (w && w.hp / w.maxHp < 0.75) {
        const threat = this.nearestEnemyTo(f, w);
        if (threat && dhypot(threat.x - w.x, threat.y - w.y) > 45) {
          return { x: (w.x * 0.6 + threat.x * 0.4), y: (w.y * 0.6 + threat.y * 0.4), stop: 6 };
        }
      }
    }
    // Suporte e Cuidador sem ninguém para curar: fica atrás dos aliados
    if ((f.ai.heal > 2 || f.role === 'support') && !readySoon) {
      const allies = this.alliesOf(f, false);
      if (allies.length) {
        let ax = 0, ay = 0;
        for (const a of allies) { ax += a.x; ay += a.y; }
        ax /= allies.length; ay /= allies.length;
        let dx = ax - t.x, dy = ay - t.y;
        const l = dhypot(dx, dy) || 1;
        return { x: clamp(ax + dx / l * 35, ARENA.x0 + 15, ARENA.x1 - 15), y: clamp(ay + dy / l * 35, ARENA.y0 + 15, ARENA.y1 - 15), stop: 8 };
      }
    }
    return this.rangeGoal(f, t, this.engageDistance(f, t, readySoon));
  }

  engageDistance(f, t, readySoon) {
    let d;
    if (readySoon && f.intent) d = this.abilityEngageDist(f, f.intent, t);
    else d = this.basicEngageDist(f, t);
    if (!readySoon) {
      if (f.basic.kind === 'projectile') d = Math.max(d, Math.min(f.basic.range * f.rangeMult * 0.9, d + f.ai.keepDist));
      else if (f.basicCd > 0.3 && f.ai.keepDist > 25) d += f.ai.keepDist * 0.7; // bate e recua
    }
    return Math.max(f.radius + t.radius, d);
  }

  basicEngageDist(f, t) {
    const b = f.basic;
    if (b.kind === 'projectile') return b.range * f.rangeMult * 0.7;
    return f.radius + t.radius + b.range * 0.55;
  }

  abilityEngageDist(f, ab, t) {
    switch (ab.kind) {
      case 'melee': case 'grab': case 'blink': case 'flurry':
        return f.radius + t.radius + Math.min(ab.range || 12, 30) * 0.55;
      case 'cone': case 'channel': return f.radius + t.radius + ab.range * 0.5;
      case 'aoeSelf': case 'spin': case 'taunt': case 'counter': case 'quake': return f.radius + t.radius + (ab.radius || 30) * 0.35;
      case 'selfBuff': case 'retreat': case 'clones': case 'stealth': case 'trail': case 'buffAllies': case 'smoke': case 'hot': case 'phase': case 'garden':
        return this.basicEngageDist(f, t);
      default: return Math.min((ab.range || 80) * 0.75, 115);
    }
  }

  // Posição a uma distância d do alvo. Aliados que miram o mesmo alvo
  // se espalham em ângulos diferentes (cercam o alvo em vez de se amontoar).
  rangeGoal(f, t, d) {
    let base = datan2(f.y - t.y, f.x - t.x);
    const lone = f.brain.loner >= 0.5 && t.side !== f.side && !f.isClone ? this.alliesOf(f, false) : null;
    if (lone && lone.length) {
      // Solitário: chega pelo outro lado do alvo, longe do grupo
      let cx = 0, cy = 0;
      for (const a of lone) { cx += a.x; cy += a.y; }
      base = datan2(t.y - cy / lone.length, t.x - cx / lone.length);
    } else if (t.side !== f.side && !f.isClone) {
      const mates = this.fighters.filter((a) => a.side === f.side && !a.isClone && this.alive(a) && a.target === t);
      if (mates.length > 1) {
        mates.sort((a, b) => a.id - b.id);
        const idx = mates.indexOf(f);
        if (idx >= 0) {
          let cx = 0, cy = 0;
          for (const a of mates) { cx += a.x; cy += a.y; }
          base = datan2(cy / mates.length - t.y, cx / mates.length - t.x) + (idx - (mates.length - 1) / 2) * 0.95;
        }
      }
    }
    const ang = base + f.strafe * (0.3 + 0.5 * (f.brain.agitated || 0));   // o Agitado não para quieto
    return {
      x: clamp(t.x + dcos(ang) * d, ARENA.x0 + f.radius, ARENA.x1 - f.radius),
      y: clamp(t.y + dsin(ang) * d, ARENA.y0 + f.radius, ARENA.y1 - f.radius),
      stop: 3,
    };
  }

  moveFighter(f, dt) {
    const sp = this.moveSpeed(f);
    let dvx = 0, dvy = 0;
    if (f.dodge) {
      dvx = f.dodge.dx * sp * DODGE.mult; dvy = f.dodge.dy * sp * DODGE.mult;
      f.dodge.t -= dt; f.dodge.iframes -= dt;
      f.ghostT -= dt;
      if (f.ghostT <= 0) { f.ghostT = 0.05; this.ghost(f); }
      if (f.dodge.t <= 0) f.dodge = null;
      // esquiva é um passo curto e rápido: a velocidade muda na hora
      f.vx = dvx; f.vy = dvy;
      return;
    }
    if (this.hasStatus(f, 'rooted')) { f.vx = 0; f.vy = 0; if (f.target) f.facing = f.target.x >= f.x ? 1 : -1; return; }
    const g = this.movementGoal(f);
    if (g) {
      const dx = g.x - f.x, dy = g.y - f.y, dd = dhypot(dx, dy);
      const stop = g.stop || 3;
      if (dd > stop) {
        const k = dd < stop + 10 ? (dd - stop) / 10 : 1;
        dvx = dx / dd * sp * k; dvy = dy / dd * sp * k;
      }
    }
    const av = this.avoidance(f, dvx, dvy);
    dvx += av.x * sp; dvy += av.y * sp;
    const l = dhypot(dvx, dvy);
    if (l > sp) { dvx = dvx / l * sp; dvy = dvy / l * sp; }
    // aceleração: monstros pesados demoram mais para ganhar e perder velocidade
    // (o fator só depende do peso e do passo: guarda no lutador em vez de refazer a série a cada passo)
    if (f.accelW !== f.base.weight || f.accelDt !== dt) {
      const accel = clamp(14 / Math.sqrt(Math.max(1, f.base.weight) / 40), 5, 18);
      f.accelW = f.base.weight; f.accelDt = dt; f.accelK = 1 - dexp(-accel * dt);
    }
    const k = f.accelK;
    f.vx += (dvx - f.vx) * k;
    f.vy += (dvy - f.vy) * k;
    if (Math.abs(f.vx) > 4) f.facing = f.vx > 0 ? 1 : -1;
    else if (f.target) f.facing = f.target.x >= f.x ? 1 : -1;
  }

  avoidance(f, dvx, dvy) {
    let ax = 0, ay = 0;
    const moving = dhypot(dvx, dvy) > 1;
    // (longe em x ou em y já é longe: pula a raiz sem mudar o resultado, pois dhypot ≥ |dx|, |dy|)
    for (const p of this.props) {
      if (!p.solid || p.carriedBy || p.gone) continue;
      const dx = f.x - p.x, dy = f.y - p.y;
      const R = f.radius + p.radius + 12;
      if (dx >= R || dx <= -R || dy >= R || dy <= -R) continue;
      const d = dhypot(dx, dy) || 0.01;
      if (d < R) {
        const w = (1 - d / R) * 1.6;
        ax += dx / d * w; ay += dy / d * w;
        if (moving) {
          // contorna: componente tangencial na direção do movimento
          let tx = -dy / d, ty = dx / d;
          if (tx * dvx + ty * dvy < 0) { tx = -tx; ty = -ty; }
          ax += tx * w * 0.9; ay += ty * w * 0.9;
        }
      }
    }
    if (f.ai.approach < 1.1) {
      for (const z of this.zones) {
        const harmful = z.owner ? z.side !== f.side && z.style !== 'trap' : (ZONE_DEFS[z.type] && ZONE_DEFS[z.type].harmful);
        if (!harmful) continue;
        const dx = f.x - z.x, dy = f.y - z.y;
        const R = z.r + f.radius + 8;
        if (dx >= R || dx <= -R || dy >= R || dy <= -R) continue;
        const d = dhypot(dx, dy) || 0.01;
        if (d < R) { const w = (1 - d / R) * 1.2; ax += dx / d * w; ay += dy / d * w; }
      }
    }
    // tática 3: aliados se espalham (menos presas fáceis para golpes em área)
    const spread = f.tactics >= 3 ? 16 : 10;
    for (const o of this.fighters) {
      if (o === f || !this.alive(o) || o.action) continue;
      const dx = f.x - o.x, dy = f.y - o.y;
      const R = f.radius + o.radius + (o.side === f.side ? spread : 10);
      if (dx >= R || dx <= -R || dy >= R || dy <= -R) continue;
      const d = dhypot(dx, dy) || 0.01;
      if (d < R) { const w = (1 - d / R) * 1.4; ax += dx / d * w; ay += dy / d * w; }
    }
    return { x: ax, y: ay };
  }

  physics(f, dt, useVel) {
    const mvx = useVel ? f.vx : 0, mvy = useVel ? f.vy : 0;
    if (!useVel) { f.vx *= 0.8; f.vy *= 0.8; }
    const immovable = this.hasStatus(f, 'fortified') || this.hasStatus(f, 'petrified');
    if (immovable) { f.kx = 0; f.ky = 0; }
    f.x += (mvx + f.kx) * dt;
    f.y += (mvy + f.ky) * dt;
    const fr = dt === SIM_DT ? KNOCK_FADE : dexp(-KNOCK.fade * dt);
    f.kx *= fr; f.ky *= fr;
    this.collide(f);
  }

  collide(f) {
    const kspeed = dhypot(f.kx, f.ky);
    for (const p of this.props) {
      if (!p.solid || p.carriedBy || p.gone) continue;
      const dx = f.x - p.x, dy = f.y - p.y;
      const minD = f.radius + p.radius;
      if (dx >= minD || dx <= -minD || dy >= minD || dy <= -minD) continue;
      const d = dhypot(dx, dy) || 0.01;
      if (d < minD) {
        f.x = p.x + dx / d * minD;
        f.y = p.y + dy / d * minD;
        if (kspeed > KNOCK.slam) this.slam(f, kspeed, p);
        // cancela a componente da velocidade de empurrão contra o objeto
        const dot = (f.kx * dx + f.ky * dy) / d;
        if (dot < 0) { f.kx -= dot * dx / d; f.ky -= dot * dy / d; }
      }
    }
    const B = ARENA;
    let hitWall = false;
    if (f.x < B.x0 + f.radius) { f.x = B.x0 + f.radius; if (f.kx < 0) { hitWall = true; } }
    if (f.x > B.x1 - f.radius) { f.x = B.x1 - f.radius; if (f.kx > 0) { hitWall = true; } }
    if (f.y < B.y0 + f.radius * 0.5) { f.y = B.y0 + f.radius * 0.5; if (f.ky < 0) { hitWall = true; } }
    if (f.y > B.y1 - f.radius * 0.3) { f.y = B.y1 - f.radius * 0.3; if (f.ky > 0) { hitWall = true; } }
    if (hitWall) {
      if (kspeed > KNOCK.slam) this.slam(f, kspeed, null);
      f.kx *= -0.2; f.ky *= -0.2;
    }
    for (const o of this.fighters) {
      if (o === f || !this.alive(o) || o.action || f.action) continue;
      const dx = f.x - o.x, dy = f.y - o.y;
      const minD = (f.radius + o.radius) * 0.95;
      if (dx >= minD || dx <= -minD || dy >= minD || dy <= -minD) continue;
      const d = dhypot(dx, dy) || 0.01;
      if (d < minD) {
        const push = (minD - d) * 0.5;
        f.x += dx / d * push; f.y += dy / d * push;
        o.x -= dx / d * push * 0.5; o.y -= dy / d * push * 0.5;
      }
    }
  }

  // Bater em obstáculo/parede com força (Investida: atordoa mais)
  slam(f, speed, prop) {
    if (f.slamCd > 0 || !this.alive(f)) return;
    f.slamCd = 0.5;
    const amt = f.pctHp * 0.04 * clamp(speed / 200, 0.5, 2);
    this.dealDamage(f.lastAttacker || null, f, amt, { type: 'true', color: '#ffffff', slam: true });
    this.addStatus(f, 'stunned', this.time < f.wallStunUntil ? f.wallStun || 1 : 0.3, { quiet: true }, f.lastAttacker || null);
    this.addText(f.x, f.y - 26, 'IMPACTO!', '#ffffff');
    this.shake = Math.max(this.shake, 3);
    this.spawnParticles(f.x, f.y, '#c9b28a', 8);
    if (prop) this.damageProp(prop, 20, f.lastAttacker || null);
  }

  faceTo(f, x) { if (Math.abs(x - f.x) > 1) f.facing = x > f.x ? 1 : -1; }

  // -----------------------------------------------------------
  // Ataques e habilidades
  // -----------------------------------------------------------
  doBasic(f, t) {
    const ab = f.basic;
    f.energy -= ab.cost;
    f.basicCd = 1 / this.atkSpeed(f);
    this.faceTo(f, t.x);
    const dx = t.x - f.x, dy = t.y - f.y, l = dhypot(dx, dy) || 1;
    f.anim.attack = 0.2; f.anim.attackDx = dx / l; f.anim.attackDy = dy / l;
    f.stats.uses[ab.id] = (f.stats.uses[ab.id] || 0) + 1;
    this.stats.abilityUses[ab.id] = (this.stats.abilityUses[ab.id] || 0) + 1;
    if (ab.kind === 'projectile') this.spawnProjectile(f, ab, t.x, t.y, { isBasic: true, homingTgt: ab.homing ? t : null });
    else this.meleeHit(f, t, ab, { isBasic: true });
    // Alfa: o golpe pega também um segundo inimigo por perto
    if (f.alpha) {
      const e2 = this.enemiesOf(f, false).find((e) => e !== t && dist2(e.x, e.y, t.x, t.y) < ALPHA.cleaveRange * ALPHA.cleaveRange * 4 && this.inBasicRange(f, e));
      if (e2) {
        if (ab.kind === 'projectile') this.spawnProjectile(f, ab, e2.x, e2.y, { isBasic: true, mult: ALPHA.cleave });
        else this.meleeHit(f, e2, ab, { isBasic: true, mult: ALPHA.cleave, noCrit: true, cleave: true });
      }
    }
  }

  meleeHit(f, t, ab, o = {}) {
    if (!this.targetable(t)) return false;
    const grace = o.isBasic ? 4 : 7;
    if (this.edgeDist(f, t) > (ab.range || 12) + grace) {
      this.addText(t.x, t.y - 20, t.dodgeAttempt ? 'ESQUIVOU' : 'ERROU', '#9aa7b8');
      if (t.dodgeAttempt) { t.stats.dodges++; this.stats.dodges++; t.dodgeAttempt = false; }
      return false;
    }
    this.fxMelee(f, t, ab);
    return this.applyAbilityHit(f, t, ab, Object.assign({ melee: true, fromX: f.x, fromY: f.y }, o));
  }

  startCast(f, ab, tgt, kind, extra = {}) {
    if (!extra.noEnergy) f.energy = Math.max(0, f.energy - ab.cost);
    if (kind === 'special' && f.boss && f.boss.chaos) this.chaosRoll(f);   // (v0.32) cada conjuração, um dano
    const total = this.castTime(f, ab);
    f.cast = { ab, tgt, t: 0, total, kind, joint: extra.joint || false, x: tgt.x, y: tgt.y };
    f.vx *= 0.3; f.vy *= 0.3;
    f.dodge = null;
    f.dodgeAttempt = false;
    if (tgt !== f) this.faceTo(f, tgt.x);
    f.anim.castGlow = total + 0.2;
    f.stats.uses[ab.id] = (f.stats.uses[ab.id] || 0) + 1;
    this.stats.abilityUses[ab.id] = (this.stats.abilityUses[ab.id] || 0) + 1;
    // Golpes carregados podem ser esquivados por quem é atento/rápido
    if (tgt && tgt.side !== f.side && !tgt.isClone && total >= 0.3) {
      if (ab.kind === 'melee' || ab.kind === 'cone' || ab.kind === 'grab' || ab.kind === 'flurry') {
        if (this.rng() < 0.6) this.notifyThreat(tgt, { type: 'area', x: f.x, y: f.y, r: 30 });
      }
    }
    if (kind === 'special' && ab.tags && ab.tags.includes('damage') && tgt && tgt.side !== f.side && !extra.joint) {
      this.maybeJoint(f, ab, tgt);
    }
    if (total <= 0.02) this.finishCast(f);
  }

  interruptCast(f, text, by) {
    if (!f.cast) return;
    if (by && !by.isClone && by.side !== f.side) by.stats.interrupts++;   // (estatística)
    if (f.cast.kind === 'special') f.energy = Math.min(f.energyMax, f.energy + f.cast.ab.cost * 0.5);
    this.addText(f.x, f.y - 26, text || 'INTERROMPIDO', text ? '#ffd27a' : '#c9c9c9', !!text);
    if (text) this.addLog(f.name + ': ' + text.toLowerCase().replace('!', '') + '!', 'sys');
    f.cast = null;
    f.anim.castGlow = 0;
  }

  // "Ataque Conjunto": aliados agem juntos (mais em momentos-chave; Companheiros 5x mais).
  // Dois elementos diferentes criam um Ataque Combinado no alvo (COMBOS em js/data/elements.js).
  maybeJoint(f, ab, T) {
    if (!T || T.isClone) return;
    const allies = this.alliesOf(f, false);
    const lowAlly = allies.concat([f]).some((a) => a.hp / a.maxHp < 0.3);
    const keyMoment = T.hp / T.maxHp < 0.5 || lowAlly || (T.cast && T.cast.kind === 'special') || this.isCC(T) || this.hasStatus(T, 'marked');
    for (const a of allies) {
      if (a.cast || a.action || a.prop.interacting || this.isCC(a) || this.hasStatus(a, 'silenced')) continue;
      const bond = this.bondOf(f, a);
      const chance = BOND_TUNING.jointBaseChance * (keyMoment ? BOND_TUNING.jointKeyMult : 1)
        * (bond === 'companions' ? BOND_TUNING.jointCompanionMult : 1) * TACTICS[f.tactics].combos;
      if (this.rng() >= chance) continue;
      const options = a.specials.filter((s) => s.tags && s.tags.includes('damage') && a.energy >= s.cost * BOND_TUNING.jointMinEnergy && this.inAbilityRange(a, s, T));
      if (!options.length) continue;
      const s = options[0];
      const same = a.element === f.element;
      const joint = same ? 'same' : 'mixed';
      a.energy = Math.max(0, a.energy - s.cost);
      a.target = T;
      this.startCast(a, s, T, 'special', { joint, noEnergy: true });
      if (f.cast) f.cast.joint = joint;
      this.stats.joint++;
      a.jointGlow = 1.2; f.jointGlow = 1.2;
      this.addFx({ type: 'link', a: f, b: a, dur: 0.9 });
      this.addText((f.x + a.x) / 2, Math.min(f.y, a.y) - 30, 'ATAQUE CONJUNTO!', '#5fd4c4', true);
      this.addLog(`Ataque Conjunto: ${f.name} + ${a.name}${bond === 'companions' ? ' (Companheiros)' : ''}!`, 'joint', f.side);
      if (!same && COMBOS[comboKey(f.element, a.element)]) {
        this.aoes.push({ id: this.nextId++, kind: 'combo', key: comboKey(f.element, a.element), x: T.x, y: T.y, r: 50, t: 0,
          delay: BOND_TUNING.comboDelay + Math.max(f.cast ? f.cast.total : 0, a.cast ? a.cast.total : 0), src: f, partner: a, side: f.side, target: T, power: (ab.power + s.power) / 2 });
      }
      break;
    }
  }

  finishCast(f) {
    const c = f.cast;
    f.cast = null;
    f.anim.castGlow = 0;
    const ab = c.ab;
    let tgt = c.tgt;
    // alvo sumiu? tenta outro no alcance
    const needsEnemy = !['heal', 'healAoe', 'purify', 'revive', 'buffAllies', 'selfBuff', 'retreat', 'clones', 'stealth', 'trail', 'aoeSelf', 'spin', 'bossCharge', 'bossHunt', 'bossCrush', 'bossChaos',
      'hot', 'shieldAlly', 'shieldAoe', 'guard', 'energyGift', 'sanctuary', 'taunt', 'counter', 'smoke', 'phase'].includes(ab.kind);
    if (needsEnemy && !this.targetable(tgt)) {
      const alt = this.enemiesOf(f, true).filter((e) => this.inAbilityRange(f, ab, e))[0];
      if (!alt) {
        f.energy = Math.min(f.energyMax, f.energy + ab.cost * 0.5);
        this.addText(f.x, f.y - 26, 'SEM ALVO', '#c9c9c9');
        return;
      }
      tgt = alt;
    }
    if (!needsEnemy && tgt !== f && !this.alive(tgt) && ab.kind !== 'revive') tgt = f;
    const nm = abilityName(ab, f.element);
    this.setLastAction(f, nm);
    if (c.kind === 'special') {
      f.lastSpecialId = ab.id;
      if ((ab.tags || []).includes('buff')) f.buffed = true;   // (o Líder usa os buffs de equipe primeiro)
      this.addLog(`${f.name} usou ${nm}!`, 'ability', f.side);
    }
    this.executeAbility(f, ab, tgt, c);
  }

  executeAbility(f, ab, tgt, c) {
    // visual da habilidade (js/skillfx.js): a tela desenha o que ela é, pela habilidade e pelo elemento
    if (!this.headless) this.addFx({ type: 'skill', ab, f, tgt, x: f.x, y: f.y, tx: tgt.x, ty: tgt.y, el: f.element, dur: 0.3 });
    const joint = c && c.joint;
    const mult = joint ? 1 + (joint === 'same' ? BOND_TUNING.jointSameElementBonus : BOND_TUNING.jointDamageBonus) : 1;
    const o = { mult, joint: !!joint };
    const dx = tgt.x - f.x, dy = tgt.y - f.y, l = dhypot(dx, dy) || 1;
    if (tgt !== f) { f.anim.attack = 0.25; f.anim.attackDx = dx / l; f.anim.attackDy = dy / l; }
    switch (ab.kind) {
      case 'melee':
        this.meleeHit(f, tgt, ab, o);
        break;
      case 'projectile':
        this.spawnProjectile(f, ab, tgt.x, tgt.y, o);
        break;
      case 'multiProjectile': {
        const base = datan2(dy, dx);
        const n = ab.count || 3;
        for (let i = 0; i < n; i++) {
          const a = base + ((i - (n - 1) / 2) * (ab.spread || 12)) * Math.PI / 180;
          this.spawnProjectile(f, ab, f.x + dcos(a) * 100, f.y + dsin(a) * 100, o);
        }
        break;
      }
      case 'cone': {
        const base = datan2(dy, dx);
        const half = (ab.angle || 50) * Math.PI / 360;
        this.addFx({ type: 'cone', ab: ab.id, x: f.x, y: f.y - 6, ang: base, half, r: ab.range + f.radius, color: this.abColor(f, ab), dur: 0.35, vfx: ab.vfx });
        for (const e of this.enemiesOf(f, true)) {
          const ex = e.x - f.x, ey = e.y - f.y;
          const d = dhypot(ex, ey) - e.radius;
          if (d > ab.range + f.radius) continue;
          const da = Math.abs(normAngle(datan2(ey, ex) - base));
          if (da <= half + datan2(e.radius, Math.max(1, d))) this.applyAbilityHit(f, e, ab, Object.assign({ fromX: f.x, fromY: f.y, area: true }, o));
        }
        if (ab.ground && this.alive(f)) {
          const g = ab.ground, dd = (ab.range + f.radius) * (g.at || 0.7);
          this.leaveGround(f, f.x + dcos(base) * dd, f.y + dsin(base) * dd, g.r, g.dur, g.power);
        }
        break;
      }
      case 'bossHunt': {
        // Caçada: cai ao lado da presa (a Provocação não segura) e golpeia forte; Proteger, Casulo e escudo salvam
        const prey = this.targetable(tgt) ? tgt : this.huntTarget(f);
        if (!prey) break;
        const ddx = f.x - prey.x, ddy = f.y - prey.y, ll = dhypot(ddx, ddy) || 1;
        this.addFx({ type: 'smoke', x: f.x, y: f.y, dur: 0.4 });
        f.x = clamp(prey.x + ddx / ll * (prey.radius + f.radius + 2), ARENA.x0 + f.radius, ARENA.x1 - f.radius);
        f.y = clamp(prey.y + ddy / ll * (prey.radius + f.radius + 2), ARENA.y0 + f.radius, ARENA.y1 - f.radius);
        this.faceTo(f, prey.x);
        this.addFx({ type: 'ring', x: prey.x, y: prey.y, r: 34, color: '#ff6a5a', dur: 0.35, vfx: 'quake' });
        this.shake = Math.max(this.shake, 4);
        this.addText(prey.x, prey.y - 40, ab.name.toUpperCase() + '!', '#ff6a5a', true);
        this.dealDamage(f, prey, f.pctHp * ab.hunt.power, { type: 'physical', color: '#ff6a5a', mech: true, melee: true });
        break;
      }
      case 'bossCrush': {
        // Golpe Devastador (v0.32): provocado na hora do golpe, vai no provocador; derrubou, golpeia o próximo na hora
        const C = ab.crush;
        const tt = this.hasStatus(f, 'taunted');
        let v = tt && tt.src && tt.src.side !== f.side && this.targetable(tt.src) ? tt.src : this.targetable(tgt) && tgt.side !== f.side ? tgt : this.crushTarget(f);
        for (let n = 0; v && n < 6; n++) {
          if (n) this.addText(f.x, f.y - 50, 'DE NOVO!', '#ff6a3d', true);
          this.addFx({ type: 'explosion', x: v.x, y: v.y, r: 34, dur: 0.45 });
          this.addFx({ type: 'ring', x: v.x, y: v.y, r: 40, color: '#ff6a3d', dur: 0.35, vfx: 'quake' });
          this.shake = Math.max(this.shake, 6);
          this.dealDamage(f, v, f.pctHp * C.power, { type: 'physical', color: '#ff6a3d', mech: true, melee: true });
          if (this.alive(v) || !this.alive(f) || this.isCC(f)) break;
          this.addLog(v.name + ' caiu e ' + f.name + ' golpeou de novo na hora!', 'sys');
          v = this.crushTarget(f);
        }
        break;
      }
      case 'bossChaos': {
        // Ruptura (v0.32): a verdade se rompe na equipe toda, com o dano sorteado na conjuração (escudos seguram)
        this.addFx({ type: 'ring', x: f.x, y: f.y, r: 470, color: '#e9d8ff', dur: 0.7, vfx: 'quake' });
        this.shake = Math.max(this.shake, ab.chaos.mult >= 3 ? 9 : 4);
        this.addText(f.x, f.y - 50, ab.name.toUpperCase() + '!', '#e9d8ff', true);
        for (const e of this.enemiesOf(f, false)) this.dealDamage(f, e, f.pctHp * ab.chaos.power, { type: 'true', color: '#e9d8ff', mech: true });
        break;
      }
      case 'bossCharge': {
        // golpe carregado do chefe que ninguém interrompeu: acerta a equipe inteira
        this.addFx({ type: 'ring', x: f.x, y: f.y, r: 460, color: '#ffb13b', dur: 0.6, vfx: 'quake' });
        this.shake = Math.max(this.shake, 6);
        this.addText(f.x, f.y - 46, ab.name.toUpperCase() + '!', '#ffb13b', true);
        for (const e of this.enemiesOf(f, true)) this.dealDamage(f, e, f.pctHp * ab.bossMove.power, { type: 'true', color: '#ffb13b', mech: true });
        break;
      }
      case 'aoeSelf': {
        this.addFx({ type: ab.vfx === 'flash' ? 'flash' : 'ring', ab: ab.id, x: f.x, y: f.y, r: ab.radius + f.radius, color: this.abColor(f, ab), dur: 0.4, vfx: ab.vfx });
        if (ab.vfx === 'quake') this.shake = Math.max(this.shake, 3);
        for (const e of this.enemiesOf(f, true)) {
          if (this.edgeDist(f, e) <= ab.radius) this.applyAbilityHit(f, e, ab, Object.assign({ fromX: f.x, fromY: f.y }, o));
        }
        if (ab.dmg && ab.power > 0) this.hitPropsInArea(f.x, f.y, ab.radius + f.radius, 15, f);
        break;
      }
      case 'aoeTarget': {
        const x = clamp(tgt.x, ARENA.x0, ARENA.x1), y = clamp(tgt.y, ARENA.y0, ARENA.y1);
        const aoe = { id: this.nextId++, x, y, r: ab.radius, t: 0, delay: ab.delay || 1, src: f, ab, side: f.side, joint, mult, element: f.element,
          kind: ab.vfx === 'roots' ? 'roots' : ab.vfx === 'rockfall' ? 'rockfall' : ab.vfx === 'web' ? 'web' : 'meteor' };
        this.aoes.push(aoe);
        for (const e of this.enemiesOf(f, false)) {
          if (dist(e.x, e.y, x, y) < ab.radius + e.radius + 12) this.notifyThreat(e, { type: 'area', x, y, r: ab.radius });
        }
        break;
      }
      case 'beam': case 'gaze': {
        this.addFx({ type: 'beam', ab: ab.id, x1: f.x, y1: f.y - 8, x2: tgt.x, y2: tgt.y - 6, color: this.abColor(f, ab), dur: 0.3, vfx: ab.vfx });
        this.applyAbilityHit(f, tgt, ab, Object.assign({ fromX: f.x, fromY: f.y }, o));
        break;
      }
      case 'chain': {
        // salta de inimigo em inimigo, cada vez mais fraco
        let cur = tgt, from = f, m = mult;
        const hit = new Set();
        for (let k = 0; k < (ab.jumps || 3) && cur; k++) {
          this.addFx({ type: 'zap', ab: ab.id, el: f.element, x1: from.x, y1: from.y - 6, x2: cur.x, y2: cur.y - 6, color: this.abColor(f, ab), dur: 0.3 });
          this.applyAbilityHit(f, cur, ab, Object.assign({}, o, { mult: m, fromX: from.x, fromY: from.y, noCrit: k > 0 }));
          hit.add(cur);
          from = cur;
          m *= ab.falloff || 0.75;
          let next = null, nd = (ab.jumpRange || 90) * (ab.jumpRange || 90);
          for (const e of this.enemiesOf(f, false)) {
            if (hit.has(e)) continue;
            const d2 = dist2(e.x, e.y, from.x, from.y);
            if (d2 < nd) { nd = d2; next = e; }
          }
          cur = next;
        }
        break;
      }
      case 'telekinesis': {
        const p = this.nearestThrowable(f, 170);
        if (p) {
          this.props = this.props.filter((q) => q !== p);
          p.lifted = true;
          const pab = Object.assign({}, ab, { power: ab.power + (p.def.power || 12) * 0.5, kind: 'projectile' });
          this.addFx({ type: 'psyLift', x: p.x, y: p.y, dur: 0.4 });
          this.spawnProjectile(f, pab, tgt.x, tgt.y, Object.assign({ fromX: p.x, fromY: p.y - 10, prop: p, radius: 7, speed: ab.speed || 230, range: 260 }, o));
          this.addLog(`${f.name} ergueu ${p.def.label} com a mente!`, 'prop', f.side);
        } else {
          this.spawnProjectile(f, PSY_ORB_AB, tgt.x, tgt.y, Object.assign({ scaleElem: true }, o));
        }
        break;
      }
      case 'heal': {
        const crit = this.rng() < this.critChance(f, null);
        let amt = ab.power * dmgMult(this.elemPower(f)) * (crit ? 1.25 : 1);
        if (ab.emergency && tgt.hp / tgt.maxHp < 0.3) amt *= ab.emergency;
        this.heal(f, tgt, amt, { crit, ability: true });
        if (crit && ab.crit && ab.crit.regen) this.addStatus(tgt, 'regen', ab.crit.regen, { src: f });
        this.addFx({ type: 'healBig', f: tgt, x: tgt.x, y: tgt.y, dur: 0.9 });
        break;
      }
      case 'healAoe': {
        const crit = this.rng() < this.critChance(f, null);
        this.addFx({ type: 'healWave', x: f.x, y: f.y, r: ab.radius, dur: 0.7 });
        for (const a of this.alliesOf(f, true)) {
          if (dhypot(a.x - f.x, a.y - f.y) > ab.radius) continue;
          this.heal(f, a, ab.power * dmgMult(this.elemPower(f)) * (crit ? 1.25 : 1), { crit, ability: true });
          if (crit) this.critShield(f, a, ab.crit);
          this.addFx({ type: 'heal', x: a.x, y: a.y, dur: 0.6 });
        }
        break;
      }
      // Purificar (v0.42): tira todos os efeitos negativos dos aliados por perto e cura um pouco (a Canção Serena, que
      // cura muito, não purifica mais)
      case 'purify': {
        const crit = this.rng() < this.critChance(f, null);
        this.addFx({ type: 'healWave', x: f.x, y: f.y, r: ab.radius, dur: 0.6 });
        let n = 0;
        for (const a of this.alliesOf(f, true)) {
          if (dhypot(a.x - f.x, a.y - f.y) > ab.radius) continue;
          const before = a.statuses.length;
          a.statuses = a.statuses.filter((s) => STATUS_DEFS[s.id].kind === 'buff');
          n += before - a.statuses.length;
          if (ab.power > 0) this.heal(f, a, ab.power * dmgMult(this.elemPower(f)) * (crit ? 1.25 : 1), { crit, ability: true });
          if (crit) this.critShield(f, a, ab.crit);
        }
        if (n) this.addLog(f.name + ' purificou a equipe (' + n + ' efeito' + (n > 1 ? 's' : '') + ' negativo' + (n > 1 ? 's' : '') + ').', 'heal', f.side);
        break;
      }
      case 'revive': {
        const crit = this.rng() < this.critChance(f, null);
        if (tgt.ko) {
          this.revive(tgt, 0.35);
          this.addLog(`${f.name} reviveu ${tgt.name}!`, 'heal', f.side);
        } else {
          this.heal(f, tgt, ab.power * dmgMult(this.elemPower(f)), { crit, ability: true });
          this.addShield(tgt, this.shieldOf(f, tgt, ab, 0.12), 4, f);
        }
        if (crit) this.critShield(f, tgt, ab.crit);
        this.addFx({ type: 'holy', x: tgt.x, y: tgt.y, dur: 0.8 });
        break;
      }
      case 'hot': {
        // os mais feridos regeneram ao longo do tempo
        const list = this.alliesOf(f, true).filter((a) => a.hp < a.maxHp).sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp || a.id - b.id).slice(0, ab.count || 2);
        for (const a of list) {
          const total = ab.power ? this.healBase(f, ab.power) : a.pctHp * (ab.healPct || 0.2);
          this.addStatus(a, 'regen', ab.duration || 6, { src: f, hps: total * this.healPower(f) / (ab.duration || 6) });
          this.addFx({ type: 'heal', x: a.x, y: a.y, dur: 0.6 });
        }
        break;
      }
      case 'shieldAlly': {
        this.addShield(tgt, this.shieldOf(f, tgt, ab, 0.2), ab.duration || 5, f);
        this.addFx({ type: 'shieldForm', f: tgt, x: tgt.x, y: tgt.y, dur: 0.8 });
        this.addFx({ type: 'link', a: f, b: tgt, dur: 0.5, color: '#9fd8ff' });
        this.addText(tgt.x, tgt.y - 28, 'BARREIRA!', '#9fd8ff');
        break;
      }
      case 'shieldAoe': {
        // escudo em área: menor que o de alvo único, em quem estiver perto (inclusive este monstro), e dura menos
        this.addFx({ type: 'ring', ab: ab.id, x: f.x, y: f.y, r: ab.radius || 100, color: '#9fd8ff', dur: 0.5 });
        for (const a of this.alliesOf(f, true)) {
          if (dhypot(a.x - f.x, a.y - f.y) > (ab.radius || 100)) continue;
          this.addShield(a, this.shieldOf(f, a, ab, 0.12), ab.duration || 3.5, f);
          this.addFx({ type: 'shieldForm', f: a, x: a.x, y: a.y, dur: 0.7 });
        }
        this.addText(f.x, f.y - 30, 'REDOMA!', '#9fd8ff');
        break;
      }
      case 'guard': {
        this.addStatus(tgt, 'guarded', ab.duration || 6, { src: f, share: ab.share || 0.6 });
        this.addFx({ type: 'link', a: f, b: tgt, dur: 0.6, color: '#ffd43b' });
        this.addText(tgt.x, tgt.y - 28, 'PROTEGIDO!', '#ffd43b');
        break;
      }
      case 'energyGift': {
        const amt = Math.min(tgt.energyMax - tgt.energy, ab.amount || 45);
        tgt.energy += amt;
        this.addFx({ type: 'link', a: f, b: tgt, dur: 0.6, color: '#ffd43b' });
        this.addText(tgt.x, tgt.y - 26, '+' + Math.round(amt) + ' EN', '#ffd43b');
        break;
      }
      case 'sanctuary': {
        const z = this.makeZone({ type: 'ability', style: 'sanctuary', x: clamp(tgt.x, ARENA.x0 + 10, ARENA.x1 - 10), y: clamp(tgt.y, ARENA.y0 + 10, ARENA.y1 - 10), r: ab.radius || 48, duration: ab.duration || 6, owner: f, ab, element: null });
        if (ab.tickHeal) z.healAmt = this.healBase(f, ab.tickHeal) * this.healPower(f);
        else z.heal = 0.025 * this.healPower(f);
        this.zones.push(z);
        this.addFx({ type: 'holy', x: z.x, y: z.y, dur: 0.8 });
        break;
      }
      case 'taunt': {
        const R = ab.radius || 90;
        let n = 0;
        for (const e of this.enemiesOf(f, false)) {
          if (this.edgeDist(f, e) > R) continue;
          if (this.addStatus(e, 'taunted', ab.duration || 3, { src: f }, f)) { e.target = f; n++; }
        }
        this.addStatus(f, 'taunting', ab.duration || 3);
        this.addFx({ type: 'ring', ab: ab.id, x: f.x, y: f.y, r: R, color: '#ff7a3d', dur: 0.45, vfx: 'roar' });
        this.addText(f.x, f.y - 30, n ? 'PROVOCOU!' : 'PROVOCAÇÃO', '#ff7a3d', !!n);
        break;
      }
      case 'counter': {
        this.addStatus(f, 'countering', ab.duration || 2.5, { ab });
        this.addFx({ type: 'shield', ab: ab.id, x: f.x, y: f.y, dur: 0.4 });
        break;
      }
      case 'smoke': {
        const z = this.makeZone({ type: 'ability', style: 'smoke', x: f.x, y: f.y, r: ab.radius || 55, duration: ab.duration || 5, owner: f, ab, element: null });
        this.zones.push(z);
        this.addFx({ type: 'smoke', ab: ab.id, x: f.x, y: f.y, dur: 0.6 });
        break;
      }
      case 'wall': this.raiseWall(f, tgt, ab); break;
      case 'vortex': {
        const z = this.makeZone({ type: 'ability', style: 'vortex', x: clamp(tgt.x, ARENA.x0 + 10, ARENA.x1 - 10), y: clamp(tgt.y, ARENA.y0 + 10, ARENA.y1 - 10), r: ab.radius || 70, duration: ab.duration || 2.2, owner: f, ab, element: f.element });
        z.power = (ab.power || 4) * dmgMult(this.elemPower(f));
        z.pull = ab.pull || 85;
        this.zones.push(z);
        break;
      }
      case 'trap': {
        // no caminho do alvo (onde ele estará daqui a pouco)
        const x = clamp(tgt.x + tgt.vx * 0.4, ARENA.x0 + 12, ARENA.x1 - 12), y = clamp(tgt.y + tgt.vy * 0.4, ARENA.y0 + 12, ARENA.y1 - 12);
        const z = this.makeZone({ type: 'ability', style: 'trap', x, y, r: ab.radius || 14, duration: ab.duration || 12, owner: f, ab, element: null });
        this.zones.push(z);
        break;
      }
      case 'hook':
        this.spawnProjectile(f, ab, tgt.x, tgt.y, Object.assign({ hook: true }, o));
        break;
      case 'flurry':
        f.action = { type: 'flurry', tgt, n: ab.hits || 5, t: 0, next: 0, ab, o };
        break;
      case 'buffAllies': {
        const crit = this.rng() < this.critChance(f, null);
        this.addFx({ type: 'ring', ab: ab.id, x: f.x, y: f.y, r: ab.radius * 0.6, color: '#7dffb0', dur: 0.5, vfx: 'roar' });
        for (const a of this.alliesOf(f, true)) {
          if (dhypot(a.x - f.x, a.y - f.y) > ab.radius) continue;
          this.addStatus(a, ab.apply.status, ab.apply.dur);
          if (ab.apply.status2) this.addStatus(a, ab.apply.status2, ab.apply.dur2 || ab.apply.dur);
          if (ab.cleanse) a.statuses = a.statuses.filter((s) => !ab.cleanse.includes(s.id));
          if (crit) this.critShield(f, a, ab.crit);
        }
        break;
      }
      case 'selfBuff': {
        const st = ab.apply.status;
        this.addStatus(f, st, ab.apply.dur);
        if (ab.apply.status2) this.addStatus(f, ab.apply.status2, ab.apply.dur2 || ab.apply.dur);
        if (ab.apply.healPct) this.heal(f, f, f.pctHp * ab.apply.healPct, { ability: true });
        if (ab.apply.shield) this.addShield(f, this.healBase(f, ab.apply.shield) * this.healPower(f), ab.apply.shieldDur || 5, f);
        if (st === 'enraged') { this.addFx({ type: 'ring', ab: ab.id, x: f.x, y: f.y, r: 30, color: '#ff3b3b', dur: 0.4, vfx: 'roar' }); this.addText(f.x, f.y - 30, 'FRENESI!', '#ff3b3b'); }
        else if (st === 'evasive') { this.addFx({ type: 'ring', ab: ab.id, x: f.x, y: f.y, r: 24, color: '#9fe0ff', dur: 0.4 }); this.ghost(f); }
        else this.addFx({ type: 'shield', ab: ab.id, x: f.x, y: f.y, dur: 0.6 });
        break;
      }
      case 'retreat': {
        const e = this.enemyWithin(f, 80) || (tgt !== f ? tgt : this.nearestEnemyTo(f, f));
        let ddx = f.x - (e ? e.x : f.x), ddy = f.y - (e ? e.y : f.y + 1);
        const ll = dhypot(ddx, ddy) || 1;
        f.action = { type: 'retreat', dx: ddx / ll, dy: ddy / ll, t: 0, dur: 0.3, speed: (ab.dashDist || 80) / 0.3 };
        // (v0.45) Salto Acrobático: no lugar do escudo, o próximo ataque sai crítico
        if (ab.nextCrit) { f.nextCrit = true; this.addText(f.x, f.y - 26, 'PRONTO!', '#ffe066'); }
        else this.addShield(f, ab.shield ? this.healBase(f, ab.shield) * this.healPower(f) : f.pctHp * (ab.shieldPct || 0.15), 4, f);
        this.ghost(f);
        break;
      }
      case 'clones': this.makeClones(f, ab); break;
      case 'stealth': {
        this.addStatus(f, 'stealth', ab.duration || 2);
        f.nextCrit = true;
        this.addFx({ type: 'smoke', ab: ab.id, x: f.x, y: f.y, dur: 0.5 });
        for (const e of this.fighters) if (e.target === f) e.target = null;
        break;
      }
      case 'trail': this.addStatus(f, 'trailing', ab.duration || 4, { ab, dropT: 0 }); break;
      case 'zone': {
        const crit = this.rng() < this.critChance(f, null);
        const dur = (ab.duration || 5) * (crit && ab.crit && ab.crit.durMult ? ab.crit.durMult : 1);
        const z = this.makeZone({ type: 'ability', x: clamp(tgt.x, ARENA.x0 + 10, ARENA.x1 - 10), y: clamp(tgt.y, ARENA.y0 + 10, ARENA.y1 - 10), r: ab.radius, duration: dur, owner: f, ab, element: f.element });
        z.power = ab.power * dmgMult(this.elemPower(f));
        this.zones.push(z);
        this.addFx({ type: 'ring', x: z.x, y: z.y, r: z.r, color: ELEMENTS[f.element].color, dur: 0.4 });
        break;
      }
      case 'dash': {
        f.action = { type: 'dash', tgt, t: 0, max: 0.6, speed: Math.max(170, this.moveSpeed(f) * 3.2), ab, o };
        break;
      }
      case 'leap': {
        const tx = clamp(tgt.x, ARENA.x0 + f.radius, ARENA.x1 - f.radius), ty = clamp(tgt.y, ARENA.y0 + f.radius, ARENA.y1 - f.radius);
        const aoe = { id: this.nextId++, x: tx, y: ty, r: ab.radius, t: 0, delay: 0.6, src: f, ab, side: f.side, joint, mult, visualOnly: true, kind: 'leap' };
        this.aoes.push(aoe);
        f.action = { type: 'leap', fx: f.x, fy: f.y, tx, ty, t: 0, dur: 0.6, ab, o, aoe };
        for (const e of this.enemiesOf(f, false)) {
          if (dist(e.x, e.y, tx, ty) < ab.radius + e.radius + 10) this.notifyThreat(e, { type: 'area', x: tx, y: ty, r: ab.radius });
        }
        break;
      }
      case 'dive': {
        f.action = { type: 'dive', tgt, t: 0, dur: ab.duration || 0.8, ab, o };
        this.addFx({ type: 'splash', ab: ab.id, x: f.x, y: f.y, dur: 0.4 });
        break;
      }
      case 'swoop': {
        f.action = { type: 'swoop', tgt, phase: 'out', fx: f.x, fy: f.y, t: 0, speed: Math.max(210, this.moveSpeed(f) * 3.5), ab, o, hit: false };
        break;
      }
      case 'spin': {
        f.action = { type: 'spin', t: 0, dur: ab.duration || 1.2, tick: 0, ab, o };
        break;
      }
      case 'grab': this.grabThrow(f, tgt, ab, o); break;
      case 'blink': {
        const ddx = tgt.x - f.x, ddy = tgt.y - f.y, ll = dhypot(ddx, ddy) || 1;
        this.addFx({ type: 'smoke', ab: ab.id, x: f.x, y: f.y, dur: 0.4 });
        f.x = clamp(tgt.x + ddx / ll * (tgt.radius + f.radius + 2), ARENA.x0 + f.radius, ARENA.x1 - f.radius);
        f.y = clamp(tgt.y + ddy / ll * (tgt.radius + f.radius + 2), ARENA.y0 + f.radius, ARENA.y1 - f.radius);
        this.faceTo(f, tgt.x);
        this.addFx({ type: 'smoke', ab: ab.id, x: f.x, y: f.y, dur: 0.4 });
        this.meleeHit(f, tgt, Object.assign({}, ab, { range: 24 }), o);
        break;
      }
      case 'phase': this.useReactive(f, ab, { type: 'area', x: tgt.x, y: tgt.y }, true); break;
      // ---------- (v0.14) ----------
      case 'channel':
        // sopro contínuo: prende o monstro no lugar enquanto dura (controle interrompe)
        f.action = { type: 'channel', t: 0, dur: ab.duration || 1.6, tick: 0, n: 0, ab, o, tgt, ang: datan2(dy, dx) };
        break;
      case 'rain': {
        const R = ab.radius || 55, cx = clamp(tgt.x, ARENA.x0, ARENA.x1), cy = clamp(tgt.y, ARENA.y0, ARENA.y1);
        const n = ab.count || 5;
        for (let i = 0; i < n; i++) {
          // o primeiro cai no alvo; os outros, espalhados pela área
          let x = cx, y = cy;
          if (i > 0) { const an = this.rng() * Math.PI * 2, d = Math.sqrt(this.rng()) * R; x = clamp(cx + dcos(an) * d, ARENA.x0, ARENA.x1); y = clamp(cy + dsin(an) * d * 0.8, ARENA.y0, ARENA.y1); }
          this.aoes.push({ id: this.nextId++, x, y, r: ab.impact || 20, t: 0, delay: (ab.delay || 0.6) + i * (ab.interval || 0.22), src: f, ab, side: f.side, joint, mult, element: f.element, kind: 'rain' });
        }
        for (const e of this.enemiesOf(f, false)) {
          if (dist(e.x, e.y, cx, cy) < R + e.radius + 10) this.notifyThreat(e, { type: 'area', x: cx, y: cy, r: R });
        }
        break;
      }
      case 'spores': case 'caltrops': {
        const z = this.makeZone({ type: 'ability', style: ab.kind, x: clamp(tgt.x, ARENA.x0 + 10, ARENA.x1 - 10), y: clamp(tgt.y, ARENA.y0 + 10, ARENA.y1 - 10), r: ab.radius || 44, duration: ab.duration || 5, owner: f, ab, element: null });
        this.zones.push(z);
        this.addFx({ type: ab.kind === 'spores' ? 'smoke' : 'ring', ab: ab.id, x: z.x, y: z.y, r: z.r, color: ab.kind === 'spores' ? '#b6d86a' : '#c9c2b0', dur: 0.5 });
        break;
      }
      case 'bomb': {
        // a carga gruda no alvo e explode depois de "delay" s em volta dele
        this.addFx({ type: 'beam', x1: f.x, y1: f.y - 8, x2: tgt.x, y2: tgt.y - 6, color: this.abColor(f, ab), dur: 0.25, vfx: 'beam' });
        this.aoes.push({ id: this.nextId++, x: tgt.x, y: tgt.y, r: ab.radius || 44, t: 0, delay: ab.delay || 2, src: f, ab, side: f.side, joint, mult, element: f.element, kind: 'bomb', target: tgt });
        this.addText(tgt.x, tgt.y - 26, 'CARGA!', ELEMENTS[f.element].light);
        break;
      }
      case 'lifeGift': {
        const cost = Math.min(f.hp - 1, f.pctHp * (ab.selfPct || 0.12));
        if (cost > 0) { f.hp -= cost; this.addText(f.x, f.y - 20, '-' + Math.round(cost), '#ff6d8b'); }
        this.heal(f, tgt, ab.power ? this.healBase(f, ab.power) : tgt.pctHp * (ab.healPct || 0.25), { ability: true });
        this.addStatus(tgt, 'regen', 3, { src: f });
        this.addFx({ type: 'link', a: f, b: tgt, dur: 0.6, color: '#ff6d8b' });
        this.addFx({ type: 'heal', x: tgt.x, y: tgt.y, dur: 0.6 });
        break;
      }
      case 'healRain': {
        const z = this.makeZone({ type: 'ability', style: 'healRain', x: clamp(tgt.x, ARENA.x0 + 10, ARENA.x1 - 10), y: clamp(tgt.y, ARENA.y0 + 10, ARENA.y1 - 10), r: ab.radius || 50, duration: ab.duration || 5, owner: f, ab, element: null });
        // cura por pulso (a cada 0,5 s) na escala do dano; sem tickHeal (versões antigas), em % da vida
        if (ab.tickHeal) z.healAmt = this.healBase(f, ab.tickHeal) * this.healPower(f);
        else z.heal = (ab.tick || 0.012) * this.healPower(f);
        this.zones.push(z);
        // a chuva apaga o fogo do chão
        for (const g of this.zones) if (g.ground === 'fire' && !g.done && dist(g.x, g.y, z.x, z.y) < g.r + z.r) g.done = true;
        this.addFx({ type: 'ring', x: z.x, y: z.y, r: z.r, color: '#9fe8ff', dur: 0.5 });
        break;
      }
      case 'quake': {
        this.addFx({ type: 'ring', x: f.x, y: f.y, r: ab.radius + f.radius, color: '#d8c8a8', dur: 0.45, vfx: 'quake' });
        this.shake = Math.max(this.shake, 5);
        this.spawnParticles(f.x, f.y, '#c9b28a', 12);
        for (const e of this.enemiesOf(f, true)) {
          if (this.edgeDist(f, e) <= ab.radius) this.applyAbilityHit(f, e, ab, Object.assign({ fromX: f.x, fromY: f.y, area: true }, o));
        }
        this.hitPropsInArea(f.x, f.y, ab.radius + f.radius, 15, f);
        // as pedras e caixotes por perto voam nos inimigos
        const R2 = (ab.propRange || 110) * (ab.propRange || 110);
        const list = this.props.filter((p) => !p.gone && !p.carriedBy && !p.lifted && p.def.throwable && dist2(p.x, p.y, f.x, f.y) < R2).slice(0, ab.props || 3);
        for (const p of list) {
          const e = this.nearestEnemyTo(f, p);
          if (!e) break;
          this.props = this.props.filter((q) => q !== p);
          p.lifted = true;
          const pab = Object.assign({}, PROP_THROW_AB, { power: p.def.power * (0.8 + 0.4 * (p.def.weight || 1)) * 0.8, name: abilityName(ab, f.element) });
          this.spawnProjectile(f, pab, e.x, e.y, { fromX: p.x, fromY: p.y - 10, prop: p, radius: 6, speed: 240, range: 260 });
        }
        if (list.length) this.addLog(`${f.name} fez o chão tremer e arremessou o cenário!`, 'prop', f.side);
        break;
      }
      case 'wave':
        this.spawnProjectile(f, ab, tgt.x, tgt.y, Object.assign({ radius: ab.width || 14, groundEvery: ab.ground ? ab.ground.every || 34 : 0 }, o));
        break;
      case 'garden': {
        const hurt = this.alliesOf(f, true).filter((a) => a.hp / a.maxHp < 0.9).sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp || a.id - b.id).slice(0, ab.count || 2);
        if (!hurt.length) hurt.push(f);
        for (const a of hurt) {
          // um pouco atrás do aliado (longe do inimigo mais perto)
          const e = this.nearestEnemyTo(a, a);
          let ddx = 0, ddy = a.side === 0 ? 1 : -1;
          if (e) { ddx = a.x - e.x; ddy = a.y - e.y; const ll = dhypot(ddx, ddy) || 1; ddx /= ll; ddy /= ll; }
          const p = this.addProp('fruit', clamp(a.x + ddx * 20, ARENA.x0 + 10, ARENA.x1 - 10), clamp(a.y + ddy * 20, ARENA.y0 + 10, ARENA.y1 - 10));
          p.side = f.side; p.planted = true; p.expire = this.time + (ab.duration || 16);
          this.addFx({ type: 'heal', x: p.x, y: p.y, dur: 0.6 });
        }
        this.addText(f.x, f.y - 28, 'JARDIM!', '#9be15d');
        break;
      }
      case 'totem': {
        const p = this.addProp('totem', clamp(tgt.x - (tgt.x - f.x) * 0.35, ARENA.x0 + 12, ARENA.x1 - 12), clamp(tgt.y - (tgt.y - f.y) * 0.35, ARENA.y0 + 12, ARENA.y1 - 12));
        p.owner = f; p.side = f.side; p.element = f.element; p.variant = ELEMENT_IDS.indexOf(f.element);
        p.expire = this.time + (ab.duration || 8); p.totemT = 0.6; p.every = ab.every || 1.5; p.reach = ab.reach || 70;
        p.power = (ab.power || 7) * dmgMult(this.elemPower(f));
        p.hp = 20 + f.level;
        this.addFx({ type: 'ring', x: p.x, y: p.y, r: 20, color: ELEMENTS[f.element].color, dur: 0.4, vfx: 'quake' });
        this.spawnParticles(p.x, p.y, ELEMENTS[f.element].light, 8);
        break;
      }
      case 'swap': {
        const a = tgt, x0 = f.x, y0 = f.y;
        this.addFx({ type: 'smoke', ab: ab.id, x: f.x, y: f.y, dur: 0.4 });
        this.addFx({ type: 'smoke', ab: ab.id, x: a.x, y: a.y, dur: 0.4 });
        f.x = a.x; f.y = a.y; a.x = x0; a.y = y0;
        a.dodge = null;
        this.addStatus(a, 'phased', 0.6);
        this.addShield(a, this.shieldOf(f, a, ab, 0.1), 3, f);
        for (const e of this.enemiesOf(f, false)) {
          if (this.edgeDist(f, e) > (ab.radius || 60)) continue;
          if (this.addStatus(e, 'taunted', ab.duration || 2, { src: f, quiet: true }, f)) e.target = f;
        }
        this.addStatus(f, 'taunting', ab.duration || 2);
        this.addText(f.x, f.y - 30, 'TROCA!', '#ffd43b', true);
        this.addLog(`${f.name} trocou de lugar com ${a.name}!`, 'sys', f.side);
        break;
      }
      case 'cocoon': {
        if (tgt.cast) this.interruptCast(tgt, null, f);
        if (tgt.action && tgt.action.type !== 'thrown' && tgt.action.type !== 'pulled') this.endAction(tgt, true);
        tgt.dodge = null;
        this.addStatus(tgt, 'cocooned', ab.duration || 2, ab.power ? { healAmt: this.healBase(f, ab.power), src: f } : { healPct: (ab.healPct || 0.15), src: f });
        for (const e of this.fighters) if (e.target === tgt) e.target = null;
        this.addFx({ type: 'shield', ab: ab.id, x: tgt.x, y: tgt.y, dur: 0.6 });
        this.addText(tgt.x, tgt.y - 30, 'CASULO!', '#efe2bf', true);
        break;
      }
      default:
        break;
    }
  }

  // Muralha: 3 blocos de pedra entre a equipe e o inimigo
  raiseWall(f, tgt, ab) {
    const allies = this.alliesOf(f, true);
    let cx = 0, cy = 0;
    for (const a of allies) { cx += a.x; cy += a.y; }
    cx /= allies.length; cy /= allies.length;
    let dx = tgt.x - cx, dy = tgt.y - cy;
    const l = dhypot(dx, dy) || 1;
    dx /= l; dy /= l;
    const d = Math.min(l * 0.5, 70);
    const mx = cx + dx * d, my = cy + dy * d;
    const pxd = -dy, pyd = dx;
    for (const k of [-1, 0, 1]) {
      const x = clamp(mx + pxd * k * 19, ARENA.x0 + 12, ARENA.x1 - 12), y = clamp(my + pyd * k * 15, ARENA.y0 + 12, ARENA.y1 - 12);
      const p = this.addProp('wall', x, y);
      p.expire = this.time + (ab.duration || 7);
      p.hp = 30 + 1.5 * f.level;
    }
    this.shake = Math.max(this.shake, 3);
    this.addFx({ type: 'ring', x: mx, y: my, r: 30, color: '#c9b28a', dur: 0.4, vfx: 'quake' });
    this.spawnParticles(mx, my, '#c9b28a', 12);
    this.addText(mx, my - 24, 'MURALHA!', '#e0bf8f');
  }

  abColor(f, ab) {
    if (ab.dmg === 'elemental' || ab.kind === 'zone' || ab.kind === 'vortex') return ELEMENTS[f.element].color;
    if (ab.vfx === 'psy' || ab.vfx === 'gaze' || ab.vfx === 'curse') return '#c08bff';
    if (ab.vfx === 'heal' || ab.vfx === 'song') return '#6dff8b';
    if (ab.vfx === 'sonic' || ab.vfx === 'roar') return '#e8f1f2';
    if (ab.vfx === 'flash') return '#fff6c2';
    return '#ffffff';
  }

  // Chance de o golpe ser esquivado: ataques básicos (velocidade e tamanho de quem esquiva), projéteis
  // (cobertura, fumaça, pele escorregadia) e, com Reflexos, também as especiais
  evadeChance(src, tgt, ab, o) {
    if (ab.sure || (src && src.mods && src.mods.trueSight) || tgt.boss || this.isCC(tgt) || this.hasStatus(tgt, 'rooted')) return 0;
    const evasive = this.hasStatus(tgt, 'evasive') ? STATUS_TUNING.evasive.dodge : 0;
    let ev = 0;
    if (o.isBasic) ev = tgt.evasion + evasive;
    else if (o.melee || o.projectile) ev = evasive;
    if (o.projectile) {
      ev += tgt.mods.evadeProj || 0;
      for (const p of this.props) if (p.def.cover && !p.gone && dist(p.x, p.y, tgt.x, tgt.y) < p.radius + 2) ev += p.def.cover;
      if (this.inSmoke(tgt)) ev += 0.4;
    }
    return clamp(ev, 0, 0.75);
  }

  // Aplica o golpe de uma habilidade em um alvo (esquiva, crítico, dano, efeitos)
  applyAbilityHit(src, tgt, ab, o = {}) {
    if (!this.targetable(tgt)) return false;
    if (tgt.isClone) { this.popClone(tgt); return true; }
    const srcOk = src && !src.isClone;
    // no meio de uma esquiva (ataque anunciado): passa direto
    if (this.dodging(tgt) && !ab.sure && (o.projectile || o.area || (o.melee && !o.isBasic))) { this.dodged(tgt, src, 'ESQUIVOU'); return false; }
    // Contra-golpe: esquiva o corpo a corpo e revida
    if (o.melee && srcOk && !o.counter && this.hasStatus(tgt, 'countering') && this.alive(src)) { this.counterHit(tgt, src); return false; }
    // cego: erra básicos e golpes corpo a corpo
    if (srcOk && (o.isBasic || o.melee) && this.hasStatus(src, 'blinded') && this.rng() < STATUS_TUNING.blinded.miss) { this.addText(tgt.x, tgt.y - 20, 'ERROU', '#9aa7b8'); return false; }
    const ev = this.evadeChance(src, tgt, ab, o);
    if (ev > 0 && this.rng() < ev) {
      this.dodged(tgt, src, o.projectile ? 'DESVIOU' : 'ESQUIVA');
      return false;
    }
    let mult = o.mult || 1;
    if (!o.isBasic && ab.slot === 'special' && srcOk && src.tfx.special) mult *= 1 + src.tfx.special;
    if (ab.execute && tgt.hp / tgt.maxHp < ab.execute.below) { mult *= 1 + ab.execute.bonus; if (!ab.execute.quiet) this.addText(tgt.x, tgt.y - 32, 'MISERICÓRDIA!', '#ff5d5d'); }
    let bleedHit = false;
    if (ab.bleedBonus && this.hasStatus(tgt, 'bleeding')) { mult *= 1 + ab.bleedBonus; bleedHit = true; }
    if (ab.farBonus && srcOk && dist2(o.originX != null ? o.originX : src.x, o.originY != null ? o.originY : src.y, tgt.x, tgt.y) > ab.farBonus.dist * ab.farBonus.dist) mult *= 1 + ab.farBonus.bonus;
    if (ab.detonate) {
      const list = tgt.statuses.filter((s) => { const k = STATUS_DEFS[s.id].kind; return k === 'debuff' || k === 'mark'; }).slice(0, 4);
      if (list.length) {
        const ids = list.map((s) => s.id);
        tgt.statuses = tgt.statuses.filter((s) => !ids.includes(s.id));
        mult *= 1 + ab.detonate * list.length;
        this.addText(tgt.x, tgt.y - 34, 'DETONOU x' + list.length + '!', '#ffb13b', true);
        this.addFx({ type: 'burst', x: tgt.x, y: tgt.y - 6, color: '#ffb13b', dur: 0.4 });
      }
    }
    let isCrit = !o.noCrit && srcOk && (src.nextCrit || this.rng() < this.critChance(src, tgt) + (ab.critAdd || 0));
    if (srcOk && src.nextCrit && !o.noCrit) {
      mult *= 1.5;
      src.nextCrit = false;
      this.removeStatus(src, 'stealth');
    }
    if (isCrit) { src.stats.crits++; this.stats.crits++; }
    if (!this.headless) this.addFx({ type: 'skillHit', ab, src, tgt, x: tgt.x, y: tgt.y, el: src ? src.element : null, crit: !!isCrit, basic: !!o.isBasic, dur: 0.3 });
    let done = 0;
    if (ab.dmg && ab.power > 0) {
      const element = ab.dmg === 'elemental' ? src.element : null;
      const useElem = ab.dmg === 'elemental' || ab.scale === 'elem' || o.scaleElem;
      const stat = useElem ? this.elemPower(src) : this.strPower(src);
      let amount = ab.power * dmgMult(stat) * mult * this.rng.range(0.92, 1.08);
      if (isCrit) amount *= CRIT_MULT + (ab.critDmg || 0) + (src.mods.critDmg || 0);
      const markMult = (isCrit && ab.crit && ab.crit.statusDurMult ? ab.crit.statusDurMult : 1) * (ab.markMult || 1);
      done = this.dealDamage(src, tgt, amount, { type: ab.dmg === 'elemental' ? 'elemental' : 'physical', element, crit: isCrit, melee: !!o.melee, markMult, ab, armorPen: ab.armorPen || 0 });
    }
    // roubo de vida (habilidade, Sede de Sangue, Pacto de Sangue): vale também no golpe que derruba
    if (srcOk && done > 0 && this.alive(src)) {
      let ls = ab.lifesteal || 0;
      if (src.mods.lifesteal) ls += src.mods.lifesteal * (src.mods.bleedSteal && this.hasStatus(tgt, 'bleeding') ? 2 : 1);
      if (this.hasStatus(src, 'vampiric')) ls += STATUS_TUNING.vampiric.steal;
      if (ls > 0) this.heal(src, src, done * ls, { silent: done * ls < 2 });
    }
    // Glândulas de Toxina: o ataque básico também aplica uma dose
    if (o.isBasic && srcOk && done > 0 && src.mods.toxinBasic && this.alive(tgt)) this.addToxin(src, tgt, src.mods.toxinBasic);
    // Colheita (v0.18): o que ainda faltava dos danos ao longo do tempo do alvo cai de uma vez, mais forte
    if (ab.consumeDots && srcOk && this.alive(tgt)) done += this.harvestDots(src, tgt, ab.consumeDots);
    if (!this.alive(tgt)) return true;
    if (ab.apply) this.applyEffects(src, tgt, ab.apply, isCrit, ab);
    if (ab.plague && srcOk) {
      const P = ab.plague;
      this.addStatus(tgt, 'plague', P.dur, { src, pct: P.pct, jumps: P.jumps, range: P.range, dur0: P.dur }, src);
      this.addText(tgt.x, tgt.y - 26, 'PRAGA!', '#9bd14f');
    }
    if (ab.elemFx && srcOk && ab.elemFx[src.element]) this.applyElemFx(src, tgt, ab.elemFx[src.element], o, done);
    if (ab.hit && srcOk) this.applyHitFx(src, tgt, ab, o, done);
    if (isCrit && ab.crit) this.applyCritEffect(src, tgt, ab, o);
    if (ab.knock && this.alive(tgt)) {
      const km = isCrit && ab.crit && ab.crit.knockMult ? ab.crit.knockMult : 1;
      this.knockback(src, tgt, ab.knock * km, o.fromX != null ? o.fromX : src.x, o.fromY != null ? o.fromY : src.y);
      if (ab.wallStun) { tgt.wallStunUntil = this.time + 0.6; tgt.wallStun = ab.wallStun; }
    }
    if (srcOk) {
      if (bleedHit && done > 0) this.heal(src, src, done * 0.2);
      if (ab.drain && this.alive(tgt)) {
        const e = Math.min(tgt.energy, ab.drain);
        tgt.energy -= e; src.energy = Math.min(src.energyMax, src.energy + e);
        if (e >= 1) this.addText(tgt.x + 8, tgt.y - 16, '-' + Math.round(e) + ' EN', '#c08bff');
      }
      if (ab.interrupt && tgt.cast && !tgt.boss) this.interruptCast(tgt, null, src);   // chefe: só Paralisia quebra a carga
      if (src.mods.drainHit && done > 0) tgt.energy = Math.max(0, tgt.energy - src.mods.drainHit);
      if (src.tfx.trick && done > 0 && this.alive(tgt) && this.rng() < src.tfx.trick) this.addStatus(tgt, SOFT_TRICKS[Math.floor(this.rng() * 3)], 2, { quiet: true }, src);
      // Defensivo: revida golpe corpo a corpo
      if (o.melee && !o.counter && done > 0 && tgt.tfx.counter && this.alive(src) && this.alive(tgt) && !this.isCC(tgt) && this.rng() < tgt.tfx.counter) this.counterBasic(tgt, src);
    }
    return true;
  }

  // dano que ainda falta de cada dano ao longo do tempo do alvo (sem contar o que já caiu)
  dotLeft(f, s) {
    const left = Math.max(0, s.dur - s.t);
    if (s.id === 'withering') { const T = STATUS_TUNING.withering, k = clamp(s.t / s.dur, 0, 1); return f.pctHp * (T.start + (T.end - T.start) * (k + 1) / 2) * left * ((s.src && s.src.mods && s.src.mods.dotMult) || 1); }
    return this.dotRate(f, s) * left;
  }
  harvestDots(src, tgt, mult) {
    let total = 0;
    const ids = [];
    for (const s of tgt.statuses) if (DOT_STATUS.includes(s.id)) { total += this.dotLeft(tgt, s); ids.push(s.id); }
    if (!ids.length) return 0;
    tgt.statuses = tgt.statuses.filter((s) => !ids.includes(s.id));
    this.addText(tgt.x, tgt.y - 34, 'COLHEITA!', '#a98ae0', true);
    this.addFx({ type: 'burst', x: tgt.x, y: tgt.y - 8, color: '#a98ae0', dur: 0.45 });
    // (o que faltava dos danos ao longo do tempo, com a diferença de nível de quem colhe, como cada pulso teria)
    return this.dealDamage(src, tgt, total * mult * (src && !src.isClone ? this.levelGap(src, tgt) : 1), { type: 'true', raw: true, color: '#a98ae0' });
  }

  applyEffects(src, tgt, ap, isCrit, ab) {
    if (ap.stun) {
      const d = isCrit && ab.crit && ab.crit.stun ? Math.max(ab.crit.stun, ap.stun) : ap.stun;
      this.addStatus(tgt, 'stunned', d, null, src);
    }
    if (ap.status && STATUS_DEFS[ap.status].kind !== 'buff') this.addStatus(tgt, ap.status, ap.dur, SRC_STATUS[ap.status] ? { src } : null, src);
    if (ap.status2) this.addStatus(tgt, ap.status2, ap.dur2, SRC_STATUS[ap.status2] ? { src } : null, src);
    if (ap.poison) this.addPoison(src, tgt, ap.poison);
    if (ap.toxin) this.addToxin(src, tgt, ap.toxin);
  }

  // efeito a mais conforme o elemento de quem usou (Sopro, Queda Elemental)
  applyElemFx(src, tgt, ef, o, done) {
    if (ef.knock) this.knockback(src, tgt, ef.knock, o.fromX != null ? o.fromX : src.x, o.fromY != null ? o.fromY : src.y);
    if (ef.stun) this.addStatus(tgt, 'stunned', ef.stun, null, src);
    if (ef.status) this.addStatus(tgt, ef.status, ef.dur, null, src);
    if (ef.burn && done > 0) {
      const ex = this.hasStatus(tgt, 'burning');
      const prevLeft = ex ? Math.max(0, ex.dps * ex.dur - (ex.done || 0)) : 0;
      this.addStatus(tgt, 'burning', ef.burn, { dps: (done * 0.15 * ef.burn + prevLeft) / ef.burn, src }, src);
    }
  }

  // efeito de todo acerto (ataques básicos: a cada N acertos; especiais: com chance)
  applyHitFx(src, tgt, ab, o, done) {
    const h = ab.hit;
    if (h.every) { src.hitN++; if (src.hitN % h.every) return; }
    if (h.chance && this.rng() >= h.chance) return;
    if (!this.alive(tgt)) return;
    if (h.stun) this.addStatus(tgt, 'stunned', h.stun, { quiet: true }, src);
    if (h.status) this.addStatus(tgt, h.status, h.dur, Object.assign({ quiet: true }, SRC_STATUS[h.status] ? { src } : null), src);
    if (h.status2) this.addStatus(tgt, h.status2, h.dur2, Object.assign({ quiet: true }, SRC_STATUS[h.status2] ? { src } : null), src);
    if (h.poison) this.addPoison(src, tgt, h.poison);
    if (h.toxin) this.addToxin(src, tgt, h.toxin);
    // respingo: metade do dano nos inimigos em volta do alvo (Rajada Dispersa)
    if (h.splash && !o.splashHit) {
      for (const e of this.enemiesOf(src, false)) {
        if (e !== tgt && dist2(e.x, e.y, tgt.x, tgt.y) < (h.splash + e.radius) * (h.splash + e.radius)) {
          this.applyAbilityHit(src, e, ab, Object.assign({}, o, { mult: (o.mult || 1) * 0.5, noCrit: true, splashHit: true, projectile: false }));
        }
      }
      this.addFx({ type: 'ring', x: tgt.x, y: tgt.y, r: h.splash, color: ab.dmg === 'elemental' ? ELEMENTS[src.element].color : '#ffffff', dur: 0.25 });
    }
    if (h.pull && !tgt.mods.noGrab && !tgt.boss && !this.hasStatus(tgt, 'fortified')) {
      const dx = src.x - tgt.x, dy = src.y - tgt.y, l = dhypot(dx, dy) || 1;
      tgt.kx += dx / l * h.pull * KNOCK.pullMult; tgt.ky += dy / l * h.pull * KNOCK.pullMult;
    }
    if (h.ricochet && o.projectile && !o.ricochet) {
      let e2 = null, bd = h.ricochet * h.ricochet;
      for (const e of this.enemiesOf(src, false)) { if (e === tgt) continue; const d2 = dist2(e.x, e.y, tgt.x, tgt.y); if (d2 < bd) { bd = d2; e2 = e; } }
      if (e2) {
        this.addFx({ type: 'zap', x1: tgt.x, y1: tgt.y - 6, x2: e2.x, y2: e2.y - 6, color: '#bfa165', dur: 0.2 });
        this.applyAbilityHit(src, e2, ab, Object.assign({}, o, { mult: (o.mult || 1) * 0.5, noCrit: true, ricochet: true }));
      }
    }
    if (h.healAlly && done > 0) {
      const w = this.weakestAlly(src, true);
      if (w && w.hp < w.maxHp) this.heal(src, w, done * h.healAlly, { ability: true });
    }
    if (h.shieldPct) {
      const cap = src.pctHp * 0.15;
      src.shield = Math.min(cap, src.shield + src.pctHp * h.shieldPct);
      src.shieldT = 4;
    }
    // (v0.45) o golpe também ajuda quem bate e a equipe: buff em si, buff num aliado (Regenerando no mais ferido, o resto
    // no mais perto), escudo no mais ferido, energia no que tem menos e purificar quem tem mais efeitos negativos
    if (h.selfStatus && this.alive(src)) this.addStatus(src, h.selfStatus, h.selfDur || 1, { quiet: true }, src);
    if (h.allyStatus) {
      const a = h.allyStatus === 'regen' ? this.weakestAlly(src, true) : this.nearestAlly(src);
      if (a) this.addStatus(a, h.allyStatus, h.allyDur || 1, h.allyStatus === 'regen' ? { src, hps: a.pctHp * (h.allyPct || 0.01) * this.healPower(src) } : { quiet: true }, src);
    }
    if (h.allyShield) {
      const a = this.weakestAlly(src, true);
      if (a) { this.addShield(a, a.pctHp * h.allyShield * this.healPower(src), 3, src); this.addFx({ type: 'shieldForm', f: a, x: a.x, y: a.y, dur: 0.5 }); }
    }
    if (h.allyEnergy) {
      let a = null, low = 2;
      for (const o of this.alliesOf(src, false)) { const fr = o.energy / o.energyMax; if (fr < low - 1e-9) { low = fr; a = o; } }
      if (a && a.energy < a.energyMax) {
        a.energy = Math.min(a.energyMax, a.energy + h.allyEnergy);
        this.addText(a.x, a.y - 22, '+' + Math.round(h.allyEnergy) + ' EN', '#f4d35e');
      }
    }
    if (h.cleanseAlly) {
      let a = null, most = 0;
      for (const o of this.alliesOf(src, true)) { const n = o.statuses.filter((s) => STATUS_DEFS[s.id].kind !== 'buff').length; if (n > most) { most = n; a = o; } }
      if (a) {
        // tira primeiro o que ainda ia durar mais
        const bad = a.statuses.filter((s) => STATUS_DEFS[s.id].kind !== 'buff').sort((x, y) => (y.dur - y.t) - (x.dur - x.t)).slice(0, h.cleanseAlly);
        a.statuses = a.statuses.filter((s) => !bad.includes(s));
        this.addText(a.x, a.y - 24, 'PURIFICOU', '#8fe0ff');
      }
    }
  }
  // o aliado mais perto (não ele mesmo)
  nearestAlly(f) {
    let best = null, bd = Infinity;
    for (const a of this.alliesOf(f, false)) { const d = dist2(a.x, a.y, f.x, f.y); if (d < bd) { bd = d; best = a; } }
    return best;
  }

  applyCritEffect(src, tgt, ab, o) {
    const c = ab.crit;
    if (c.status) this.addStatus(tgt, c.status, c.dur, SRC_STATUS[c.status] ? { src, quiet: true } : { quiet: true }, src);
    if (c.toxin) this.addToxin(src, tgt, c.toxin);
    if (c.poison) this.addPoison(src, tgt, c.poison);
    if (c.stun && !(ab.apply && ab.apply.stun)) this.addStatus(tgt, 'stunned', c.stun, { quiet: true }, src);
    if (c.pull && !tgt.mods.noGrab && !tgt.boss) {
      const dx = src.x - tgt.x, dy = src.y - tgt.y, l = dhypot(dx, dy) || 1;
      tgt.kx += dx / l * c.pull * KNOCK.pullMult; tgt.ky += dy / l * c.pull * KNOCK.pullMult;
    }
    if (c.regen) this.addStatus(src, 'regen', c.regen, { src });
    if (c.doubleHit && !o.noCrit) {
      this.applyAbilityHit(src, tgt, ab, Object.assign({}, o, { noCrit: true }));
    }
    if (c.splash && !o.noCrit) {
      for (const e of this.enemiesOf(src, false)) {
        if (e !== tgt && dist(e.x, e.y, tgt.x, tgt.y) < c.splash + e.radius) {
          this.applyAbilityHit(src, e, ab, Object.assign({}, o, { noCrit: true, mult: (o.mult || 1) * 0.5 }));
        }
      }
      this.addFx({ type: 'ring', x: tgt.x, y: tgt.y, r: c.splash, color: ELEMENTS[src.element].color, dur: 0.3 });
    }
  }

  // Contra-golpe (habilidade): esquiva e revida com um golpe que atordoa
  counterHit(def, att) {
    const s = this.hasStatus(def, 'countering');
    const ab = (s && s.ab) || ABILITIES.counterStance;
    this.addText(def.x, def.y - 26, 'CONTRA-GOLPE!', '#ffe066', true);
    def.stats.dodges++; this.stats.dodges++;
    this.ghost(def);
    this.faceTo(def, att.x);
    def.anim.attack = 0.2; def.anim.attackDx = Math.sign(att.x - def.x); def.anim.attackDy = 0;
    this.fxMelee(def, att, ab);
    this.applyAbilityHit(def, att, ab, { melee: true, counter: true, fromX: def.x, fromY: def.y });
    if (this.alive(att)) this.addStatus(att, 'stunned', 0.4, { quiet: true }, def);
  }
  // Defensivo: revida com o próprio ataque básico, se o atacante estiver ao alcance
  counterBasic(def, att) {
    if (!this.inBasicRange(def, att) || def.basic.kind === 'projectile') return;
    this.addText(def.x, def.y - 26, 'REVIDOU!', '#5fa8ff');
    this.faceTo(def, att.x);
    def.anim.attack = 0.2; def.anim.attackDx = Math.sign(att.x - def.x); def.anim.attackDy = 0;
    this.fxMelee(def, att, def.basic);
    this.applyAbilityHit(def, att, def.basic, { melee: true, isBasic: true, counter: true, fromX: def.x, fromY: def.y });
  }

  // Força aumenta empurrões; Peso do alvo reduz
  knockback(src, tgt, force, fromX, fromY) {
    if (!this.alive(tgt) || tgt.action || this.hasStatus(tgt, 'fortified') || this.hasStatus(tgt, 'petrified') || this.hasStatus(tgt, 'cocooned')) return;
    const strF = src && !src.isClone ? Math.sqrt(Math.max(1, this.strPower(src)) / KNOCK.strRef) : 1;
    const wF = Math.sqrt(Math.max(1, tgt.base.weight) / KNOCK.weightRef);
    const res = 1 - Math.min(0.8, (tgt.tfx && tgt.tfx.knockResist) || 0);
    const imp = clamp(force * strF / wF * KNOCK.mult * res, 0, KNOCK.max);
    let dx = tgt.x - fromX, dy = tgt.y - fromY;
    const l = dhypot(dx, dy);
    if (l < 0.5) { dx = 0; dy = tgt.side === 0 ? 1 : -1; } else { dx /= l; dy /= l; }
    tgt.kx += dx * imp; tgt.ky += dy * imp;
    tgt.lastAttacker = src || tgt.lastAttacker;
  }

  // -----------------------------------------------------------
  // Dano, reações elementais, cura
  // -----------------------------------------------------------
  dealDamage(src, tgt, amount, o = {}) {
    if (!this.alive(tgt) || tgt.isClone) return 0;
    if (tgt.statuses.length && this.hasStatus(tgt, 'cocooned')) return 0;
    // Couraça de Gelo (v0.32): segura todo o dano; cada acerto direto de um inimigo conta para quebrá-la
    const hs = tgt.boss && tgt.boss.hitshield;
    if (hs && hs.on) { this.hitShieldHit(src, tgt, hs, o); return 0; }
    if (o.type === 'physical' && tgt.mods.ignorePhys && this.rng() < tgt.mods.ignorePhys) {
      this.addText(tgt.x, tgt.y - 22, 'ATRAVESSOU', '#c8c8ff');
      return 0;
    }
    const srcOk = src && !src.isClone;
    let reactions = [];
    let dotConvert = false, chain = false, blast = false, lavaPool = false;
    const resist = tgt.mods.reactionResist || 0;
    const k = 1 - resist;
    // Estrategista: efeitos das reações mais fortes (durações, saltos, energia; o dano dobrado não muda)
    const rp = 1 + ((srcOk && src.tfx.reaction) || 0) + ((srcOk && src.mods.reactionLv) || 0);
    const T = ELEMENT_TUNING;
    if (o.element && !o.noReact) {
      reactions = reactionsFor(o.element, tgt.statuses);
      for (const r of reactions) {
        this.removeStatus(tgt, r.on);
        switch (r.id) {
          case 'electrocute': amount *= 1 + (T.electrocuteMult - 1) * k; chain = true; break;
          case 'steam':
            this.addStatus(tgt, 'tired', T.tiredDuration * k * rp, null, src);
            this.addStatus(tgt, 'blinded', T.steamBlind * k * rp, { quiet: true }, src);
            break;
          case 'magma': dotConvert = true; lavaPool = true; break;
          case 'petrify': this.addStatus(tgt, 'petrified', T.petrifyDuration * k * rp, { shatter: true }, src); break;
          case 'overload': {
            this.addStatus(tgt, 'silenced', T.silenceDuration * k * rp, null, src);
            tgt.energy = Math.max(0, tgt.energy - T.overloadDrain * rp);
            blast = true;
            break;
          }
          case 'fracture': this.addStatus(tgt, 'armorBreak', T.armorBreakDuration * k * rp, null, src); break;
          case 'shortCircuit': this.addStatus(tgt, 'stunned', T.shortCircuitStun * k * rp, null, src); break;
          case 'quagmire':
            this.addStatus(tgt, 'rooted', T.quagmireRoot * k * rp, null, src);
            this.addStatus(tgt, 'slowed', T.quagmireSlow * k * rp, { quiet: true }, src);
            break;
          case 'grounding': {
            const e = Math.min(tgt.energy, T.groundingEnergy * rp);
            tgt.energy -= e;
            if (srcOk && this.alive(src)) src.energy = Math.min(src.energyMax, src.energy + e);
            break;
          }
        }
        this.stats.reactions[r.id] = (this.stats.reactions[r.id] || 0) + 1;
        if (srcOk) {
          src.stats.reactions++;
          if (src.mods.reactionEnergy) src.energy = Math.min(src.energyMax, src.energy + src.mods.reactionEnergy);
        }
        this.addText(tgt.x, tgt.y - 34, r.name.toUpperCase() + '!', ELEMENTS[o.element].light, true);
        this.addFx({ type: 'reaction', rid: r.id, src: srcOk ? src : null, tgt, x: tgt.x, y: tgt.y - 6, color: ELEMENTS[o.element].color, color2: ELEMENTS[ELEMENT_IDS.find((e) => ELEMENTS[e].status === r.on)].color, dur: 0.5 });
        this.addLog(`Reação ${r.name}${src ? ' de ' + src.name : ''} em ${tgt.name}!`, 'reaction', src ? src.side : null);
      }
    }
    if (!this.alive(tgt)) return 0;
    const flat = o.dot || o.raw;
    // Petrificado: o golpe estilhaça a pedra (+50%) e acaba com ela
    if (!flat && !o.guardHit) {
      const pet = this.hasStatus(tgt, 'petrified');
      if (pet && pet.shatter && pet.t > 0.05) {
        amount *= 1 + T.petrifyShatter;
        this.removeStatus(tgt, 'petrified');
        this.addText(tgt.x, tgt.y - 30, 'ESTILHAÇOU!', '#e8e2cf', true);
        this.spawnParticles(tgt.x, tgt.y, '#a8a29a', 12);
      }
    }
    // carapaça do chefe: corta o dano, a não ser que ele esteja com a Defesa Reduzida (só isso abre)
    if (tgt.boss && tgt.boss.shell > 0 && !flat && !this.hasStatus(tgt, 'armorBreak')) amount *= 1 - tgt.boss.shell;
    // forma etérea do chefe: o dano físico quase não entra (o elemental entra inteiro)
    if (tgt.boss && tgt.boss.ethereal > 0 && !flat && o.type === 'physical') amount *= 1 - tgt.boss.ethereal;
    if (!flat) {
      if (o.type === 'physical') amount *= 1 - this.defense(tgt) * (1 - (o.armorPen || 0));
      else if (o.type === 'elemental') amount *= 1 - this.edefense(tgt) * (1 - (o.armorPen || 0));
      amount *= this.dmgDealtMult(src, tgt) * this.dmgTakenMult(tgt) * this.overtimeMult();
      // redução de dano fixa (v0.18; Couraça, Placas Quitinosas...): tira um tanto de cada golpe (cresce com o nível, como
      // a vida). Quem bate muitas vezes e fraco (assassino de velocidade de ataque) sente mais. Nunca mais que 75% do golpe.
      if (tgt.mods.flatReduce && (o.type === 'physical' || o.type === 'elemental')) amount = Math.max(amount * 0.25, amount - tgt.mods.flatReduce * levelHpScale(tgt.level));
    } else if (o.dot && srcOk && src !== tgt) amount *= this.levelGap(src, tgt);   // dano ao longo do tempo: só a diferença de nível
    if (dotConvert) {
      // "recebe o dobro de dano, porém ao longo de 4 segundos"
      const total = amount * (1 + (2 - 1) * k);
      const dur = T.magmaDuration;
      const ex = this.hasStatus(tgt, 'burning');
      const prevLeft = ex ? Math.max(0, ex.dps * ex.dur - (ex.done || 0)) : 0;
      this.addStatus(tgt, 'burning', dur, { dps: (total + prevLeft) / dur, src });
      if (lavaPool && srcOk) {
        const z = this.makeZone({ type: 'ability', x: tgt.x, y: tgt.y + 2, r: 18, duration: T.magmaPool, owner: src, ab: null, element: 'fire' });
        z.power = 3 * dmgMult(this.elemPower(src));
        z.small = true;
        this.zones.push(z);
      }
      amount = 0;
    }
    // Guarda: parte do dano vai para o tanque ou para quem protege
    if (amount > 0 && !o.dot && !o.noGuard) amount = this.redirectGuard(src, tgt, amount);
    if (amount > 0 && tgt.shield > 0 && !o.pierce) {   // (o.pierce: atravessa escudos, como a Nevasca da Couraça de Gelo)
      // (v0.32) a Verdade não atravessa escudos: contra o dano dela, cada ponto de escudo segura chaos.shield pontos
      const sm = src && src.boss && src.boss.chaos ? src.boss.chaos.shield : 1;
      const ab = Math.min(tgt.shield * sm, amount);
      tgt.shield -= ab / sm;
      amount -= ab;
      if (ab >= 1) this.addText(tgt.x + 8, tgt.y - 18, '(' + Math.round(ab) + ')', '#9fd8ff');
    }
    const hpBefore = tgt.hp;
    if (o.element === 'fire' && amount > 0 && this.zones.length) {
      for (const z of this.zones) if (z.type === 'oil' && !z.done && this.zoneContains(z, tgt.x, tgt.y)) this.igniteOil(z);
    }
    if (amount > 0) {
      tgt.hp -= amount;
      tgt.stats.dmgTaken += amount;
      // Escamas Reativas: ao levar um golpe, ganha um escudo (com recarga)
      if (!o.dot && tgt.mods.hitShield && tgt.hp > 0 && this.time >= (tgt.hitShieldT || 0)) {
        tgt.hitShieldT = this.time + (tgt.mods.hitShieldCd || 5);
        this.addShield(tgt, tgt.pctHp * tgt.mods.hitShield * this.healPower(tgt), 4, tgt);
        if (!this.headless) this.addFx({ type: 'shieldForm', f: tgt, dur: 0.5 });
      }
      if (o.guardHit) tgt.stats.guarded += amount;
      if (srcOk && src !== tgt) { src.stats.dmgDealt += amount; if (o.dot) src.stats.dotDealt += amount; }
      tgt.anim.hit = 0.15;
      const col = o.color || (o.crit ? '#ffe066' : o.element ? ELEMENTS[o.element].light : '#ffffff');
      const shown = Math.max(1, Math.round(amount));
      if (!o.dot || shown >= 2) this.addText(tgt.x + (vrand() - 0.5) * 10, tgt.y - 20, String(shown) + (o.crit ? '!' : ''), col, !!o.crit);
      if (o.crit) this.shake = Math.max(this.shake, 2);
    }
    if (srcOk && src !== tgt) { tgt.lastAttacker = src; tgt.lastHitT = this.time; }
    // marca elemental (se o golpe não foi consumido por uma reação)
    if (o.element && !reactions.length && !o.noMark) {
      const st = ELEMENTS[o.element].status;
      if (st) this.addStatus(tgt, st, T.markDuration * ((srcOk && src.mods.statusDurMult) || 1) * (o.markMult || 1));
    }
    // Eletrocutar: a descarga salta para outros inimigos Molhados; Sobrecarga: explosão ao redor
    if ((chain || blast) && amount > 0) {
      for (const e of this.fighters) {
        if (e === tgt || e.side !== tgt.side || e.isClone || !this.alive(e)) continue;
        if (chain && this.hasStatus(e, 'wet') && dist2(e.x, e.y, tgt.x, tgt.y) < T.chainRadius * T.chainRadius) {
          this.removeStatus(e, 'wet');
          this.addFx({ type: 'zap', x1: tgt.x, y1: tgt.y - 6, x2: e.x, y2: e.y - 6, color: ELEMENTS.electric.color, dur: 0.3 });
          this.dealDamage(src, e, amount * T.electrocuteChain * rp, { type: 'true', raw: true, noReact: true, noMark: true, color: ELEMENTS.electric.light });
        } else if (blast && dist2(e.x, e.y, tgt.x, tgt.y) < T.overloadRadius * T.overloadRadius) {
          this.dealDamage(src, e, amount * T.overloadBlast * rp, { type: 'true', raw: true, noReact: true, noMark: true, color: ELEMENTS.fire.light });
        }
      }
      if (blast) this.addFx({ type: 'explosion', x: tgt.x, y: tgt.y, r: T.overloadRadius, dur: 0.4 });
    }
    // Espinhos
    const thorns = (tgt.mods.thorns || 0) + (tgt.boss ? tgt.boss.thorns : 0);
    if (o.melee && thorns && srcOk && this.alive(src) && amount > 0 && src.side !== tgt.side) {
      this.dealDamage(tgt, src, amount * thorns, { type: 'true', raw: true, color: '#c9a86b', noGuard: true });
    }
    // Corpo Tóxico: quem golpeia corpo a corpo leva veneno
    if (o.melee && tgt.mods.toxic && srcOk && this.alive(src) && amount > 0 && src.side !== tgt.side) this.addPoison(tgt, src, tgt.mods.toxic);
    const fell = tgt.hp <= 0.001;
    if (fell) {
      // Resiliente: uma vez por luta, o golpe fatal o deixa com 1 de vida
      if (tgt.tfx && tgt.tfx.lastStand && !tgt.lastStandUsed) {
        tgt.lastStandUsed = true;
        tgt.hp = 1;
        this.addStatus(tgt, 'phased', 0.5);
        this.addText(tgt.x, tgt.y - 32, 'RESISTIU!', '#9be15d', true);
        this.addLog(`${tgt.name} se recusou a cair!`, 'sys', tgt.side);
      } else this.knockOut(tgt, src);
    } else if (hpBefore >= tgt.maxHp * RESCUE_BELOW && tgt.hp < tgt.maxHp * RESCUE_BELOW && !tgt.isClone) {
      // Coração Generoso: aliado em perigo recebe uma cura na hora
      for (const a of this.fighters) {
        if (a === tgt || a.side !== tgt.side || a.isClone || !this.alive(a) || !a.mods.rescueHeal || a.rescueCd > 0) continue;
        a.rescueCd = a.mods.rescueCd || 10;
        this.heal(a, tgt, tgt.pctHp * a.mods.rescueHeal, { ability: true });
        this.addFx({ type: 'link', a, b: tgt, dur: 0.5, color: '#6dff8b' });
        break;
      }
    }
    if (!fell && hpBefore >= tgt.maxHp * 0.3 && tgt.hp < tgt.maxHp * 0.3) {
      // Cuidador: aliado em perigo -> energia
      for (const a of this.alliesOf(tgt, true)) {
        if (a.tfx.careEnergy && a.careCd <= 0) {
          a.careCd = 8;
          a.energy = Math.min(a.energyMax, a.energy + a.tfx.careEnergy);
          this.addText(a.x, a.y - 26, '+' + Math.round(a.tfx.careEnergy) + ' EN', '#6dff8b');
        }
      }
    }
    return amount;
  }

  // quanto do dano dos aliados ao lado este lutador segura (Guardião e Protetor)
  guardOf(a) { return (a.mods.guard || 0) + (a.tfx.guard || 0); }
  // Guarda: Guardião (passiva), Protetor (traço) ao lado, ou a habilidade Proteger
  redirectGuard(src, tgt, amount) {
    let share = 0;
    const list = [];
    const gs = this.hasStatus(tgt, 'guarded');
    if (gs && gs.src && gs.src !== tgt && this.alive(gs.src) && !this.hasStatus(gs.src, 'cocooned')) list.push([gs.src, gs.share || 0.6]);
    for (const a of this.fighters) {
      if (a === tgt || a.side !== tgt.side || a.isClone || a.boss || !this.alive(a) || this.hasStatus(a, 'cocooned')) continue;
      const g = this.guardOf(a);
      if (g <= 0 || dist2(a.x, a.y, tgt.x, tgt.y) > GUARD_RANGE * GUARD_RANGE) continue;
      if (list.some((x) => x[0] === a)) continue;
      list.push([a, g]);
    }
    if (!list.length) return amount;
    let left = amount;
    for (const [g, sh] of list) {
      const part = amount * Math.min(sh, GUARD_MAX - share);
      if (part <= 0) break;
      share += part / amount;
      left -= part;
      this.dealDamage(src, g, part * GUARD_TAKEN, { type: 'true', raw: true, noGuard: true, color: '#ffd43b', guardHit: true });
    }
    return left;
  }

  heal(src, tgt, amount, o = {}) {
    if (!this.alive(tgt) || tgt.isClone) return 0;
    if (!o.mech) {
      if (o.ability) amount *= this.healPower(src);
      amount *= this.healTakenMult(tgt);
      // chefe recebe metade da cura (a vida dele é multiplicada, e ele não pode virar uma parede);
      // sangrando ou queimando, só um quarto. A regeneração do comportamento "regen" é à parte (o.mech).
      if (tgt.boss) {
        amount *= 0.5;
        if (this.hasStatus(tgt, 'bleeding') || this.hasStatus(tgt, 'burning')) amount *= 0.5;
      }
    }
    const real = Math.min(amount, tgt.maxHp - tgt.hp);
    if (real <= 0) return 0;
    tgt.hp += real;
    if (src && !src.isClone) src.stats.healed += real;
    if (!o.silent && real >= 1) this.addText(tgt.x, tgt.y - 22, '+' + Math.round(real) + (o.crit ? '!' : ''), '#6dff8b', !!o.crit);
    return real;
  }

  addShield(tgt, amount, dur, src) {
    if (!this.alive(tgt)) return;
    // (estatística: o quanto o escudo cresceu, para quem deu)
    if (src && !src.isClone && amount > tgt.shield) src.stats.shieldGiven += amount - tgt.shield;
    tgt.shield = Math.max(tgt.shield, amount);
    tgt.shieldT = Math.max(tgt.shieldT, dur);
  }

  knockOut(tgt, src) {
    if (tgt.ko) return;
    tgt.ko = true;
    tgt.hp = 0;
    tgt.cast = null;
    tgt.action = null;
    tgt.dodge = null;
    const plague = this.hasStatus(tgt, 'plague');
    tgt.statuses = [];
    tgt.shield = 0;
    tgt.kx *= 0.3; tgt.ky *= 0.3;
    if (plague) this.spreadPlague(tgt, plague);
    if (tgt.prop.carrying) {
      const p = tgt.prop.carrying;
      p.carriedBy = null;
      tgt.prop.carrying = null;
      p.x = tgt.x; p.y = tgt.y + 4;
    }
    tgt.prop.goal = null; tgt.prop.interacting = null;
    // (v0.32) o eco chamado pelo Canto dos Ecos se desfaz quando quem o chamou cai
    const minion = tgt.boss && tgt.boss.minion;
    if (minion) {
      tgt.boss.minion = null;
      if (this.alive(minion)) { this.addText(minion.x, minion.y - 34, 'O ECO SE DESFEZ', '#bfe8ff', true); this.spawnParticles(minion.x, minion.y, '#bfe8ff', 16); }
      minion.ko = true; minion.hp = 0; minion.dead = true;
    }
    this.stats.kos++;
    const srcOk = src && !src.isClone && src !== tgt;
    if (srcOk) src.stats.kos++;
    // Vingativo: quem derrubou um aliado vira o alvo dele
    if (srcOk && src.side !== tgt.side) this.grudge[tgt.side] = src;
    this.addText(tgt.x, tgt.y - 30, 'NOCAUTE!', '#ff5d5d', true);
    this.addLog(`${tgt.name} foi nocauteado!`, 'ko', tgt.side);
    this.shake = Math.max(this.shake, 5);
    this.spawnParticles(tgt.x, tgt.y, '#ffffff', 14);
    // clones somem
    for (const c of this.fighters) if (c.isClone && c.cloneOf === tgt) this.popClone(c);
    // Predador: nocautear recupera vida e energia
    if (srcOk && this.alive(src) && src.mods.koHeal) {
      this.heal(src, src, src.pctHp * src.mods.koHeal);
      src.energy = Math.min(src.energyMax, src.energy + (src.mods.koEnergy || 0));
    }
    if (tgt.pack && tgt.pack.lead) {
      this.addText(tgt.x, tgt.y - 44, 'O BANDO PERDEU O LÍDER!', '#ffcc4d', true);
      this.addLog('O bando perdeu o líder e ficou abalado!', 'sys', tgt.side);
      for (const a of this.alliesOf(tgt, false)) if (a.pack) this.addStatus(a, 'weakened', PACK.moraleDur, { quiet: true });
    }
    for (const a of this.alliesOf(tgt, false)) {
      // Apaixonados: o parceiro se enfurece
      if (this.bondOf(tgt, a) === 'lovers') {
        this.addStatus(a, 'enraged', 9999);
        this.addText(a.x, a.y - 34, 'ENFURECIDO!', '#ff3b3b', true);
        this.addLog(`${a.name} ficou Enfurecido ao ver ${tgt.name} cair!`, 'rage', a.side);
      }
      // Vingativo: +dano e velocidade por 10 s
      if (a.tfx.avenge) {
        this.addStatus(a, 'avenging', 10);
        this.addText(a.x, a.y - 30, 'VINGANÇA!', '#c0304a');
      }
    }
    for (const e of this.fighters) if (e.target === tgt) e.target = null;
  }

  revive(tgt, frac) {
    tgt.ko = false;
    tgt.hp = tgt.maxHp * frac;
    tgt.statuses = [];
    tgt.energy = 0;
    tgt.cast = null; tgt.action = null;
    this.addText(tgt.x, tgt.y - 30, 'REVIVIDO!', '#6dff8b', true);
  }

  // -----------------------------------------------------------
  // Ações de movimento especiais
  // -----------------------------------------------------------
  endAction(f, interrupted) {
    const a = f.action;
    if (!a) return;
    f.action = null;
    f.z = 0;
    if (a.type === 'leap' && a.aoe) this.aoes = this.aoes.filter((x) => x !== a.aoe);
    if (interrupted && a.type === 'dive') this.addFx({ type: 'splash', x: f.x, y: f.y, dur: 0.4 });
  }

  updateAction(f, dt) {
    const a = f.action;
    a.t += dt;
    switch (a.type) {
      case 'dash': {
        const t = a.tgt;
        if (!this.targetable(t)) { this.endAction(f); break; }
        const dx = t.x - f.x, dy = t.y - f.y, l = dhypot(dx, dy) || 1;
        f.x += dx / l * a.speed * dt; f.y += dy / l * a.speed * dt;
        this.faceTo(f, t.x);
        if (this.time % 0.05 < dt) this.spawnParticles(f.x, f.y + f.radius * 0.6, '#d8c8a8', 1);
        if (this.edgeDist(f, t) <= 4) {
          this.fxMelee(f, t, a.ab);
          this.applyAbilityHit(f, t, a.ab, Object.assign({ melee: true, fromX: f.x - dx / l * 10, fromY: f.y - dy / l * 10 }, a.o));
          this.endAction(f);
        } else if (a.t >= a.max) {
          this.addText(f.x, f.y - 24, 'ERROU', '#9aa7b8');
          this.endAction(f);
        }
        this.collide(f);
        break;
      }
      case 'leap': {
        const k = clamp(a.t / a.dur, 0, 1);
        f.x = lerp(a.fx, a.tx, k); f.y = lerp(a.fy, a.ty, k);
        f.z = dsin(k * Math.PI) * 28;
        if (k >= 1) {
          f.z = 0;
          this.aoes = this.aoes.filter((x) => x !== a.aoe);
          this.addFx({ type: 'ring', x: f.x, y: f.y, r: a.ab.radius + f.radius, color: '#d8c8a8', dur: 0.4, vfx: 'quake' });
          this.shake = Math.max(this.shake, 4);
          this.spawnParticles(f.x, f.y, '#c9b28a', 12);
          f.action = null;
          for (const e of this.enemiesOf(f, true)) {
            if (dist(e.x, e.y, f.x, f.y) <= a.ab.radius + e.radius) this.applyAbilityHit(f, e, a.ab, Object.assign({ fromX: f.x, fromY: f.y, area: true }, a.o));
          }
          this.collide(f);
        }
        break;
      }
      case 'dive': {
        const t = a.tgt;
        if (this.targetable(t)) {
          const dx = t.x - f.x, dy = t.y - f.y, l = dhypot(dx, dy);
          const sp = this.moveSpeed(f) * 1.8;
          if (l > 2) { f.x += dx / l * Math.min(l, sp * dt); f.y += dy / l * Math.min(l, sp * dt); }
        }
        if (a.t >= a.dur) {
          f.action = null;
          this.addFx({ type: 'splash', x: f.x, y: f.y, dur: 0.5 });
          this.addFx({ type: 'ring', x: f.x, y: f.y, r: a.ab.radius + f.radius, color: '#a9dcff', dur: 0.35 });
          for (const e of this.enemiesOf(f, true)) {
            if (dist(e.x, e.y, f.x, f.y) <= a.ab.radius + e.radius + f.radius * 0.5) this.applyAbilityHit(f, e, a.ab, Object.assign({ fromX: f.x, fromY: f.y + 20 }, a.o));
          }
          this.collide(f);
        }
        break;
      }
      case 'swoop': {
        if (a.phase === 'out') {
          const t = a.tgt;
          const tx = this.alive(t) ? t.x : f.x, ty = this.alive(t) ? t.y : f.y;
          const dx = tx - f.x, dy = ty - f.y, l = dhypot(dx, dy) || 1;
          f.x += dx / l * a.speed * dt; f.y += dy / l * a.speed * dt;
          f.z = 10;
          this.faceTo(f, tx);
          if (!a.hit && this.alive(t) && dist(f.x, f.y, t.x, t.y) < f.radius + t.radius + 3) {
            a.hit = true;
            this.fxMelee(f, t, a.ab);
            f.action = null; // precisa estar "no chão" para o golpe acertar corretamente
            this.applyAbilityHit(f, t, a.ab, Object.assign({ melee: true, fromX: f.x - dx / l * 10, fromY: f.y - dy / l * 10 }, a.o));
            f.action = a;
            a.phase = 'back';
          }
          if (a.t > 0.7 || !this.alive(t)) a.phase = 'back';
        } else {
          const dx = a.fx - f.x, dy = a.fy - f.y, l = dhypot(dx, dy);
          if (l < 6 || a.t > 1.6) { f.z = 0; f.action = null; this.collide(f); break; }
          f.x += dx / l * a.speed * 0.8 * dt; f.y += dy / l * a.speed * 0.8 * dt;
          this.faceTo(f, a.fx);
        }
        break;
      }
      case 'spin': {
        const t = f.target && this.targetable(f.target) ? f.target : null;
        if (t) {
          const dx = t.x - f.x, dy = t.y - f.y, l = dhypot(dx, dy) || 1;
          if (this.edgeDist(f, t) > 2) { f.x += dx / l * this.moveSpeed(f) * 0.8 * dt; f.y += dy / l * this.moveSpeed(f) * 0.8 * dt; }
        }
        a.tick -= dt;
        if (a.tick <= 0) {
          a.tick = a.ab.tick || 0.3;
          this.addFx({ type: 'ring', x: f.x, y: f.y, r: a.ab.radius + f.radius, color: '#ffffff', dur: 0.2, vfx: 'swipe' });
          for (const e of this.enemiesOf(f, true)) {
            if (this.edgeDist(f, e) <= a.ab.radius + (a.ab.pullIn ? 14 : 0)) {
              if (a.ab.pullIn && !e.isClone && !e.boss && !e.mods.noGrab && !this.hasStatus(e, 'fortified')) {
                const dx = f.x - e.x, dy = f.y - e.y, l = dhypot(dx, dy) || 1;
                e.kx += dx / l * a.ab.pullIn * 2; e.ky += dy / l * a.ab.pullIn * 2;
              }
              if (this.edgeDist(f, e) <= a.ab.radius) this.applyAbilityHit(f, e, a.ab, Object.assign({ fromX: f.x, fromY: f.y, melee: true }, a.o));
            }
          }
        }
        f.facing = Math.floor(a.t * 8) % 2 ? 1 : -1;
        if (a.t >= a.dur) f.action = null;
        this.collide(f);
        break;
      }
      case 'flurry': {
        const t = a.tgt;
        if (!this.targetable(t) || a.t > 1.4) { f.action = null; break; }
        if (this.edgeDist(f, t) > (a.ab.range || 14) + 2) {
          const dx = t.x - f.x, dy = t.y - f.y, l = dhypot(dx, dy) || 1;
          f.x += dx / l * this.moveSpeed(f) * 1.2 * dt; f.y += dy / l * this.moveSpeed(f) * 1.2 * dt;
        } else {
          a.next -= dt;
          if (a.next <= 0) {
            a.next = a.ab.interval || 0.12;
            a.n--;
            const dx = t.x - f.x, dy = t.y - f.y, l = dhypot(dx, dy) || 1;
            f.anim.attack = 0.1; f.anim.attackDx = dx / l; f.anim.attackDy = dy / l;
            this.meleeHit(f, t, a.ab, Object.assign({}, a.o));
            if (a.n <= 0) f.action = null;
          }
        }
        this.faceTo(f, t.x);
        this.collide(f);
        break;
      }
      case 'channel': {
        // gira devagar atrás do alvo; a cada pulso fere quem está no cone e, a cada dois, marca o chão
        const t = this.targetable(a.tgt) ? a.tgt : f.target && this.targetable(f.target) ? f.target : null;
        if (t) {
          const want = datan2(t.y - f.y, t.x - f.x);
          a.ang += clamp(normAngle(want - a.ang), -2.4 * dt, 2.4 * dt);
          this.faceTo(f, t.x);
        }
        a.tick -= dt;
        if (a.tick <= 0) {
          a.tick += a.ab.tick || 0.2;
          a.n++;
          const ab = a.ab, half = (ab.angle || 50) * Math.PI / 360, R = ab.range + f.radius;
          this.addFx({ type: 'cone', ab: ab.id, x: f.x, y: f.y - 6, ang: a.ang, half, r: R, color: this.abColor(f, ab), dur: 0.22, vfx: ab.vfx });
          for (const e of this.enemiesOf(f, true)) {
            const ex = e.x - f.x, ey = e.y - f.y;
            const d = dhypot(ex, ey) - e.radius;
            if (d > R) continue;
            const da = Math.abs(normAngle(datan2(ey, ex) - a.ang));
            if (da <= half + datan2(e.radius, Math.max(1, d))) this.applyAbilityHit(f, e, ab, Object.assign({ fromX: f.x, fromY: f.y, area: true }, a.o));
          }
          if (ab.ground && a.n % 2 === 1 && this.alive(f)) {
            const g = ab.ground, dd = R * (0.4 + 0.35 * ((a.n >> 1) % 2));
            this.leaveGround(f, f.x + dcos(a.ang) * dd, f.y + dsin(a.ang) * dd, g.r, g.dur, g.power);
          }
        }
        if (a.t >= a.dur || !this.alive(f)) f.action = null;
        this.physics(f, dt, false);
        break;
      }
      case 'retreat': {
        f.x += a.dx * a.speed * dt; f.y += a.dy * a.speed * dt;
        f.z = dsin(clamp(a.t / a.dur, 0, 1) * Math.PI) * 8;
        if (a.t >= a.dur) { f.action = null; f.z = 0; }
        this.collide(f);
        break;
      }
      case 'pulled': {
        const k = clamp(a.t / a.dur, 0, 1);
        f.x = lerp(a.fx, a.tx, k); f.y = lerp(a.fy, a.ty, k);
        if (k >= 1) { f.action = null; this.collide(f); }
        break;
      }
      case 'thrown': {
        const k = clamp(a.t / a.dur, 0, 1);
        const nx = lerp(a.fx, a.tx, k), ny = lerp(a.fy, a.ty, k);
        // colisão com objetos sólidos no caminho => impacto
        let blocked = null;
        for (const p of this.props) {
          if (!p.solid || p.gone || p.carriedBy) continue;
          if (dist(nx, ny, p.x, p.y) < f.radius + p.radius - 2) { blocked = p; break; }
        }
        const B = ARENA;
        const outX = nx < B.x0 + f.radius || nx > B.x1 - f.radius, outY = ny < B.y0 + f.radius * 0.5 || ny > B.y1 - f.radius * 0.3;
        f.x = clamp(nx, B.x0 + f.radius, B.x1 - f.radius);
        f.y = clamp(ny, B.y0 + f.radius * 0.5, B.y1 - f.radius * 0.3);
        f.z = dsin(k * Math.PI) * 22;
        if (blocked || outX || outY || k >= 1) {
          f.action = null;
          f.z = 0;
          const by = a.by;
          const slamHit = !!(blocked || outX || outY);
          this.shake = Math.max(this.shake, slamHit ? 5 : 3);
          this.spawnParticles(f.x, f.y, '#c9b28a', 10);
          if (this.alive(by)) {
            this.applyAbilityHit(by, f, a.ab, Object.assign({ fromX: a.fx, fromY: a.fy, noCrit: true }, a.o));
            if (this.alive(f) && slamHit) {
              this.dealDamage(by, f, a.ab.power * dmgMult(this.strPower(by)) * 0.6, { type: 'physical' });
              if (this.alive(f)) this.addStatus(f, 'stunned', a.crit ? 0.8 : 0.6, null, by);
              this.addText(f.x, f.y - 30, 'ARREMESSADO!', '#ffffff', true);
              if (blocked) this.damageProp(blocked, 25, by);
            } else if (this.alive(f) && a.crit) this.addStatus(f, 'stunned', 0.8, null, by);
          }
          this.collide(f);
        }
        break;
      }
      default:
        f.action = null;
    }
  }

  grabThrow(f, t, ab, o) {
    if (!this.targetable(t) || this.edgeDist(f, t) > (ab.range || 16) + 8) {
      this.addText(t.x, t.y - 20, 'ERROU', '#9aa7b8');
      return;
    }
    // Força define a efetividade do arremesso; Peso a dificuldade de ser arremessado
    const d = clamp(THROW.base * Math.sqrt(this.strPower(f) / KNOCK.strRef) / Math.sqrt(Math.max(1, t.base.weight) / KNOCK.weightRef), 0, THROW.max);
    if (d < THROW.min || t.boss || this.hasStatus(t, 'fortified') || t.mods.noGrab) {
      this.addText(t.x, t.y - 26, t.mods.noGrab ? 'ESCORREGOU!' : 'PESADO DEMAIS!', '#ffb84d');
      this.applyAbilityHit(f, t, Object.assign({}, ab, { power: ab.power * 0.5 }), Object.assign({ melee: true }, o));
      return;
    }
    // mira em um obstáculo próximo para causar impacto; senão, para longe
    let dirX = t.x - f.x, dirY = t.y - f.y;
    let l = dhypot(dirX, dirY) || 1;
    dirX /= l; dirY /= l;
    let bestP = null, bestD = d + 30;
    for (const p of this.props) {
      if (!p.solid || p.gone || p.carriedBy) continue;
      const pd = dist(t.x, t.y, p.x, p.y);
      if (pd < bestD && pd > 10) { bestD = pd; bestP = p; }
    }
    if (bestP) { dirX = bestP.x - t.x; dirY = bestP.y - t.y; l = dhypot(dirX, dirY) || 1; dirX /= l; dirY /= l; }
    const isCrit = this.rng() < this.critChance(f, t);
    if (isCrit) { f.stats.crits++; this.stats.crits++; }
    if (t.cast) this.interruptCast(t, null, f);
    t.prop.interacting = null;
    t.dodge = null;
    t.action = { type: 'thrown', fx: t.x, fy: t.y, tx: t.x + dirX * d, ty: t.y + dirY * d, t: 0, dur: 0.3 + d / 450, by: f, ab, o, crit: isCrit };
    this.fxMelee(f, t, ab);
    this.addText(t.x, t.y - 26, 'AGARRADO!', '#ffffff');
  }

  // Gancho: puxa o alvo até quem lançou
  hookPull(f, t) {
    if (!this.alive(t) || !this.alive(f)) return;
    if (t.boss || t.mods.noGrab || this.hasStatus(t, 'fortified') || this.hasStatus(t, 'petrified') || t.action) {
      this.addText(t.x, t.y - 26, t.mods.noGrab ? 'ESCORREGOU!' : 'NÃO SE MEXEU!', '#ffb84d');
      return;
    }
    const dx = t.x - f.x, dy = t.y - f.y, l = dhypot(dx, dy) || 1;
    const stop = f.radius + t.radius + 4;
    if (l <= stop + 4) return;
    if (t.cast) this.interruptCast(t, null, f);
    t.prop.interacting = null;
    t.dodge = null;
    t.action = { type: 'pulled', fx: t.x, fy: t.y, tx: f.x + dx / l * stop, ty: f.y + dy / l * stop, t: 0, dur: clamp(l / 500, 0.15, 0.4) };
    this.addFx({ type: 'chainLine', a: f, b: t, dur: t.action.dur + 0.05 });
    this.addText(t.x, t.y - 26, 'PUXADO!', '#e8e2cf');
  }

  // Duplicata: 2 ilusões que confundem os inimigos
  makeClones(f, ab) {
    this.addFx({ type: 'flash', ab: ab.id, x: f.x, y: f.y, dur: 0.4 });
    const offs = [[-28, -6], [28, 6]];
    const clones = [];
    for (const [ox, oy] of offs) {
      const c = Object.assign({}, f, {
        id: this.nextId++, isClone: true, cloneOf: f, dead: false,
        x: clamp(f.x + ox, ARENA.x0 + f.radius, ARENA.x1 - f.radius), y: clamp(f.y + oy, ARENA.y0 + f.radius, ARENA.y1 - f.radius),
        hp: 1, maxHp: 1, statuses: [], cast: null, action: null, shield: 0, kx: 0, ky: 0, vx: 0, vy: 0, dodge: null,
        prop: { goal: null, cd: 99, carrying: null, interacting: null },
        anim: { hit: 0, attack: 0, attackDx: 0, attackDy: 0, bob: this.rng() * 10, castGlow: 0 },
        expire: this.time + (ab.duration || 5), basicCd: 0.5 + this.rng() * 0.5, stats: f.stats,
      });
      clones.push(c);
      this.fighters.push(c);
    }
    // o original também se reposiciona
    const a = this.rng() * Math.PI * 2;
    f.x = clamp(f.x + dcos(a) * 18, ARENA.x0 + f.radius, ARENA.x1 - f.radius);
    f.y = clamp(f.y + dsin(a) * 12, ARENA.y0 + f.radius, ARENA.y1 - f.radius);
    for (const e of this.fighters) {
      if (e.side !== f.side && e.target === f && this.rng() < 0.5) e.target = this.rng.pick(clones);
    }
  }

  stepClone(c, dt) {
    if (this.time >= c.expire || !this.alive(c.cloneOf)) { this.popClone(c); return; }
    const enemies = this.enemiesOf(c, false);
    let t = c.target && this.targetable(c.target) ? c.target : null;
    if (!t && enemies.length) t = c.target = this.rng.pick(enemies);
    let dvx = 0, dvy = 0;
    const sp = c.base.move * sizeSpeed(c.size);
    if (t) {
      const g = this.rangeGoal(c, t, c.radius + t.radius + 8);
      const dx = g.x - c.x, dy = g.y - c.y, d = dhypot(dx, dy);
      if (d > 4) { dvx = dx / d * sp; dvy = dy / d * sp; }
      c.basicCd -= dt;
      if (c.basicCd <= 0 && this.edgeDist(c, t) < 20) {
        c.basicCd = 1 / Math.max(0.3, c.base.atkSpd);
        c.anim.attack = 0.2; c.anim.attackDx = Math.sign(dx); c.anim.attackDy = Math.sign(dy);
        this.faceTo(c, t.x);
      }
    }
    const k = 1 - dexp(-10 * dt);
    c.vx += (dvx - c.vx) * k; c.vy += (dvy - c.vy) * k;
    if (Math.abs(c.vx) > 4) c.facing = c.vx > 0 ? 1 : -1;
    c.strafeT -= dt;
    if (c.strafeT <= 0) { c.strafe = -c.strafe; c.strafeT = 1 + this.rng() * 2; }
    c.x += (c.vx + c.kx) * dt; c.y += (c.vy + c.ky) * dt;
    c.kx *= dexp(-7 * dt); c.ky *= dexp(-7 * dt);
    c.x = clamp(c.x, ARENA.x0 + c.radius, ARENA.x1 - c.radius);
    c.y = clamp(c.y, ARENA.y0 + c.radius * 0.5, ARENA.y1 - c.radius * 0.3);
  }

  popClone(c) {
    if (c.dead) return;
    c.dead = true;
    this.addFx({ type: 'poof', x: c.x, y: c.y, dur: 0.4 });
    for (const e of this.fighters) if (e.target === c) e.target = null;
  }

  dropTrail(f, dt) {
    const s = this.hasStatus(f, 'trailing');
    s.dropT = (s.dropT || 0) - dt;
    if (s.dropT > 0) return;
    s.dropT = 0.28;
    const ab = s.ab || ABILITIES.elementalTrail;
    const z = this.makeZone({ type: 'ability', x: f.x, y: f.y + 2, r: 11, duration: 2.5, owner: f, ab, element: f.element });
    z.power = (ab.power || 4) * dmgMult(this.elemPower(f));
    z.small = true;
    this.zones.push(z);
  }

  // -----------------------------------------------------------
  // Projéteis e áreas
  // -----------------------------------------------------------
  spawnProjectile(f, ab, tx, ty, o = {}) {
    const sx = o.fromX != null ? o.fromX : f.x, sy = o.fromY != null ? o.fromY : f.y - 6;
    let dx = tx - sx, dy = ty - sy;
    const l = dhypot(dx, dy) || 1;
    dx /= l; dy /= l;
    const speed = o.speed || ab.speed || 240;
    const range = (o.range || ab.range || 150) * (o.isBasic || ab.slot === 'special' ? f.rangeMult : 1) + 30;
    const p = {
      id: this.nextId++, x: sx, y: sy, ox: sx, oy: sy, dx, dy, speed, range, traveled: 0, src: f, side: f.side, ab,
      radius: o.radius || 3, element: ab.dmg === 'elemental' ? f.element : null, isBasic: !!o.isBasic,
      mult: o.mult || 1, joint: !!o.joint, prop: o.prop || null, scaleElem: !!o.scaleElem, vfx: ab.vfx || 'orb', trail: [], groundEvery: o.groundEvery || 0,
      homing: ab.homing ? (o.homingTgt || f.target) : null, pierce: !!ab.pierce, hook: !!o.hook, hits: ab.pierce ? [] : null,
    };
    this.projectiles.push(p);
    // aviso para quem pode esquivar de projéteis lentos
    for (const e of this.enemiesOf(f, false)) {
      const ex = e.x - sx, ey = e.y - sy;
      const along = ex * dx + ey * dy;
      if (along <= 0) continue;
      const perp = Math.abs(ex * dy - ey * dx);
      if (perp < e.radius + p.radius + 6) {
        const tti = along / speed;
        if (tti > 0.28) this.notifyThreat(e, { type: 'proj', ox: sx, oy: sy, dx, dy });
      }
    }
    return p;
  }

  updateProjectiles(dt) {
    const B = ARENA;
    for (const p of this.projectiles) {
      if (p.dead) continue;
      // orbe que persegue o alvo
      if (p.homing) {
        const t = p.homing;
        if (this.targetable(t)) {
          let hx = t.x - p.x, hy = t.y - 6 - p.y;
          const hl = dhypot(hx, hy) || 1;
          hx /= hl; hy /= hl;
          const kk = 1 - dexp(-3.2 * dt);
          let nx = p.dx + (hx - p.dx) * kk, ny = p.dy + (hy - p.dy) * kk;
          const nl = dhypot(nx, ny) || 1;
          p.dx = nx / nl; p.dy = ny / nl;
        } else p.homing = null;
      }
      const step = p.speed * dt;
      p.x += p.dx * step; p.y += p.dy * step;
      p.traveled += step;
      if (p.groundEvery && p.src && p.ab.ground) {
        p.groundT = (p.groundT || 0) + step;
        if (p.groundT >= p.groundEvery) { p.groundT -= p.groundEvery; const g = p.ab.ground; this.leaveGround(p.src, p.x, p.y + 6, g.r, g.dur, g.power); }
      }
      if (!this.headless) { p.trail.push({ x: p.x, y: p.y }); if (p.trail.length > 6) p.trail.shift(); }
      if (p.traveled > p.range || p.x < B.x0 - 20 || p.x > B.x1 + 20 || p.y < B.y0 - 30 || p.y > B.y1 + 20) {
        this.projectileEnd(p, null);
        continue;
      }
      // obstáculos (a Mureta bloqueia tiros sem bloquear a passagem)
      for (const pr of this.props) {
        if ((!pr.solid && !pr.def.shotBlock) || pr.gone || pr.carriedBy) continue;
        if (dist(p.x, p.y, pr.x, pr.y - 4) < pr.radius + p.radius) {
          this.damageProp(pr, p.prop ? 30 : 8, p.src);
          this.projectileEnd(p, pr);
          break;
        }
      }
      if (p.dead) continue;
      for (const e of this.fighters) {
        if (e.side === p.side || !this.targetable(e)) continue;
        if (p.hits && p.hits.includes(e.id)) continue;
        if (dist(p.x, p.y, e.x, e.y - 6) < e.radius + p.radius) {
          if (this.dodging(e) && !p.ab.sure) { this.dodged(e, p.src, 'ESQUIVOU'); if (!p.hits) p.hits = []; p.hits.push(e.id); continue; }
          // Espelho: devolve o projétil
          if (this.hasStatus(e, 'reflecting') && !p.reflected && !e.isClone) {
            p.reflected = true;
            p.side = e.side; p.src = e; p.dx = -p.dx; p.dy = -p.dy; p.traveled = 0; p.homing = null; p.ox = p.x; p.oy = p.y;
            this.addText(e.x, e.y - 26, 'REFLETIU!', '#c9f0ff');
            this.addFx({ type: 'impact', x: p.x, y: p.y, color: '#c9f0ff', dur: 0.25 });
            break;
          }
          if (p.src) {
            const hitOk = this.applyAbilityHit(p.src, e, p.ab, { projectile: true, fromX: p.x - p.dx * 10, fromY: p.y - p.dy * 10, originX: p.ox, originY: p.oy, mult: p.mult, joint: p.joint, isBasic: p.isBasic, scaleElem: p.scaleElem });
            if (hitOk && p.hook) this.hookPull(p.src, e);
          }
          if (!this.headless) this.addFx({ type: 'impact', x: p.x, y: p.y, color: p.element ? ELEMENTS[p.element].color : '#ffffff', dur: 0.25 });
          if (p.pierce) { p.hits.push(e.id); continue; }
          this.projectileEnd(p, null);
          break;
        }
      }
    }
    if (this.projectiles.some((p) => p.dead)) this.projectiles = this.projectiles.filter((p) => !p.dead);
  }

  projectileEnd(p, hitProp) {
    p.dead = true;
    if (p.prop) {
      // objeto arremessado se despedaça
      this.spawnParticles(p.x, p.y, p.prop.type === 'crate' ? '#a0703c' : '#8a8f86', 10);
      if (p.prop.def.explosive) this.explode(p.x, p.y, p.prop.def.explosive, p.src, p.prop.def);
      if (p.prop.def.drop && this.rng() < 0.4) this.addProp(p.prop.def.drop, clamp(p.x, ARENA.x0 + 10, ARENA.x1 - 10), clamp(p.y, ARENA.y0 + 10, ARENA.y1 - 10));
      if (p.prop.def.breakInto) this.envZone(p.prop.def.breakInto.zone, clamp(p.x, ARENA.x0 + 8, ARENA.x1 - 8), clamp(p.y, ARENA.y0 + 8, ARENA.y1 - 8), p.prop.def.breakInto.r, p.prop.def.breakInto.dur);
    }
  }

  damageProp(pr, amount, src, fromX, fromY) {
    if (!pr || pr.gone) return;
    pr.hitFlash = 0.15;
    const def = pr.def;
    if (def.explosive) { this.removeProp(pr); this.explode(pr.x, pr.y, def.explosive, src, def); return; }
    if (def.puff) { this.puffSpores(pr); return; }
    // (Barricada, Sacos de Areia: aguentam um número de golpes)
    if (def.shots) { pr.shots--; if (pr.shots <= 0) this.breakProp(pr, src, fromX, fromY); return; }
    if (!def.hp) return;
    pr.hp -= amount;
    if (pr.hp <= 0) this.breakProp(pr, src, fromX, fromY);
  }
  breakProp(pr, src, fromX, fromY) {
    const def = pr.def;
    this.removeProp(pr);
    this.spawnParticles(pr.x, pr.y, PROP_DEBRIS[pr.type] || '#8a8f86', 12);
    if (def.drop && this.rng() < 0.5) this.addProp(def.drop, pr.x, pr.y);
    if (def.breakInto) {
      this.envZone(def.breakInto.zone, pr.x, pr.y, def.breakInto.r, def.breakInto.dur);
      this.addLog(capitalize(def.label) + ' se quebrou!', 'prop', null);
    }
    if (def.topple) this.topple(pr, src, fromX, fromY);
  }

  // Explosão (Rocha Vulcânica, Barril de Pólvora, Cristal Instável): atinge todos ao redor e os
  // outros objetos na área (reação em cadeia); a de fogo deixa chamas e incendeia o óleo
  explode(x, y, ex, src, def) {
    const el = ex.element || 'fire';
    this.addFx({ type: 'explosion', x, y, r: ex.radius, dur: 0.5, color: el === 'fire' ? null : ELEMENTS[el].color });
    this.shake = Math.max(this.shake, 6);
    this.spawnParticles(x, y, el === 'fire' ? '#ff8a3d' : ELEMENTS[el].light, 18);
    this.addLog(capitalize(def ? def.label : 'uma Rocha Vulcânica') + ' explodiu!', 'prop', null);
    for (const f of this.fighters) {
      if (!this.targetable(f) || f.isClone) continue;
      const d = dist(f.x, f.y, x, y);
      if (d > ex.radius + f.radius) continue;
      const amt = ex.power * dmgMult(this.envStat);
      this.dealDamage(src && src.side !== f.side ? src : null, f, amt, { type: 'elemental', element: el });
      if (this.alive(f)) this.knockback(null, f, 80, x, y);
      if (ex.stun && this.alive(f)) this.addStatus(f, 'stunned', ex.stun, { quiet: true });
    }
    if (el === 'fire') for (const z of this.zones) if (z.type === 'oil' && !z.done && dist(z.x, z.y, x, y) < z.r + ex.radius) this.igniteOil(z);
    if (ex.flames) this.envZone('flames', x, y, ex.flames, 5);
    for (const p of this.props.slice()) {
      if (p.gone || p.carriedBy || p.lifted || !BREAKABLE(p.def)) continue;
      if (dist2(p.x, p.y, x, y) < (ex.radius + p.radius) * (ex.radius + p.radius)) this.damageProp(p, 40, src, x, y);
    }
  }
  // golpes em área também atingem os objetos que reagem (explodem, quebram em áreas, desabam...)
  hitPropsInArea(x, y, r, amount, src) {
    if (!this.props.length) return;
    for (const p of this.props.slice()) {
      if (p.gone || p.carriedBy || p.lifted || !BREAKABLE(p.def)) continue;
      if (dist2(p.x, p.y, x, y) < (r + p.radius) * (r + p.radius)) this.damageProp(p, amount, src, x, y);
    }
  }
  // área especial deixada por um objeto quebrado ou explosão (sem dono: vale para todos)
  envZone(type, x, y, r, dur) {
    if (!ZONE_DEFS[type]) return null;
    x = clamp(x, ARENA.x0 + 6, ARENA.x1 - 6); y = clamp(y, ARENA.y0 + 6, ARENA.y1 - 6);
    // água apaga o fogo (vira vapor); óleo que cai no fogo já incendeia
    if (type === 'puddle') {
      const hot = this.zonesNear(x, y, r, (z) => this.groundElement(z) === 'fire' && z.duration !== Infinity);
      if (hot.length) { for (const z of hot) z.done = true; this.steamAt(null, x, y, r); }
    }
    const z = this.makeZone({ type, x, y, r, duration: dur });
    if (type === 'pit') z.fell = {};
    this.zones.push(z);
    if (type === 'oil' && this.zonesNear(x, y, r, (q) => this.groundElement(q) === 'fire').length) this.igniteOil(z);
    if (type === 'flames') this.burnProps(null, x, y, r, 0);
    return z;
  }
  igniteOil(z) {
    if (z.done) return;
    z.done = true;
    this.addText(z.x, z.y - 22, 'O ÓLEO PEGOU FOGO!', '#ffb13b', true);
    this.addLog('O óleo pegou fogo!', 'prop', null);
    this.envZone('flames', z.x, z.y, z.r + 6, 6);
  }
  // Pilar Rachado: desaba em linha, para o lado oposto ao golpe, ferindo e atordoando quem estiver embaixo
  topple(pr, src, fromX, fromY) {
    const T = pr.def.topple;
    let dx, dy;
    if (fromX != null) { dx = pr.x - fromX; dy = pr.y - fromY; }
    else if (src) { dx = pr.x - src.x; dy = pr.y - src.y; }
    else { const an = this.rng() * Math.PI * 2; dx = dcos(an); dy = dsin(an); }
    const l = dhypot(dx, dy) || 1;
    dx /= l; dy /= l;
    const x2 = clamp(pr.x + dx * T.len, ARENA.x0, ARENA.x1), y2 = clamp(pr.y + dy * T.len, ARENA.y0, ARENA.y1);
    this.addFx({ type: 'topple', x: pr.x, y: pr.y, x2, y2, dur: 0.6 });
    this.shake = Math.max(this.shake, 5);
    this.addText(pr.x, pr.y - 30, 'DESABOU!', '#e8e2cf', true);
    this.addLog('O Pilar Rachado desabou!', 'prop', null);
    for (const f of this.fighters) {
      if (!this.targetable(f) || f.isClone) continue;
      if (distPointSeg(f.x, f.y, pr.x, pr.y, x2, y2) > T.width * 0.5 + f.radius) continue;
      this.dealDamage(src && src.side !== f.side ? src : null, f, T.power * dmgMult(this.envStat), { type: 'physical' });
      if (this.alive(f)) this.addStatus(f, 'stunned', T.stun, { quiet: true });
    }
    // os escombros ficam no chão (pedras que podem ser arremessadas)
    for (const k of [0.45, 0.9]) {
      const rx = clamp(pr.x + (x2 - pr.x) * k, ARENA.x0 + 14, ARENA.x1 - 14), ry = clamp(pr.y + (y2 - pr.y) * k, ARENA.y0 + 14, ARENA.y1 - 14);
      if (this.props.some((q) => !q.gone && q.def.solid && dist2(q.x, q.y, rx, ry) < (q.radius + 15) * (q.radius + 15))) continue;
      const q = this.addProp('rock', rx, ry);
      q.expire = this.time + 16;
    }
  }
  // ----------------- terreno (v0.14) -----------------
  // elemento de uma zona de chão (água, lama, lava, campo elétrico, poças, chamas e chãos de habilidade)
  groundElement(z) {
    if (z.style) return null;
    if (z.owner) return z.element || null;
    const d = ZONE_DEFS[z.type];
    return d ? d.element : null;
  }
  zonesNear(x, y, r, pred) {
    return this.zones.filter((z) => !z.done && pred(z) && dist2(z.x, z.y, x, y) < (z.r + r * 0.6) * (z.r + r * 0.6));
  }
  onOwnGround(f) {
    for (const z of this.zones) if (!z.done && this.groundElement(z) === f.element && this.zoneContains(z, f.x, f.y)) return true;
    return false;
  }
  // deixa o chão com o efeito do elemento de quem usou (ver GROUND); reage com o que já está no chão
  leaveGround(src, x, y, r, dur, power, depth = 0) {
    if (!src) return null;
    const el = src.element;
    x = clamp(x, ARENA.x0 + 6, ARENA.x1 - 6); y = clamp(y, ARENA.y0 + 6, ARENA.y1 - 6);
    const wet = (z) => this.groundElement(z) === 'water';
    if (el === 'fire') {
      for (const z of this.zonesNear(x, y, r, (q) => q.type === 'oil')) this.igniteOil(z);
      const w = this.zonesNear(x, y, r, wet);
      if (w.length) { for (const z of w) if (z.duration !== Infinity) z.done = true; this.steamAt(src, x, y, r + GROUND.steamPad); return null; }
      this.burnProps(src, x, y, r, depth);
    } else if (el === 'water') {
      const hot = this.zonesNear(x, y, r, (q) => this.groundElement(q) === 'fire');
      if (hot.length) { for (const z of hot) if (z.duration !== Infinity) z.done = true; this.steamAt(src, x, y, r + GROUND.steamPad); return null; }
    } else if (el === 'earth') {
      const w = this.zonesNear(x, y, r, (q) => wet(q) && q.duration !== Infinity);
      if (w.length) {
        let big = w[0];
        for (const z of w) { z.done = true; if (z.r > big.r) big = z; }
        const z = this.makeZone({ type: 'ability', style: 'quicksand', x: big.x, y: big.y, r: Math.max(big.r, r), duration: GROUND.sandDur, owner: src, ab: null, element: null });
        z.hit = [];
        this.zones.push(z);
        this.addText(z.x, z.y - 22, 'AREIA MOVEDIÇA!', '#e0bf8f');
        return null;
      }
    } else if (el === 'electric') {
      // a água conduz: a poça inteira fica eletrificada
      const w = this.zonesNear(x, y, r, (q) => wet(q) && q.duration !== Infinity);
      if (w.length) { x = w[0].x; y = w[0].y; r = Math.max(r, w[0].r); }
    }
    const z = this.makeZone({ type: 'ability', x, y, r, duration: dur, owner: src, ab: null, element: el });
    z.ground = el;
    z.power = power * dmgMult(this.elemPower(src));
    z.small = r < 18;
    this.zones.push(z);
    return z;
  }
  steamAt(src, x, y, r) {
    const z = this.makeZone({ type: 'ability', style: 'steam', x, y, r, duration: GROUND.steamDur, owner: src || null, ab: null, element: null });
    this.zones.push(z);
    this.addText(x, y - 24, 'VAPOR!', '#eef4f6');
    this.spawnParticles(x, y, '#eef4f6', 10);
  }
  // o fogo do chão incendeia arbustos, juncos, caixotes e barricadas (e o fogo se espalha) e detona a pólvora
  burnProps(src, x, y, r, depth) {
    for (const p of this.props.slice()) {
      if (p.gone || p.carriedBy || p.lifted) continue;
      if (dist2(p.x, p.y, x, y) > (r + p.radius * 0.5) * (r + p.radius * 0.5)) continue;
      if (p.def.burn) {
        this.removeProp(p);
        this.spawnParticles(p.x, p.y, '#ff8a3d', 10);
        this.addText(p.x, p.y - 20, 'FOGO!', '#ffb13b');
        this.addLog(p.def.burn, 'prop', null);
        if (depth < GROUND.spread) {
          if (src) this.leaveGround(src, p.x, p.y, p.radius + 6, 3.5, 2, depth + 1);
          else this.envZone('flames', p.x, p.y, p.radius + 6, 4);
        }
      } else if (p.def.fuse) this.damageProp(p, 99, src, x, y);
    }
  }
  // Praga: ao acabar (ou o alvo cair) pula para o aliado dele mais perto
  spreadPlague(f, s) {
    if (!(s.jumps > 0)) return;
    let best = null, bd = (s.range || 90) * (s.range || 90);
    for (const o of this.fighters) {
      if (o === f || o.side !== f.side || o.isClone || !this.targetable(o) || this.hasStatus(o, 'plague')) continue;
      const d2 = dist2(o.x, o.y, f.x, f.y);
      if (d2 < bd) { bd = d2; best = o; }
    }
    if (!best) return;
    const src = this.alive(s.src) ? s.src : null;
    this.addFx({ type: 'zap', x1: f.x, y1: f.y - 6, x2: best.x, y2: best.y - 6, color: '#9bd14f', dur: 0.35 });
    this.addStatus(best, 'plague', s.dur0 || 6, { src, pct: s.pct, jumps: s.jumps - 1, range: s.range, dur0: s.dur0 }, src);
    this.addText(best.x, best.y - 26, 'PRAGA!', '#9bd14f');
  }
  // Desmoronamento: pedras que ficam no chão por um tempo
  dropRocks(x, y, n, dur) {
    const a0 = this.rng() * Math.PI * 2;
    for (let i = 0; i < n; i++) {
      const an = a0 + i * Math.PI * 2 / n;
      const rx = clamp(x + dcos(an) * 26, ARENA.x0 + 14, ARENA.x1 - 14), ry = clamp(y + dsin(an) * 20, ARENA.y0 + 14, ARENA.y1 - 14);
      if (this.props.some((p) => !p.gone && p.def.solid && dist2(p.x, p.y, rx, ry) < (p.radius + 15) * (p.radius + 15))) continue;
      const p = this.addProp('rock', rx, ry);
      p.expire = this.time + dur;
      p.fallen = this.time;
    }
  }

  // Cogumelo de Esporos: nuvem que envenena todos em volta (depois recarrega)
  puffSpores(p) {
    if (p.puffCd > 0) return;
    p.puffCd = p.def.puff.cd;
    this.envZone('toxic', p.x, p.y, p.def.puff.r, p.def.puff.dur);
    this.addFx({ type: 'smoke', x: p.x, y: p.y, dur: 0.6 });
    this.addText(p.x, p.y - 20, 'ESPOROS!', '#b6d86a');
  }
  // Gêiser: jorra de tempos em tempos em quem está em cima
  stepVent(p, dt) {
    p.ventT -= dt;
    if (p.ventT > 0) return;
    const V = p.def.vent;
    p.ventT = V.every;
    this.addFx({ type: 'geyser', x: p.x, y: p.y, r: V.radius, dur: 0.8 });
    for (const f of this.fighters) {
      if (!this.targetable(f) || f.isClone) continue;
      if (dist(f.x, f.y, p.x, p.y) > V.radius + f.radius) continue;
      this.dealDamage(null, f, V.power * dmgMult(this.envStat), { type: 'elemental', element: 'water' });
      if (this.alive(f)) this.addStatus(f, 'stunned', V.stun, { quiet: true });
    }
  }
  // Totem Elemental: dispara sozinho no inimigo mais perto
  stepTotem(p, dt) {
    p.totemT -= dt;
    if (p.totemT > 0) return;
    let best = null, bd = p.reach * p.reach;
    for (const e of this.fighters) {
      if (e.side === p.side || e.isClone || !this.targetable(e)) continue;
      const d2 = dist2(e.x, e.y, p.x, p.y);
      if (d2 < bd) { bd = d2; best = e; }
    }
    if (!best) { p.totemT = 0.3; return; }
    p.totemT = p.every;
    this.addFx({ type: 'zap', x1: p.x, y1: p.y - 14, x2: best.x, y2: best.y - 6, color: ELEMENTS[p.element].color, dur: 0.3 });
    this.dealDamage(this.alive(p.owner) ? p.owner : null, best, p.power, { type: 'elemental', element: p.element });
  }

  updateAoes(dt) {
    for (const a of this.aoes) {
      a.t += dt;
      if (a.visualOnly) continue;
      if ((a.kind === 'combo' || a.kind === 'bomb') && a.target && this.alive(a.target)) { a.x = a.target.x; a.y = a.target.y; }
      if (a.t >= a.delay) {
        a.done = true;
        if (a.kind === 'combo') { this.detonateCombo(a); continue; }
        const fxType = a.kind === 'roots' ? 'roots' : a.kind === 'web' ? 'web' : a.kind === 'rockfall' ? 'rockHit' : a.kind === 'bomb' ? 'explosion' : 'meteorHit';
        this.addFx({ type: fxType, x: a.x, y: a.y, r: a.r, color: ELEMENTS[a.element].color, element: a.element, dur: 0.5 });
        if (a.kind !== 'roots' && a.kind !== 'web') this.shake = Math.max(this.shake, a.kind === 'rain' ? 2 : 4);
        if (this.alive(a.src)) {
          for (const e of this.fighters) {
            if (e.side === a.side || !this.targetable(e)) continue;
            if (dist(e.x, e.y, a.x, a.y) <= a.r + e.radius) this.applyAbilityHit(a.src, e, a.ab, { fromX: a.x, fromY: a.y, mult: a.mult, joint: a.joint, area: true });
          }
          const ab = a.ab;
          this.hitPropsInArea(a.x, a.y, a.r, 20, a.src);
          if (ab && ab.ground) this.leaveGround(a.src, a.x, a.y, ab.ground.r, ab.ground.dur, ab.ground.power);
          if (ab && ab.rocks) this.dropRocks(a.x, a.y, ab.rocks, ab.rocksDur || 14);
          if (ab && ab.webZone) {
            const z = this.makeZone({ type: 'ability', style: 'web', x: a.x, y: a.y, r: ab.webZone.r || 38, duration: ab.webZone.dur || 6, owner: a.src, ab, element: null });
            this.zones.push(z);
          }
        }
      }
    }
    if (this.aoes.some((a) => a.done)) this.aoes = this.aoes.filter((a) => !a.done);
  }

  // Ataque Combinado: o efeito do par de elementos explode no alvo
  detonateCombo(a) {
    const C = COMBOS[a.key];
    const src = this.alive(a.src) ? a.src : this.alive(a.partner) ? a.partner : null;
    if (!C || !src) return;
    const partner = this.alive(a.partner) ? a.partner : src;
    const pw = (a.power || 20) * dmgMult((this.elemPower(src) + this.elemPower(partner)) / 2) * 0.7;
    const x = a.x, y = a.y;
    this.stats.combos++;
    this.addFx({ type: 'combo', key: a.key, x, y, r: a.r, colors: C.colors, dur: 0.7 });
    this.addText(x, y - 44, C.name.toUpperCase() + '!', C.colors[1], true);
    this.addLog(`Ataque Combinado: ${C.name} (${a.src.name} + ${a.partner.name})!`, 'joint', src.side);
    this.shake = Math.max(this.shake, 4);
    const foes = this.fighters.filter((e) => e.side !== src.side && !e.isClone && this.targetable(e));
    const near = (r) => foes.filter((e) => dist2(e.x, e.y, x, y) <= (r + e.radius) * (r + e.radius));
    const T = a.target && this.alive(a.target) && !a.target.isClone ? a.target : null;
    switch (a.key) {
      case 'electric+water':
        for (const e of near(55)) {
          this.dealDamage(src, e, pw, { type: 'elemental', color: ELEMENTS.electric.light });
          if (this.alive(e)) this.addStatus(e, 'stunned', 0.6, { quiet: true }, src);
        }
        break;
      case 'fire+water': {
        const z = this.makeZone({ type: 'ability', style: 'steam', x, y, r: 55, duration: 4, owner: src, ab: null, element: null });
        this.zones.push(z);
        break;
      }
      case 'earth+water': {
        const z = this.makeZone({ type: 'ability', style: 'quicksand', x, y, r: 52, duration: 3.5, owner: src, ab: null, element: null });
        z.hit = [];
        this.zones.push(z);
        break;
      }
      case 'electric+fire':
        if (T) {
          this.dealDamage(src, T, pw * 1.6, { type: 'elemental', color: '#fff6c2' });
          if (this.alive(T)) this.addStatus(T, 'silenced', 1.5, null, src);
        }
        break;
      case 'earth+electric':
        for (const e of near(95)) {
          if (!e.boss && !e.mods.noGrab && !this.hasStatus(e, 'fortified')) {
            const dx = x - e.x, dy = y - e.y, l = dhypot(dx, dy) || 1;
            e.kx += dx / l * Math.min(260, l * 4); e.ky += dy / l * Math.min(260, l * 4);
          }
          this.addStatus(e, 'armorBreak', 3, { quiet: true }, src);
        }
        break;
      case 'earth+fire':
        for (const e of near(55)) {
          this.dealDamage(src, e, pw * 1.1, { type: 'elemental', color: ELEMENTS.fire.light });
          if (this.alive(e)) this.addStatus(e, 'burning', 3, { dps: pw * 0.12, src }, src);
        }
        break;
    }
  }

  updateZones(dt) {
    for (const z of this.zones) {
      if (z.done) continue;
      z.t += dt;
      if (z.t >= z.duration) { z.done = true; continue; }
      // efeitos contínuos: vórtice puxa, armadilha dispara
      if (z.style === 'vortex') {
        for (const f of this.fighters) {
          if (f.side === z.side || !this.targetable(f) || f.isClone || this.hasStatus(f, 'fortified') || this.hasStatus(f, 'petrified')) continue;
          const dx = z.x - f.x, dy = z.y - f.y, l = dhypot(dx, dy);
          if (l > z.r + f.radius || l < 3) continue;
          const res = f.boss ? 0.2 : f.mods.noGrab ? 0.5 : 1;
          const s = Math.min(l - 2, z.pull * res * (1 - l / (z.r + f.radius) * 0.4) * dt);
          f.x += dx / l * s; f.y += dy / l * s;
        }
      } else if (z.style === 'trap') {
        for (const f of this.fighters) {
          if (f.side === z.side || !this.targetable(f) || f.isClone || z.done) continue;
          if (dist2(f.x, f.y, z.x, z.y) > (z.r + f.radius * 0.6) * (z.r + f.radius * 0.6)) continue;
          z.done = true;
          this.addFx({ type: 'roots', x: z.x, y: z.y, r: z.r + 6, color: '#8a6a3a', dur: 0.5 });
          this.addText(f.x, f.y - 28, 'ARMADILHA!', '#e0bf8f', true);
          if (this.alive(z.owner) && z.ab) this.applyAbilityHit(z.owner, f, z.ab, { fromX: z.x, fromY: z.y, noCrit: true });
          else this.addStatus(f, 'rooted', 2);
        }
        if (z.done) continue;
      }
      z.tickT -= dt;
      if (z.tickT > 0) continue;
      z.tickT += 0.5;
      for (const f of this.fighters) {
        if (!this.targetable(f) || f.isClone) continue;
        if (!this.zoneContains(z, f.x, f.y, f.radius * 0.4)) continue;
        if (z.style) {
          const ally = f.side === z.side;
          switch (z.style) {
            case 'sanctuary': if (ally && f.hp < f.maxHp) this.heal(z.owner, f, z.healAmt != null ? z.healAmt : f.pctHp * (z.heal || 0.025) * 0.5, { silent: true }); break;
            case 'vortex':
              if (!ally) this.dealDamage(this.alive(z.owner) ? z.owner : null, f, z.power || 4, { type: 'elemental', element: z.element, color: z.element ? ELEMENTS[z.element].light : '#ffffff' });
              break;
            case 'steam':
              if (!ally) {
                this.addStatus(f, 'tired', 1, { noDr: true }, this.alive(z.owner) ? z.owner : null);
                this.addStatus(f, 'blinded', 1, { noDr: true }, this.alive(z.owner) ? z.owner : null);
              }
              break;
            case 'quicksand':
              if (!ally) {
                if (!z.hit.includes(f.id)) { z.hit.push(f.id); this.addStatus(f, 'rooted', 1.6, null, this.alive(z.owner) ? z.owner : null); }
                this.addStatus(f, 'slowed', 1, { noDr: true });
              }
              break;
            // (v0.14)
            case 'spores':
              if (!ally) {
                this.addPoison(this.alive(z.owner) ? z.owner : null, f, 1);
                this.addStatus(f, 'grievous', 1, { noDr: true, quiet: true }, this.alive(z.owner) ? z.owner : null);
              }
              break;
            case 'caltrops':
              if (!ally) {
                this.addStatus(f, 'slowed', 0.6, { noDr: true });
                this.addStatus(f, 'bleeding', 1.5, { src: this.alive(z.owner) ? z.owner : null, quiet: true }, this.alive(z.owner) ? z.owner : null);
              }
              break;
            case 'web': if (!ally) this.addStatus(f, 'slowed', 0.6, { noDr: true }); break;
            case 'healRain':
              if (ally) {
                if (f.hp < f.maxHp) this.heal(z.owner, f, z.healAmt != null ? z.healAmt : f.pctHp * (z.heal || 0.012), { silent: true });
                if (f.statuses.length) f.statuses = f.statuses.filter((st) => st.id !== 'burning' && st.id !== 'bleeding' && st.id !== 'poisoned' && st.id !== 'plague' && st.id !== 'grievous' && st.id !== 'toxic');
              }
              break;
          }
          continue;
        }
        if (z.owner) {
          if (f.side === z.side) continue;
          // Afinidade com o Terreno: o chão do próprio elemento não o fere
          if (f.mods.terrain && z.element === f.element) continue;
          const zsrc = this.alive(z.owner) ? z.owner : null;
          // chão encharcado (água): molha e atrasa, sem dano
          if (z.ground === 'water') { this.addStatus(f, 'wet', 2.5); this.addStatus(f, 'slowed', GROUND.wetSlow, { noDr: true }); continue; }
          this.dealDamage(zsrc, f, (z.power || 5), { type: 'elemental', element: z.element, color: ELEMENTS[z.element].light });
          if (this.alive(f) && z.element === 'earth') this.addStatus(f, 'slowed', GROUND.earthSlow, { noDr: true });
          // chão em chamas: quem pisa pega fogo
          if (this.alive(f) && z.ground === 'fire') {
            const ex = this.hasStatus(f, 'burning');
            this.addStatus(f, 'burning', GROUND.burnDur, { dps: Math.max(ex ? ex.dps : 0, z.power * GROUND.burnDps), src: zsrc }, zsrc);
          }
          continue;
        }
        if (f.mods.terrain && z.element === f.element) continue;
        switch (z.type) {
          // (v0.14) áreas de objetos quebrados e explosões (sem dono: valem para todos)
          case 'puddle': this.addStatus(f, 'wet', 2.5); break;
          case 'sand': this.addStatus(f, 'earthed', 2.5); this.addStatus(f, 'slowed', 0.6, { noDr: true }); break;
          case 'oil': this.addStatus(f, 'slowed', 0.6, { noDr: true }); break;
          case 'swarm': this.addPoison(null, f, 1); break;
          case 'mist': this.heal(null, f, f.pctHp * 0.015, { silent: true }); break;
          case 'toxic': this.addPoison(null, f, 1); this.addStatus(f, 'grievous', 1, { noDr: true, quiet: true }); break;
          case 'flames':
            this.dealDamage(null, f, f.pctHp * 0.02, { type: 'elemental', element: 'fire' });
            if (this.alive(f)) this.addStatus(f, 'burning', GROUND.burnDur, { dps: f.pctHp * 0.01 });
            break;
          case 'pit': {
            // cai no buraco (de novo só depois de 3 s); chefes são grandes demais para cair
            const last = z.fell[f.id];
            if (!f.boss && (last == null || this.time - last > 3)) {
              z.fell[f.id] = this.time;
              this.addStatus(f, 'stunned', 0.5, { quiet: true });
              this.addText(f.x, f.y - 26, 'CAIU!', '#c9b28a');
            }
            break;
          }
          case 'water': this.addStatus(f, 'wet', 2.5); break;
          case 'mud': this.addStatus(f, 'earthed', 2.5); break;
          case 'lava': this.dealDamage(null, f, f.pctHp * 0.03, { type: 'elemental', element: 'fire' }); break;
          case 'storm': this.dealDamage(null, f, f.pctHp * 0.015, { type: 'elemental', element: 'electric' }); break;
          case 'spring': this.heal(null, f, f.pctHp * 0.015); break;
        }
      }
    }
    if (this.zones.some((z) => z.done)) this.zones = this.zones.filter((z) => !z.done);
  }

  updateProps(dt) {
    let expired = false;
    for (const p of this.props) {
      if (p.hitFlash > 0) p.hitFlash -= dt;
      if (p.expire != null && this.time >= p.expire && !p.carriedBy) { expired = true; continue; }
      if (p.def.totem && p.owner) this.stepTotem(p, dt);
      else if (p.def.vent) this.stepVent(p, dt);
      else if (p.def.puff) {
        if (p.puffCd > 0) p.puffCd -= dt;
        else for (const f of this.fighters) if (!f.isClone && this.alive(f) && dist2(f.x, f.y, p.x, p.y) < (p.radius + f.radius * 0.6) * (p.radius + f.radius * 0.6)) { this.puffSpores(p); break; }
      } else if (p.def.thorny) {
        p.thornT = (p.thornT || 0) - dt;
        if (p.thornT <= 0) {
          p.thornT = 0.5;
          for (const f of this.fighters) if (!f.isClone && this.targetable(f) && dist2(f.x, f.y, p.x, p.y) < p.radius * p.radius) this.addStatus(f, 'bleeding', p.def.thorny, { quiet: true });
        }
      }
      if (p.def.rod) {
        p.rodT -= dt;
        if (p.rodT <= 0) {
          p.rodT = p.def.rod.every;
          this.addFx({ type: 'lightning', x: p.x, y: p.y - 14, r: p.def.rod.radius, dur: 0.4 });
          for (const f of this.fighters) {
            if (!this.targetable(f) || f.isClone) continue;
            if (dist(f.x, f.y, p.x, p.y) > p.def.rod.radius + f.radius) continue;
            this.dealDamage(null, f, p.def.rod.power * dmgMult(this.envStat), { type: 'elemental', element: 'electric' });
          }
        }
      }
    }
    if (expired) {
      for (const p of this.props) if (p.expire != null && this.time >= p.expire && !p.carriedBy) { p.gone = true; this.spawnParticles(p.x, p.y, '#c9b28a', 6); }
      this.props = this.props.filter((p) => !p.gone);
    }
    // objetos carregados acompanham quem carrega
    for (const f of this.fighters) {
      if (f.prop.carrying) { f.prop.carrying.x = f.x; f.prop.carrying.y = f.y - f.radius * 2 - 4; }
    }
  }

  // -----------------------------------------------------------
  // Fim de batalha
  // -----------------------------------------------------------
  checkVictory() {
    if (this.state !== 'running') return;
    const a = this.realFighters(0).some((f) => !f.ko);
    const b = this.realFighters(1).some((f) => !f.ko);
    if (a && b) return;
    this.state = 'ended';
    this.endT = 0;
    this.endedAt = this.time;
    this.winner = a ? 0 : 1;
    this.endReason = 'ko';
    this.addLog(this.winner === 0 ? 'Vitória!' : 'Derrota...', 'sys');
  }

  timeoutEnd() {
    const frac = (side) => {
      const fs = this.realFighters(side);
      return fs.reduce((s, f) => s + f.hp / f.maxHp, 0) / Math.max(1, fs.length);
    };
    this.state = 'ended';
    this.endT = 0;
    this.endedAt = this.time;
    this.endReason = 'time';
    if (this.mode === 'boss') {
      this.winner = 1;
      this.addLog('Tempo esgotado! O chefe resistiu.', 'sys');
      return;
    }
    this.winner = frac(0) > frac(1) ? 0 : 1;
    this.addLog('Tempo esgotado! Vence quem tem mais vida.', 'sys');
  }

  // Docilização falhou: o monstro volta com 15% da vida.
  // O relógio volta ao instante em que a luta acabou: no aparelho do jogador a luta
  // "parada" continua atualizando o visual (fim, animação da poção) e isso não pode
  // mudar a simulação — servidor e aparelho precisam continuar do mesmo estado.
  // (bando: "only" = índice do monstro escolhido; só ele volta)
  refight(frac, only) {
    if (this.endedAt != null) this.time = this.endedAt;
    if (this.fighters.some((f) => f.minionOf)) this.fighters = this.fighters.filter((f) => !f.minionOf);   // (v0.32) ecos não voltam
    const side1 = this.realFighters(1);
    for (const f of side1) {
      if (only != null && side1[only] !== f) continue;
      f.ko = false;
      f.hp = f.maxHp * frac;
      f.statuses = []; f.shield = 0; f.cast = null; f.action = null; f.dodge = null; f.z = 0;
      f.energy = START_ENERGY;
      f.intent = null;
      f.dr = { hardUntil: -1, soft: {} };
    }
    for (const f of this.realFighters(0)) { f.cast = null; f.action = null; f.z = 0; f.target = null; f.dodge = null; }
    this.projectiles = [];
    this.aoes = [];
    this.winner = null;
    this.endReason = null;
    this.state = 'intro';
    this.introT = 1.2;
    this.fightTime = 0;
    this.addLog('O monstro recusou a docilização e voltou a lutar!', 'sys');
  }

  summary() {
    return {
      winner: this.winner,
      reason: this.endReason,
      time: this.fightTime,
      stats: this.stats,
      fighters: this.realFighters().map((f) => ({
        uid: f.uid, side: f.side, name: f.name, ko: f.ko, hpFrac: f.maxHp > 0 ? clamp(f.hp / f.maxHp, 0, 1) : 0, stats: f.stats,
      })),
    };
  }

  // -----------------------------------------------------------
  // Visual (textos, efeitos, partículas) e log
  // -----------------------------------------------------------
  setLastAction(f, text) { this.lastAction = { name: f.name, text, side: f.side, t: this.time }; }

  addLog(text, cls, side) {
    this.logSeq = (this.logSeq || 0) + 1;
    this.log.push({ seq: this.logSeq, t: this.fightTime, text, cls: cls || '', side: side == null ? null : side });
    if (this.log.length > 400) this.log.splice(0, 100);
  }

  addText(x, y, text, color, big) {
    if (this.headless) return;
    this.texts.push({ x, y, text, color, big: !!big, t: 0, dur: big ? 1.1 : 0.8 });
  }

  addFx(fx) {
    if (this.headless) return;
    fx.t = 0;
    this.fx.push(fx);
  }

  fxMelee(f, t, ab) {
    if (this.headless) return;
    const vfx = ab.vfx || 'slash';
    const color = this.abColor(f, ab);
    this.addFx({ type: vfx === 'bite' ? 'bite' : vfx === 'impact' ? 'impactStar' : vfx === 'whip' ? 'whip' : vfx === 'burst' ? 'burst' : 'slash', ab: ab.id,
      x: t.x, y: t.y - 8, x0: f.x, y0: f.y - 8, color, dur: 0.25, flip: f.facing });
  }

  spawnParticles(x, y, color, n) {
    if (this.headless) return;
    for (let i = 0; i < n; i++) {
      const a = vrand() * Math.PI * 2, s = 20 + vrand() * 60;
      this.particles.push({ x, y, vx: dcos(a) * s, vy: dsin(a) * s - 30, life: 0.4 + vrand() * 0.4, t: 0, color, size: vrand() < 0.3 ? 2 : 1 });
    }
  }

  updateVisuals(dt) {
    if (this.headless) return;
    for (const t of this.texts) { t.t += dt; t.y -= (t.big ? 14 : 22) * dt; }
    this.texts = this.texts.filter((t) => t.t < t.dur);
    for (const fx of this.fx) fx.t += dt;
    this.fx = this.fx.filter((fx) => fx.t < fx.dur);
    for (const p of this.particles) { p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 120 * dt; }
    this.particles = this.particles.filter((p) => p.t < p.life);
    if (this.shake > 0) this.shake = Math.max(0, this.shake - dt * 18);
    for (const f of this.fighters) {
      f.anim.bob += dt;
      if (f.anim.hit > 0) f.anim.hit -= dt;
      if (f.anim.attack > 0) f.anim.attack -= dt;
      if (f.anim.castGlow > 0) f.anim.castGlow -= dt;
      if (f.jointGlow > 0) f.jointGlow -= dt;
    }
  }
}

// Impressão digital do estado da luta (bits exatos de vida, posição e energia de cada
// monstro, tempo, vencedor). O servidor decide a luta e envia a impressão; o aparelho
// reproduz a luta com a mesma semente e confere se chegou exatamente ao mesmo estado.
const _ckView = new DataView(new ArrayBuffer(8));
function battleChecksum(b) {
  let h = 2166136261 >>> 0;
  const mix = (v) => { h = Math.imul((h ^ (v >>> 0)) >>> 0, 16777619) >>> 0; };
  const num = (x) => { _ckView.setFloat64(0, x, true); mix(_ckView.getUint32(0, true)); mix(_ckView.getUint32(4, true)); };
  mix(b.winner == null ? 9 : b.winner);
  mix(b.endReason === 'time' ? 2 : b.endReason === 'ko' ? 1 : 0);
  num(b.fightTime);
  mix(b.stats.crits); mix(b.stats.kos); mix(b.stats.dodges);
  for (const f of b.realFighters()) { mix(f.ko ? 1 : 0); num(f.hp); num(f.x); num(f.y); num(f.energy); }
  return h.toString(36);
}

// Valores de luta de um monstro sozinho (sem aliados, inimigos nem status), pela mesma conta do motor: as telas
// mostram o que a luta usa (vida com passiva e traços, movimento com o tamanho, esquiva, crítico, alcance...)
function fighterPreview(mon) {
  const b = new Battle({ teamA: [mon], teamB: [], headless: true, introTime: 0, seed: 1 });
  const f = b.fighters[0];
  const atkSpd = b.atkSpeed(f);
  return {
    hp: f.maxHp, regen: b.energyRegen(f), move: b.moveSpeed(f), atkSpd, atkSpdNoBasic: atkSpd / ((f.basic && f.basic.atkSpdMult) || 1),
    crit: b.critChance(f, null), def: b.defense(f), edef: b.edefense(f), evasion: f.evasion, agility: b.agilityOf(f),
    castSpd: clamp(f.base.castSpd, 0, 0.6), str: b.strPower(f), elem: b.elemPower(f),
    weight: f.base.weight, radius: f.radius, rangeMult: f.rangeMult, size: f.size,
    basicShot: !!(f.basic && f.basic.kind === 'projectile'),
    basicRange: f.basic ? (f.basic.range || 12) * (f.basic.kind === 'projectile' ? f.rangeMult : 1) : 0,
  };
}
// Roda a luta até o fim com as MESMAS opções usadas no aparelho (inclusive a contagem
// inicial), só sem o visual. É o que o servidor usa para decidir as lutas.
function runToEnd(b, maxSteps) {
  const limit = maxSteps || Math.ceil((MAX_FIGHT_TIME + 10) / SIM_DT);
  let steps = 0;
  while (b.state !== 'ended' && steps < limit) { b.update(SIM_DT); steps++; }
  return b;
}

// Simula uma batalha inteira sem visual (Arena de Testes e ferramentas)
function simulateBattle(opts, maxSteps) {
  const b = new Battle(Object.assign({ headless: true, introTime: 0 }, opts));
  const limit = maxSteps || Math.ceil((MAX_FIGHT_TIME + 5) / SIM_DT);
  let steps = 0;
  while (b.state !== 'ended' && steps < limit) { b.update(SIM_DT); steps++; }
  return b;
}
