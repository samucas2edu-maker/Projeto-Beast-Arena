'use strict';
// =============================================================
// Habilidades. Cada monstro tem 4: 1 ataque básico (braços),
// 1 passiva (corpo) e 2 especiais (cabeça e pernas/cauda).
//
// Campos principais:
//  slot   : 'basic' | 'passive' | 'special'
//  kind   : como o motor executa (ver battle.js -> executeAbility)
//  dmg    : 'physical' (escala com Força, reduzido por Defesa) |
//           'elemental' (escala com Elemento, reduzido por Defesa Elemental;
//            usa o elemento do monstro -> aplica marcas e reações)
//  power  : dano base (ou cura base)
//  cost   : energia necessária
//  cast   : tempo de conjuração em s (reduzido pela Vel. de Conjuração)
//  range  : alcance em px (corpo a corpo = distância borda a borda)
//  crit   : efeito especial do acerto crítico (além de +25% de dano)
//  tags   : usadas pela IA para pontuar a habilidade
//  names  : nome por elemento (habilidades elementais)
// =============================================================

const ABILITIES = {
  // ---------------------------------------------------------
  // ATAQUES BÁSICOS (definidos pelos braços / nadadeiras / asas)
  // ---------------------------------------------------------
  claw:        { slot: 'basic', name: 'Garra', kind: 'melee', dmg: 'physical', power: 8, cost: 5, range: 14, vfx: 'slash',
                 crit: { status: 'bleeding', dur: 3 }, desc: 'Golpe rápido com garras.' },
  punch:       { slot: 'basic', name: 'Soco', kind: 'melee', dmg: 'physical', power: 9, cost: 5, range: 12, knock: 45, vfx: 'impact',
                 crit: { stun: 0.5 }, desc: 'Soco que empurra levemente o alvo.' },
  finSlap:     { slot: 'basic', name: 'Tapa de Nadadeira', kind: 'melee', dmg: 'physical', power: 7, cost: 4, range: 16, knock: 70, vfx: 'impact',
                 crit: { knockMult: 2.5 }, desc: 'Tapa que empurra o alvo.' },
  sting:       { slot: 'basic', name: 'Ferroada', kind: 'melee', dmg: 'physical', power: 7, cost: 4, range: 16, vfx: 'pierce',
                 crit: { status: 'armorBreak', dur: 3 }, desc: 'Ferrão que perfura a defesa.' },
  peck:        { slot: 'basic', name: 'Bicada', kind: 'melee', dmg: 'physical', power: 6, cost: 4, range: 12, atkSpdMult: 1.25, vfx: 'pierce',
                 crit: { doubleHit: true }, desc: 'Bicadas rápidas (+25% vel. de ataque).' },
  whip:        { slot: 'basic', name: 'Chicotada', kind: 'melee', dmg: 'physical', power: 7, cost: 5, range: 32, vfx: 'whip',
                 crit: { pull: 30 }, desc: 'Ataque de longo alcance corpo a corpo.' },
  elementalBolt:{ slot: 'basic', name: 'Rajada', kind: 'projectile', dmg: 'elemental', power: 7, cost: 6, range: 120, speed: 250, vfx: 'orb',
                 names: { water: "Rajada d'Água", electric: 'Rajada Elétrica', fire: 'Rajada de Brasas', earth: 'Rajada de Areia' },
                 crit: { statusDurMult: 2 }, desc: 'Disparo elemental à distância.' },
  spectralOrb: { slot: 'basic', name: 'Orbe Espectral', kind: 'projectile', dmg: 'elemental', power: 8, cost: 6, range: 110, speed: 150, vfx: 'orb',
                 crit: { status: 'silenced', dur: 1 }, desc: 'Orbe lento, porém forte (pode ser esquivado).' },
  pebbleToss:  { slot: 'basic', name: 'Pedrada', kind: 'projectile', dmg: 'physical', power: 7, cost: 5, range: 110, speed: 230, vfx: 'pebble',
                 crit: { stun: 0.4 }, desc: 'Arremessa pedrinhas no alvo.' },
  elementalTouch:{ slot: 'basic', name: 'Toque Elemental', kind: 'melee', dmg: 'elemental', power: 7, cost: 5, range: 14, vfx: 'burst',
                 names: { water: 'Toque Aquático', electric: 'Toque Chocante', fire: 'Toque Ardente', earth: 'Toque Terroso' },
                 crit: { splash: 28 }, desc: 'Golpe corpo a corpo carregado com o elemento do monstro.' },
  wingBuffet:  { slot: 'basic', name: 'Rajada de Asas', kind: 'melee', dmg: 'physical', power: 6, cost: 4, range: 20, knock: 60, vfx: 'wind',
                 crit: { status: 'slowed', dur: 2 }, desc: 'Bate as asas empurrando o alvo.' },
  tentacleLash:{ slot: 'basic', name: 'Açoite', kind: 'melee', dmg: 'physical', power: 7, cost: 5, range: 24, vfx: 'whip',
                 crit: { status: 'weakened', dur: 3 }, desc: 'Chicoteia com tentáculos.' },
  bladeArm:    { slot: 'basic', name: 'Lâmina', kind: 'melee', dmg: 'physical', power: 9, cost: 6, range: 14, vfx: 'slash',
                 crit: { status: 'bleeding', dur: 4 }, desc: 'Corte com membros afiados.' },
  chainLash:   { slot: 'basic', name: 'Corrente Espectral', kind: 'melee', dmg: 'elemental', power: 7, cost: 5, range: 30, vfx: 'whip',
                 crit: { pull: 30 }, desc: 'Corrente fantasma de longo alcance.' },

  // ---------------------------------------------------------
  // PASSIVAS (definidas pelo corpo) — sempre ativas, sem custo
  // ---------------------------------------------------------
  shell:         { slot: 'passive', name: 'Couraça', mods: { defAdd: 0.08 }, desc: '+8% de Defesa.' },
  thickHide:     { slot: 'passive', name: 'Couro Grosso', mods: { edefAdd: 0.08 }, desc: '+8% de Defesa Elemental.' },
  regeneration:  { slot: 'passive', name: 'Regeneração', mods: { regenPct: 0.01 }, desc: 'Recupera 1% da vida máxima por segundo.' },
  slippery:      { slot: 'passive', name: 'Pele Escorregadia', mods: { evadeProj: 0.2 }, desc: '20% de chance de desviar de projéteis.' },
  hotBlood:      { slot: 'passive', name: 'Sangue Quente', mods: { lowHpAtkSpd: 0.25 }, desc: '+25% de vel. de ataque abaixo de 50% de vida.' },
  heavyBody:     { slot: 'passive', name: 'Corpo Maciço', mods: { hpMult: 1.1, weightMult: 1.5 }, desc: '+10% de vida e +50% de peso (resiste a empurrões).' },
  thorns:        { slot: 'passive', name: 'Espinhos', mods: { thorns: 0.2 }, desc: 'Devolve 20% do dano corpo a corpo recebido.' },
  elementalAura: { slot: 'passive', name: 'Aura Elemental', mods: { elemMult: 1.15, statusDurMult: 1.5 }, desc: '+15% de Elemento; marcas aplicadas duram 50% mais.' },
  conduit:       { slot: 'passive', name: 'Condutor', mods: { regenMult: 1.2 }, desc: '+20% de energia por segundo.' },
  hunter:        { slot: 'passive', name: 'Instinto Caçador', mods: { lowHpCrit: 0.15 }, desc: '+15% de chance de crítico contra alvos abaixo de 50% de vida.' },
  ethereal:      { slot: 'passive', name: 'Etéreo', mods: { ignorePhys: 0.2 }, desc: '20% de chance de golpes físicos atravessarem sem causar dano.' },
  braveHeart:    { slot: 'passive', name: 'Coração Valente', mods: { allyKoDmg: 0.2 }, desc: '+20% de dano para cada aliado nocauteado.' },
  agility:       { slot: 'passive', name: 'Agilidade', mods: { moveMult: 1.15, evadeAdd: 0.05 }, desc: '+15% de vel. de movimento e +5% de esquiva.' },
  adaptive:      { slot: 'passive', name: 'Adaptação', mods: { immuneOwnMark: true, reactionResist: 0.3 }, desc: 'Imune à marca do próprio elemento; reações sofridas causam 30% menos.' },
  divinePresence:{ slot: 'passive', name: 'Presença Divina', mods: { auraEnergy: 2 }, desc: 'Aliados próximos ganham +2 de energia por segundo.' },
  unstable:      { slot: 'passive', name: 'Mutação Instável', mods: { unstable: 0.25 }, desc: 'No início da batalha, um atributo aleatório recebe +25%.' },
  keenEyes:      { slot: 'passive', name: 'Olhos Afiados', mods: { critAdd: 0.08, rangeMult: 1.2 }, desc: '+8% de crítico; +20% de alcance em ataques à distância.' },
  lightFrame:    { slot: 'passive', name: 'Estrutura Leve', mods: { atkSpdMult: 1.15, weightMult: 0.85 }, desc: '+15% de vel. de ataque; -15% de peso.' },
  ironWill:      { slot: 'passive', name: 'Vontade de Ferro', mods: { ccReduce: 0.5 }, desc: 'Controles (atordoar, petrificar, silenciar) duram 50% menos.' },
  scavenger:     { slot: 'passive', name: 'Oportunista', mods: { propBonus: 1.0, propUse: 0.15 }, desc: 'Frutas e cristais do cenário rendem o dobro; usa mais o cenário.' },

  // ---------------------------------------------------------
  // ESPECIAIS DE CABEÇA
  // ---------------------------------------------------------
  fierceBite:   { slot: 'special', name: 'Mordida Feroz', kind: 'melee', dmg: 'physical', power: 26, cost: 35, cast: 0.35, range: 14, vfx: 'bite',
                  crit: { status: 'bleeding', dur: 4 }, tags: ['damage', 'melee'], desc: 'Mordida poderosa.' },
  drillPeck:    { slot: 'special', name: 'Bico Perfurante', kind: 'melee', dmg: 'physical', power: 24, cost: 34, cast: 0.3, range: 14, vfx: 'pierce',
                  crit: { status: 'armorBreak', dur: 4 }, tags: ['damage', 'melee'], desc: 'Bicada giratória que perfura.' },
  headbutt:     { slot: 'special', name: 'Cabeçada', kind: 'melee', dmg: 'physical', power: 26, cost: 38, cast: 0.4, range: 12, knock: 90, vfx: 'impact',
                  crit: { stun: 1 }, tags: ['damage', 'melee', 'control'], desc: 'Cabeçada que arremessa o alvo para trás.' },
  breath:       { slot: 'special', name: 'Sopro', kind: 'cone', dmg: 'elemental', power: 22, cost: 45, cast: 0.7, range: 70, angle: 55, vfx: 'breath',
                  names: { water: 'Sopro Aquático', electric: 'Sopro Elétrico', fire: 'Sopro Flamejante', earth: 'Sopro de Areia' },
                  crit: { statusDurMult: 2 }, tags: ['damage', 'aoe'], desc: 'Sopro em cone que atinge vários inimigos.' },
  jet:          { slot: 'special', name: 'Jato', kind: 'projectile', dmg: 'elemental', power: 24, cost: 38, cast: 0.45, range: 150, speed: 300, knock: 40, vfx: 'jet',
                  names: { water: "Jato d'Água", electric: 'Jato Voltaico', fire: 'Jato de Chamas', earth: 'Jato de Lama' },
                  crit: { stun: 0.5, knockMult: 2 }, tags: ['damage', 'ranged'], desc: 'Jato veloz de longo alcance.' },
  roar:         { slot: 'special', name: 'Rugido', kind: 'aoeSelf', dmg: null, power: 0, cost: 35, cast: 0.4, radius: 60, knock: 50, vfx: 'roar',
                  apply: { status: 'weakened', dur: 4 },
                  crit: { status: 'silenced', dur: 1.5 }, tags: ['control', 'debuff'], desc: 'Intimida inimigos próximos (-20% de dano por 4s) e os empurra.' },
  hypnoGaze:    { slot: 'special', name: 'Olhar Hipnótico', kind: 'gaze', dmg: null, power: 0, cost: 48, cast: 0.6, range: 120, vfx: 'gaze',
                  apply: { stun: 1.6 },
                  crit: { stun: 2.6 }, tags: ['control'], desc: 'Hipnotiza o alvo, que fica atordoado por 1,6s.' },
  sonicScream:  { slot: 'special', name: 'Grito Sônico', kind: 'cone', dmg: 'physical', power: 16, cost: 40, cast: 0.5, range: 60, angle: 60, knock: 110, vfx: 'sonic',
                  crit: { stun: 0.6 }, tags: ['damage', 'aoe', 'control'], desc: 'Onda sonora em cone que empurra forte.' },
  telekinesis:  { slot: 'special', name: 'Telecinese', kind: 'telekinesis', dmg: 'physical', scale: 'elem', power: 30, cost: 45, cast: 0.8, range: 160, speed: 230, knock: 80, vfx: 'psy',
                  crit: { stun: 1 }, tags: ['damage', 'ranged', 'prop'], desc: 'Ergue um objeto do cenário com a mente e o arremessa (sem objeto, dispara um orbe psíquico).' },
  mindBeam:     { slot: 'special', name: 'Raio Mental', kind: 'beam', dmg: 'elemental', power: 26, cost: 42, cast: 0.6, range: 160, vfx: 'beam',
                  crit: { status: 'silenced', dur: 1.5 }, tags: ['damage', 'ranged'], desc: 'Raio instantâneo de longo alcance.' },
  healingLight: { slot: 'special', name: 'Luz Curativa', kind: 'heal', dmg: null, power: 34, cost: 40, cast: 0.7, range: 140, vfx: 'heal',
                  crit: { regen: 4 }, tags: ['heal'], desc: 'Cura o aliado (ou a si mesmo) com menos vida.' },
  soothingSong: { slot: 'special', name: 'Canção Serena', kind: 'healAoe', dmg: null, power: 16, cost: 50, cast: 0.9, radius: 90, vfx: 'song',
                  crit: { shieldPct: 0.1 }, tags: ['heal', 'cleanse'], desc: 'Cura aliados próximos e remove efeitos negativos.' },
  meteor:       { slot: 'special', name: 'Queda Elemental', kind: 'aoeTarget', dmg: 'elemental', power: 40, cost: 60, cast: 0.6, range: 170, radius: 34, delay: 1.1, vfx: 'meteor',
                  names: { water: "Tromba d'Água", electric: 'Relâmpago', fire: 'Meteoro', earth: 'Pedregulho' },
                  crit: { stun: 1 }, tags: ['damage', 'aoe', 'ranged'], desc: 'Marca uma área; após 1,1s, ela é atingida com força (pode ser esquivada).' },
  elementalStorm:{ slot: 'special', name: 'Tempestade', kind: 'zone', dmg: 'elemental', power: 5, cost: 50, cast: 0.8, range: 150, radius: 40, duration: 5, vfx: 'zone',
                  names: { water: 'Poça Torrencial', electric: 'Campo Elétrico', fire: 'Chão de Lava', earth: 'Lamaçal' },
                  crit: { durMult: 1.5 }, tags: ['zone', 'damage', 'aoe'], desc: 'Cria uma zona do elemento do monstro que fere e marca inimigos por 5s.' },
  blessing:     { slot: 'special', name: 'Bênção', kind: 'revive', dmg: null, power: 40, cost: 75, cast: 1.2, range: 220, vfx: 'holy',
                  crit: { shieldPct: 0.15 }, tags: ['revive', 'heal'], desc: 'Revive um aliado nocauteado com 35% de vida. Sem nocauteados, cura e protege o aliado mais ferido.' },
  duplicate:    { slot: 'special', name: 'Duplicata', kind: 'clones', dmg: null, power: 0, cost: 55, cast: 0.3, duration: 4, vfx: 'flash',
                  tags: ['defensive', 'trick'], desc: 'Cria 2 ilusões que confundem os inimigos por 4s.' },
  warCry:       { slot: 'special', name: 'Grito de Guerra', kind: 'buffAllies', dmg: null, power: 0, cost: 40, cast: 0.5, radius: 140, vfx: 'roar',
                  apply: { status: 'hasted', dur: 5 },
                  crit: { shieldPct: 0.08 }, tags: ['buff'], desc: 'Aliados próximos ficam Acelerados por 5s.' },
  drain:        { slot: 'special', name: 'Dreno Vital', kind: 'beam', dmg: 'elemental', power: 20, cost: 45, cast: 0.5, range: 120, lifesteal: 0.6, vfx: 'drain',
                  tags: ['damage', 'ranged', 'selfheal'], desc: 'Drena o alvo e recupera 60% do dano causado.' },
  curse:        { slot: 'special', name: 'Maldição', kind: 'beam', dmg: 'elemental', power: 8, cost: 40, cast: 0.6, range: 140, vfx: 'curse',
                  apply: { status: 'armorBreak', dur: 5, status2: 'weakened', dur2: 4 },
                  tags: ['debuff', 'control'], desc: 'Reduz as defesas do alvo (5s) e o enfraquece (4s).' },
  quillVolley:  { slot: 'special', name: 'Chuva de Espinhos', kind: 'multiProjectile', dmg: 'physical', power: 11, cost: 42, cast: 0.5, range: 130, speed: 240, count: 3, spread: 14, vfx: 'quill',
                  crit: { status: 'bleeding', dur: 3 }, tags: ['damage', 'ranged'], desc: 'Dispara 3 espinhos em leque.' },

  // ---------------------------------------------------------
  // ESPECIAIS DE PERNAS / CAUDA
  // ---------------------------------------------------------
  charge:       { slot: 'special', name: 'Investida', kind: 'dash', dmg: 'physical', power: 26, cost: 40, cast: 0.3, range: 140, knock: 100, vfx: 'impact',
                  crit: { stun: 0.8 }, tags: ['damage', 'mobility', 'melee'], desc: 'Avança contra o alvo e o arremessa.' },
  crushingLeap: { slot: 'special', name: 'Salto Esmagador', kind: 'leap', dmg: 'physical', power: 28, cost: 50, cast: 0.3, range: 160, radius: 32, knock: 70, vfx: 'quake',
                  crit: { stun: 0.8 }, tags: ['damage', 'mobility', 'aoe'], desc: 'Salta na área do alvo causando dano ao aterrissar (pode ser esquivado).' },
  tailSwipe:    { slot: 'special', name: 'Rabada', kind: 'aoeSelf', dmg: 'physical', power: 22, cost: 35, cast: 0.35, radius: 32, knock: 90, vfx: 'swipe',
                  crit: { knockMult: 2 }, tags: ['damage', 'aoe', 'melee'], desc: 'Golpe giratório com a cauda ao redor de si.' },
  agileRetreat: { slot: 'special', name: 'Recuo Ágil', kind: 'retreat', dmg: null, power: 0, cost: 30, cast: 0.1, dashDist: 80, shieldPct: 0.15, vfx: 'dash',
                  tags: ['defensive', 'mobility'], desc: 'Salta para longe do inimigo e ganha um escudo de 15% da vida.' },
  stomp:        { slot: 'special', name: 'Pisão', kind: 'aoeSelf', dmg: 'elemental', power: 20, cost: 40, cast: 0.5, radius: 40, vfx: 'quake',
                  apply: { status: 'slowed', dur: 2 },
                  names: { water: 'Pisão Encharcado', electric: 'Pisão Trovejante', fire: 'Pisão Ígneo', earth: 'Tremor' },
                  crit: { stun: 0.6 }, tags: ['damage', 'aoe', 'melee'], desc: 'Pisão elemental que deixa inimigos próximos Lentos.' },
  whirl:        { slot: 'special', name: 'Redemoinho', kind: 'spin', dmg: 'physical', power: 8, cost: 45, cast: 0.2, radius: 26, duration: 1.2, tick: 0.3, vfx: 'swipe',
                  crit: { status: 'bleeding', dur: 2 }, tags: ['damage', 'aoe', 'melee'], desc: 'Gira por 1,2s atingindo tudo ao redor várias vezes.' },
  fortify:      { slot: 'special', name: 'Enraizar', kind: 'selfBuff', dmg: null, power: 0, cost: 30, cast: 0.2, vfx: 'shield',
                  apply: { status: 'fortified', dur: 4, healPct: 0.1 },
                  tags: ['defensive', 'selfheal'], desc: 'Fica Enraizado por 4s (-35% de dano, imune a empurrões) e recupera 10% da vida.' },
  elementalTrail:{ slot: 'special', name: 'Rastro', kind: 'trail', dmg: 'elemental', power: 4, cost: 40, cast: 0.2, duration: 4, vfx: 'zone',
                  names: { water: 'Rastro de Espuma', electric: 'Rastro Faiscante', fire: 'Rastro de Fogo', earth: 'Rastro de Lama' },
                  tags: ['zone', 'mobility'], desc: 'Por 4s, corre mais rápido e deixa um rastro elemental que fere inimigos.' },
  ambush:       { slot: 'special', name: 'Emboscada', kind: 'stealth', dmg: null, power: 0, cost: 38, cast: 0.2, duration: 2, vfx: 'smoke',
                  tags: ['trick', 'mobility'], desc: 'Fica Oculto por 2s; o próximo ataque é crítico com +50% de dano.' },
  dive:         { slot: 'special', name: 'Mergulho', kind: 'dive', dmg: 'physical', power: 26, cost: 42, cast: 0.3, range: 150, radius: 22, duration: 0.8, vfx: 'splash',
                  apply: { stun: 0.5 },
                  tags: ['damage', 'mobility'], desc: 'Submerge (intocável) e emerge sob o alvo, jogando-o para cima.' },
  swoop:        { slot: 'special', name: 'Voo Rasante', kind: 'swoop', dmg: 'physical', power: 22, cost: 35, cast: 0.25, range: 140, knock: 60, vfx: 'wind',
                  crit: { knockMult: 2 }, tags: ['damage', 'mobility'], desc: 'Voa através do alvo e retorna (intocável durante o voo).' },
  grabThrow:    { slot: 'special', name: 'Agarrar e Arremessar', kind: 'grab', dmg: 'physical', power: 22, cost: 45, cast: 0.4, range: 16, vfx: 'impact',
                  crit: { stun: 0.8 }, tags: ['damage', 'control', 'melee'], desc: 'Agarra e arremessa o alvo. A distância depende da Força do monstro e do Peso do alvo; bater em obstáculos causa dano extra.' },
  shadowStep:   { slot: 'special', name: 'Passo Sombrio', kind: 'blink', dmg: 'physical', power: 20, cost: 35, cast: 0.3, range: 160, vfx: 'slash',
                  crit: { status: 'bleeding', dur: 3 }, tags: ['damage', 'mobility'], desc: 'Teleporta-se para as costas do alvo e ataca.' },
};

for (const id in ABILITIES) ABILITIES[id].id = id;

function abilityName(ab, element) {
  if (!ab) return '?';
  if (ab.names && element && ab.names[element]) return ab.names[element];
  return ab.name;
}

// Texto curto para a UI
function abilitySummary(ab) {
  if (!ab) return '';
  if (ab.slot === 'passive') return 'Passiva';
  const parts = [];
  if (ab.dmg === 'physical') parts.push('Físico');
  if (ab.dmg === 'elemental') parts.push('Elemental');
  if (ab.power && ab.dmg) parts.push('Poder ' + fmtNum(ab.power, ab.rank ? 1 : 0));
  if (ab.power && !ab.dmg && ab.kind && ab.kind.startsWith('heal')) parts.push('Cura ' + fmtNum(ab.power, ab.rank ? 1 : 0));
  parts.push('Energia ' + fmtNum(ab.cost, ab.rank ? 1 : 0));
  if (ab.cast) parts.push('Conjuração ' + fmtNum(ab.cast) + 's');
  if (ab.range && ab.range > 40) parts.push('Alcance ' + ab.range);
  return parts.join(' · ');
}

function critText(ab) {
  const c = ab && ab.crit;
  if (!c) return '';
  const out = [];
  if (c.status) out.push('aplica ' + STATUS_DEFS[c.status].name + ' (' + fmtNum(c.dur) + 's)');
  if (c.stun) out.push('atordoa por ' + fmtNum(c.stun) + 's');
  if (c.knockMult) out.push('empurrão ' + fmtNum(c.knockMult) + 'x mais forte');
  if (c.doubleHit) out.push('acerta duas vezes');
  if (c.pull) out.push('puxa o alvo');
  if (c.statusDurMult) out.push('marca elemental dura ' + fmtNum(c.statusDurMult) + 'x mais');
  if (c.splash) out.push('respinga em inimigos próximos');
  if (c.regen) out.push('regeneração por ' + c.regen + 's');
  if (c.shieldPct) out.push('escudo de ' + Math.round(c.shieldPct * 100) + '% da vida');
  if (c.durMult) out.push('zona dura ' + fmtNum(c.durMult) + 'x mais');
  return out.join(', ');
}
