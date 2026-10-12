'use strict';
// =============================================================
// Habilidades. Cada monstro tem 4: 1 ataque básico (braços),
// 1 passiva (corpo) e 2 especiais (cabeça e pernas/cauda).
// Cada habilidade tem um jeito próprio de funcionar: nada de "dano
// com um efeitinho" — são elas (junto com a função, os traços e os
// elementos) que fazem um monstro lutar diferente do outro.
//
// Campos principais:
//  slot   : 'basic' | 'passive' | 'special'
//  kind   : como o motor executa (ver battle.js -> executeAbility)
//  dmg    : 'physical' (escala com Força, reduzido por Defesa) |
//           'elemental' (escala com Elemento, reduzido por Defesa Elemental;
//            usa o elemento do monstro -> aplica marcas e reações)
//  power  : dano base (ou cura base)
//  shield : escudo base (mesma escala da cura: Poder x (0,5 + Elemento / 30), mais o poder de cura)
//  tickHeal: cura base a cada pulso de 0,5 s (zonas de cura)
//
// Curas e escudos (v0.17), todos na escala do dano (para valerem igual em qualquer nível):
//  - cura de alvo único (Luz Curativa: 24) é a maior cura;
//  - cura em vários alvos dá em cada um cerca de 70% dela (Canção Serena 17, Renovar 18 ao longo do tempo,
//    Chuva Curativa 16 e Santuário 13 somando os pulsos): menos, mas não a metade;
//  - escudo de alvo único (Barreira: 46) é quase o dobro de uma cura, mas some depois de alguns segundos;
//  - escudo em área (Redoma: 27) dá em cada um cerca de 60% do escudo de alvo único e dura menos.
//  cost   : energia necessária
//  cast   : tempo de conjuração em s (reduzido pela Vel. de Conjuração)
//  range  : alcance em px (corpo a corpo = distância borda a borda)
//  apply  : efeito em quem é atingido ({ stun } ou { status, dur })
//  hit    : efeito de todo acerto (ataques básicos: a cada "every" acertos;
//           especiais: com chance "chance")
//  elemFx : efeito a mais conforme o elemento do monstro
//  crit   : efeito especial do acerto crítico (além de +25% de dano)
//  tags   : usadas pela IA para pontuar a habilidade
//  names  : nome por elemento (habilidades elementais)
//  reactive: a IA também usa como reação a um ataque anunciado (esquiva)
// =============================================================

const ELEM_NAMES = (water, electric, fire, earth) => ({ water, electric, fire, earth });

const ABILITIES = {
  // ---------------------------------------------------------
  // ATAQUES BÁSICOS (definidos pelos braços / nadadeiras / asas)
  // ---------------------------------------------------------
  claw:        { slot: 'basic', name: 'Garra', kind: 'melee', dmg: 'physical', power: 8, cost: 5, range: 14, atkSpdMult: 1.1, vfx: 'slash',
                 hit: { every: 3, status: 'bleeding', dur: 2.5 }, crit: { status: 'bleeding', dur: 3 }, desc: 'Golpes rápidos; a cada 3 acertos, o alvo Sangra.' },
  punch:       { slot: 'basic', name: 'Soco', kind: 'melee', dmg: 'physical', power: 9, cost: 5, range: 12, knock: 45, vfx: 'impact',
                 hit: { every: 4, stun: 0.45 }, crit: { stun: 0.5 }, desc: 'Soco que empurra; a cada 4 acertos, atordoa o alvo por um instante.' },
  finSlap:     { slot: 'basic', name: 'Tapa de Nadadeira', kind: 'melee', dmg: 'physical', power: 7, cost: 4, range: 16, knock: 85, vfx: 'impact',
                 crit: { knockMult: 2.5 }, desc: 'Tapa forte que joga o alvo para longe (bom para afastar inimigos dos aliados).' },
  sting:       { slot: 'basic', name: 'Ferroada', kind: 'melee', dmg: 'physical', power: 6, cost: 4, range: 16, vfx: 'pierce',
                 hit: { poison: 1 }, crit: { status: 'armorBreak', dur: 3 }, desc: 'Cada ferroada aplica uma dose de veneno (acumula até 5 doses).' },
  peck:        { slot: 'basic', name: 'Bicada', kind: 'melee', dmg: 'physical', power: 5, cost: 3, range: 12, atkSpdMult: 1.45, vfx: 'pierce',
                 crit: { doubleHit: true }, desc: 'Bicadas muito rápidas (+45% de velocidade de ataque).' },
  whip:        { slot: 'basic', name: 'Chicotada', kind: 'melee', dmg: 'physical', power: 7, cost: 5, range: 34, vfx: 'whip',
                 hit: { every: 3, pull: 26 }, crit: { pull: 30 }, desc: 'Ataque corpo a corpo de longo alcance; a cada 3 acertos, puxa o alvo para perto.' },
  elementalBolt:{ slot: 'basic', name: 'Rajada', kind: 'projectile', dmg: 'elemental', power: 7, cost: 6, range: 125, speed: 250, vfx: 'orb',
                 names: ELEM_NAMES("Rajada d'Água", 'Rajada Elétrica', 'Rajada de Brasas', 'Rajada de Areia'),
                 crit: { statusDurMult: 2 }, desc: 'Disparo elemental à distância que marca o alvo com o elemento.' },
  spectralOrb: { slot: 'basic', name: 'Orbe Espectral', kind: 'projectile', dmg: 'elemental', power: 9, cost: 6, range: 120, speed: 140, homing: true, vfx: 'orb',
                 crit: { status: 'silenced', dur: 1 }, desc: 'Orbe lento que persegue o alvo (difícil de esquivar).' },
  pebbleToss:  { slot: 'basic', name: 'Pedrada', kind: 'projectile', dmg: 'physical', power: 7, cost: 5, range: 115, speed: 230, vfx: 'pebble',
                 hit: { ricochet: 70 }, crit: { stun: 0.4 }, desc: 'Pedrada que ricocheteia num segundo inimigo por perto (metade do dano).' },
  elementalTouch:{ slot: 'basic', name: 'Toque Elemental', kind: 'melee', dmg: 'elemental', power: 8, cost: 5, range: 14, vfx: 'burst', markMult: 1.6,
                 names: ELEM_NAMES('Toque Aquático', 'Toque Chocante', 'Toque Ardente', 'Toque Terroso'),
                 crit: { splash: 28 }, desc: 'Golpe corpo a corpo com o elemento do monstro; a marca que deixa dura 60% mais.' },
  wingBuffet:  { slot: 'basic', name: 'Rajada de Asas', kind: 'melee', dmg: 'physical', power: 6, cost: 4, range: 20, knock: 60, vfx: 'wind',
                 hit: { status: 'slowed', dur: 1 }, crit: { status: 'slowed', dur: 2 }, desc: 'Bate as asas: empurra e deixa o alvo Lento por 1 s.' },
  tentacleLash:{ slot: 'basic', name: 'Açoite', kind: 'melee', dmg: 'physical', power: 7, cost: 5, range: 26, vfx: 'whip',
                 hit: { every: 3, status: 'weakened', dur: 2.5 }, crit: { status: 'weakened', dur: 3 }, desc: 'Chicoteia com tentáculos; a cada 3 acertos, Enfraquece o alvo (' + stDown(STATUS_TUNING.weakened.dmg) + ' de dano).' },
  bladeArm:    { slot: 'basic', name: 'Lâmina', kind: 'melee', dmg: 'physical', power: 11, cost: 6, range: 14, atkSpdMult: 0.8, armorPen: 0.35, vfx: 'slash',
                 crit: { status: 'bleeding', dur: 4 }, desc: 'Cortes lentos e pesados que ignoram 35% da Defesa.' },
  chainLash:   { slot: 'basic', name: 'Corrente Espectral', kind: 'melee', dmg: 'elemental', power: 7, cost: 5, range: 30, vfx: 'whip',
                 hit: { every: 3, pull: 26 }, crit: { pull: 30 }, desc: 'Corrente fantasma de longo alcance; a cada 3 acertos, puxa o alvo.' },
  lifePulse:   { slot: 'basic', name: 'Pulso Vital', kind: 'projectile', dmg: 'elemental', power: 4, cost: 5, range: 115, speed: 230, vfx: 'orb',
                 hit: { healAlly: 0.5 }, crit: { regen: 3 }, desc: 'Disparo fraco que cura o aliado mais ferido em 50% do dano causado.' },
  shieldBash:  { slot: 'basic', name: 'Golpe de Escudo', kind: 'melee', dmg: 'physical', power: 7, cost: 5, range: 13, knock: 35, vfx: 'impact',
                 hit: { shieldPct: 0.03 }, crit: { stun: 0.5 }, desc: 'Cada acerto dá ao monstro um escudo de 3% da vida (acumula até 15%).' },
  vampTouch:   { slot: 'basic', name: 'Toque Vampírico', kind: 'melee', dmg: 'physical', power: 7, cost: 5, range: 14, lifesteal: 0.3, vfx: 'bite',
                 crit: { status: 'bleeding', dur: 2.5 }, desc: 'Golpe que recupera 30% do dano causado como vida.' },
  acidSpit:    { slot: 'basic', name: 'Cuspe Ácido', kind: 'projectile', dmg: 'physical', power: 6, cost: 5, range: 110, speed: 220, vfx: 'acid',
                 hit: { every: 3, status: 'grievous', dur: 3, status2: 'armorBreak', dur2: 2 }, crit: { status: 'grievous', dur: 4 },
                 desc: 'Cuspe à distância; a cada 3 acertos, o alvo fica com Ferida Profunda (' + stDown(STATUS_TUNING.grievous.heal) + ' de cura) por 3 s e Defesa Reduzida por 2 s.' },
  scatterShot: { slot: 'basic', name: 'Rajada Dispersa', kind: 'projectile', dmg: 'elemental', power: 6, cost: 6, range: 115, speed: 230, vfx: 'orb',
                 names: ELEM_NAMES('Bolhas Estouradas', 'Faíscas Dispersas', 'Brasas Dispersas', 'Cascalho Disperso'),
                 hit: { splash: 30 }, crit: { statusDurMult: 2 }, desc: 'Disparo elemental que estoura no alvo e respinga metade do dano nos inimigos a até 30 px dele.' },

  // ---------------------------------------------------------
  // PASSIVAS (definidas pelo corpo) — sempre ativas, sem custo
  // ---------------------------------------------------------
  shell:         { slot: 'passive', name: 'Couraça', mods: { defAdd: 0.12, noArmorBreak: true, flatReduce: 1.5 }, desc: '+12% de Defesa, tira um valor fixo de cada golpe recebido e é imune a Defesa Reduzida.' },
  thickHide:     { slot: 'passive', name: 'Couro Grosso', mods: { edefAdd: 0.12, markResist: 0.5 }, desc: '+12% de Defesa Elemental; marcas elementais duram metade nele.' },
  regeneration:  { slot: 'passive', name: 'Regeneração', mods: { regenPct: 0.012 }, desc: 'Recupera 1,2% da vida por segundo, menos enquanto Sangra, Queima ou está Envenenado.' },
  slippery:      { slot: 'passive', name: 'Pele Escorregadia', mods: { evadeProj: 0.25, noGrab: true }, desc: '25% de chance de desviar de projéteis; não pode ser agarrado nem puxado.' },
  hotBlood:      { slot: 'passive', name: 'Sangue Quente', mods: { lowHpAtkSpd: 0.3, lowHpDmg: 0.15 }, desc: 'Abaixo de 50% de vida: +30% de vel. de ataque e +15% de dano.' },
  heavyBody:     { slot: 'passive', name: 'Corpo Maciço', mods: { hpMult: 1.15, weightMult: 1.6 }, desc: '+15% de vida e +60% de peso (resiste a empurrões e arremessos).' },
  thorns:        { slot: 'passive', name: 'Espinhos', mods: { thorns: 0.25 }, desc: 'Devolve 25% do dano corpo a corpo recebido.' },
  elementalAura: { slot: 'passive', name: 'Aura Elemental', mods: { elemMult: 1.15, statusDurMult: 1.5 }, desc: '+15% de Elemento; marcas aplicadas duram 50% mais.' },
  conduit:       { slot: 'passive', name: 'Condutor', mods: { regenMult: 1.25, reactionEnergy: 15 }, desc: '+25% de energia por segundo; ganha 15 de energia ao causar uma reação.' },
  hunter:        { slot: 'passive', name: 'Instinto Caçador', mods: { lowHpCrit: 0.15, chaseMove: 0.15 }, desc: 'Contra alvos abaixo de 50% de vida: +15% de crítico e +15% de velocidade para persegui-los.' },
  ethereal:      { slot: 'passive', name: 'Etéreo', mods: { ignorePhys: 0.25 }, desc: '25% de chance de golpes físicos atravessarem sem causar dano.' },
  braveHeart:    { slot: 'passive', name: 'Coração Valente', mods: { allyKoDmg: 0.2, allyKoDef: 0.1 }, desc: 'Para cada aliado nocauteado: +20% de dano e -10% de dano recebido.' },
  agility:       { slot: 'passive', name: 'Agilidade', mods: { moveMult: 1.15, evadeAdd: 0.08, dodgeAdd: 0.4, dodgeCd: 0.7 }, desc: '+15% de vel. de movimento. Esquiva: 40% de chance de sair do caminho de ataques anunciados (com mais frequência) e +8% contra ataques básicos; quanto mais rápido, melhor.' },
  adaptive:      { slot: 'passive', name: 'Adaptação', mods: { immuneOwnMark: true, reactionResist: 0.35 }, desc: 'Imune à marca do próprio elemento; reações sofridas causam 35% menos.' },
  divinePresence:{ slot: 'passive', name: 'Presença Divina', mods: { auraEnergy: 2.5, auraHeal: 0.1 }, desc: 'Aliados próximos ganham +2,5 de energia por segundo e recebem 10% mais cura.' },
  unstable:      { slot: 'passive', name: 'Mutação Instável', mods: { unstable: 0.3 }, desc: 'No início da batalha, um atributo aleatório recebe +30%.' },
  keenEyes:      { slot: 'passive', name: 'Olhos Afiados', mods: { critAdd: 0.08, rangeMult: 1.2, trueSight: true }, desc: '+8% de crítico e +20% de alcance à distância; seus ataques não são esquivados.' },
  lightFrame:    { slot: 'passive', name: 'Estrutura Leve', mods: { atkSpdMult: 1.15, weightMult: 0.85, evadeAdd: 0.05, dodgeAdd: 0.25 }, desc: '+15% de vel. de ataque e -15% de peso. Esquiva: 25% de chance de sair do caminho de ataques anunciados e +5% contra ataques básicos; quanto mais rápido, melhor.' },
  ironWill:      { slot: 'passive', name: 'Vontade de Ferro', mods: { ccReduce: 0.5 }, desc: 'Controles (atordoar, petrificar, apavorar, silenciar, prender) duram 50% menos.' },
  scavenger:     { slot: 'passive', name: 'Oportunista', mods: { propBonus: 1.0, propUse: 0.15 }, desc: 'Frutas e cristais do cenário rendem o dobro; usa mais o cenário.' },
  guardian:      { slot: 'passive', name: 'Guardião', mods: { guard: 0.3, guardDef: 0.1 }, desc: 'Recebe 30% do dano dos aliados ao lado no lugar deles e chama a atenção dos inimigos por perto; +10% de Defesa com um aliado por perto.' },
  imposing:      { slot: 'passive', name: 'Presença Imponente', mods: { tauntAura: 1.5, tauntPulse: 8 }, desc: 'Chama muito a atenção dos inimigos por perto; a cada 8 s provoca por 2 s os que estão perto.' },
  healingAura:   { slot: 'passive', name: 'Aura Curativa', mods: { healAura: 0.0045, healPower: 0.2 }, desc: 'Aliados a até 80 px recuperam 0,45% da vida por segundo; suas curas e escudos são 20% mais fortes.' },
  predator:      { slot: 'passive', name: 'Predador', mods: { koHeal: 0.3, koEnergy: 40, execute: 0.2 }, desc: '+20% de dano em alvos com menos de 35% de vida; ao nocautear um inimigo, recupera 30% da vida e 40 de energia.' },
  sniper:        { slot: 'passive', name: 'Atirador de Elite', mods: { farDmg: 0.25 }, desc: '+25% de dano em alvos a mais de 90 px.' },
  disruptor:     { slot: 'passive', name: 'Perturbador', mods: { ccMult: 1.3, drainHit: 4, exposes: true }, desc: 'Controles e efeitos negativos que aplica duram 30% mais e deixam o alvo Exposto (+12% de dano recebido); cada acerto tira 4 de energia do alvo.' },
  sixthSense:    { slot: 'passive', name: 'Sexto Sentido', mods: { dodgeAdd: 0.5, dodgeCd: 0.5 }, desc: 'Esquiva: 50% de chance de sair do caminho de ataques anunciados, com o dobro da frequência; quanto mais rápido, melhor.' },
  bloodthirst:   { slot: 'passive', name: 'Sede de Sangue', mods: { lifesteal: 0.12, bleedSteal: true }, desc: 'Recupera 12% do dano que causa (o dobro em alvos Sangrando).' },
  generousHeart: { slot: 'passive', name: 'Coração Generoso', mods: { rescueHeal: 0.15, rescueCd: 10 }, desc: 'Quando um aliado cai abaixo de 35% da vida, cura na hora 15% da vida dele (a cada 10 s).' },
  elementalSteps:{ slot: 'passive', name: 'Pegadas Elementais', mods: { steps: 1.6 }, desc: 'Por onde anda, deixa o chão com o efeito do elemento: fogo queima, água molha e atrasa, eletricidade dá choque, terra atola.' },
  toxicBody:     { slot: 'passive', name: 'Corpo Tóxico', mods: { toxic: 1, defAdd: 0.04 }, desc: 'Quem o golpeia corpo a corpo leva uma dose de veneno; +4% de Defesa.' },
  packInstinct:  { slot: 'passive', name: 'Instinto de Bando', mods: { packDmg: 0.06 }, desc: '+6% de dano para cada aliado a até 80 px (até +18%).' },
  terrainAffinity:{ slot: 'passive', name: 'Afinidade com o Terreno', mods: { terrain: 0.2 }, desc: 'No chão do próprio elemento (água, lava, campo elétrico ou lama, do mapa ou de habilidades): +20% de dano e recupera 1% da vida por segundo; esse chão não o fere nem o atrasa.' },

  // ---------------------------------------------------------
  // ESPECIAIS DE CABEÇA
  // ---------------------------------------------------------
  fierceBite:   { slot: 'special', name: 'Mordida Feroz', kind: 'melee', dmg: 'physical', power: 26, cost: 24, cast: 0.35, range: 14, vfx: 'bite', bleedBonus: 0.5,
                  crit: { status: 'bleeding', dur: 4 }, tags: ['damage', 'melee'], desc: 'Mordida poderosa; em alvo Sangrando causa +50% e recupera 20% do dano como vida.' },
  drillPeck:    { slot: 'special', name: 'Bico Perfurante', kind: 'melee', dmg: 'physical', power: 22, cost: 24, cast: 0.3, range: 14, vfx: 'pierce', armorPen: 0.5,
                  apply: { status: 'armorBreak', dur: 4 }, tags: ['damage', 'melee', 'debuff'], desc: 'Bicada giratória que ignora metade da Defesa e deixa o alvo com Defesa Reduzida por 4 s.' },
  headbutt:     { slot: 'special', name: 'Cabeçada', kind: 'melee', dmg: 'physical', power: 24, cost: 27, cast: 0.4, range: 12, knock: 110, vfx: 'impact',
                  apply: { stun: 0.7 }, crit: { stun: 1.1 }, tags: ['damage', 'melee', 'control', 'cc'], desc: 'Cabeçada que arremessa o alvo para trás e o atordoa por 0,7 s.' },
  breath:       { slot: 'special', name: 'Sopro', kind: 'cone', dmg: 'elemental', power: 20, cost: 31, cast: 0.7, range: 72, angle: 60, vfx: 'breath',
                  names: ELEM_NAMES('Sopro Aquático', 'Sopro Elétrico', 'Sopro Flamejante', 'Sopro de Areia'),
                  elemFx: { water: { knock: 70 }, electric: { stun: 0.35 }, fire: { burn: 3 }, earth: { status: 'slowed', dur: 2.5 } },
                  ground: { r: 20, dur: 3.5, power: 2, at: 0.75 },
                  crit: { statusDurMult: 2 }, tags: ['damage', 'aoe'], desc: 'Sopro em cone que atinge vários inimigos e deixa o chão com o efeito do elemento. Água empurra, Eletricidade atordoa por um instante, Fogo queima (e o chão pega fogo) e Terra deixa Lento.' },
  jet:          { slot: 'special', name: 'Jato', kind: 'projectile', dmg: 'elemental', power: 22, cost: 27, cast: 0.45, range: 170, speed: 320, knock: 40, pierce: true, vfx: 'jet',
                  names: ELEM_NAMES("Jato d'Água", 'Jato Voltaico', 'Jato de Chamas', 'Jato de Lama'),
                  crit: { stun: 0.5, knockMult: 2 }, tags: ['damage', 'ranged'], desc: 'Jato veloz de longo alcance que atravessa e atinge todos na linha.' },
  roar:         { slot: 'special', name: 'Rugido', kind: 'aoeSelf', dmg: null, power: 0, cost: 24, cast: 0.4, radius: 65, knock: 50, vfx: 'roar', interrupt: true,
                  apply: { status: 'weakened', dur: 5 },
                  crit: { status: 'silenced', dur: 1.5 }, tags: ['control', 'debuff', 'interrupt'], desc: 'Intimida os inimigos próximos: ficam Enfraquecidos por 5 s (' + stDown(STATUS_TUNING.weakened.dmg) + ' de dano), são empurrados e perdem a conjuração.' },
  hypnoGaze:    { slot: 'special', name: 'Olhar Hipnótico', kind: 'gaze', dmg: null, power: 0, cost: 34, cast: 0.6, range: 130, vfx: 'gaze',
                  apply: { stun: 1.6 },
                  crit: { stun: 2.4 }, tags: ['control', 'cc', 'interrupt'], desc: 'Hipnotiza o alvo, que fica atordoado por 1,6 s.' },
  sonicScream:  { slot: 'special', name: 'Grito Sônico', kind: 'cone', dmg: 'physical', power: 14, cost: 28, cast: 0.5, range: 62, angle: 62, knock: 110, vfx: 'sonic',
                  apply: { status: 'silenced', dur: 1.2 },
                  crit: { stun: 0.6 }, tags: ['damage', 'aoe', 'control', 'interrupt'], desc: 'Onda sonora em cone que empurra forte e Silencia por 1,2 s.' },
  telekinesis:  { slot: 'special', name: 'Telecinese', kind: 'telekinesis', dmg: 'physical', scale: 'elem', power: 30, cost: 31, cast: 0.8, range: 160, speed: 230, knock: 80, vfx: 'psy',
                  apply: { stun: 0.5 },
                  crit: { stun: 1 }, tags: ['damage', 'ranged', 'prop', 'cc'], desc: 'Ergue um objeto do cenário com a mente e o arremessa, atordoando por 0,5 s (sem objeto, dispara um orbe psíquico).' },
  mindBeam:     { slot: 'special', name: 'Raio Mental', kind: 'beam', dmg: 'elemental', power: 22, cost: 29, cast: 0.6, range: 170, vfx: 'beam', drain: 20,
                  crit: { status: 'silenced', dur: 1.5 }, tags: ['damage', 'ranged'], desc: 'Raio instantâneo de longo alcance que rouba 20 de energia do alvo.' },
  // v0.42 (pedido do dono do jogo: "curas muito fortes, com custo baixo de energia e fazendo funções demais"): as curas
  // custam mais energia que os golpes do mesmo peso, e cura grande não purifica (a Purificação ficou na Purificar, que
  // quase não cura, e na Chuva Curativa, que cura pouco)
  healingLight: { slot: 'special', name: 'Luz Curativa', kind: 'heal', dmg: null, power: 24, cost: 36, cast: 0.7, range: 150, vfx: 'heal', emergency: 1.35,
                  crit: { regen: 4 }, tags: ['heal'], desc: 'Cura forte num alvo só: o aliado (ou a si mesmo) com menos vida; em quem está abaixo de 30%, cura 35% a mais.' },
  soothingSong: { slot: 'special', name: 'Canção Serena', kind: 'healAoe', dmg: null, power: 17, cost: 38, cast: 0.6, radius: 95, vfx: 'song',
                  crit: { shield: 8 }, tags: ['heal'], desc: 'Cura em área: cada aliado próximo recupera cerca de 70% de uma cura de alvo único.' },
  purify:       { slot: 'special', name: 'Purificar', kind: 'purify', dmg: null, power: 4, cost: 24, cast: 0.4, radius: 120, vfx: 'song',
                  crit: { shield: 6 }, tags: ['cleanse', 'buff'], desc: 'Purifica os aliados próximos: perdem todos os efeitos negativos e recuperam um pouco de vida.' },
  meteor:       { slot: 'special', name: 'Queda Elemental', kind: 'aoeTarget', dmg: 'elemental', power: 40, cost: 42, cast: 0.6, range: 180, radius: 36, delay: 1.1, vfx: 'meteor',
                  names: ELEM_NAMES("Tromba d'Água", 'Relâmpago', 'Meteoro', 'Pedregulho'),
                  elemFx: { water: { knock: 60 }, electric: { stun: 0.5 }, fire: { burn: 3 }, earth: { stun: 0.6 } },
                  ground: { r: 26, dur: 4, power: 2.5 },
                  crit: { stun: 1 }, tags: ['damage', 'aoe', 'ranged'], desc: 'Marca uma área; após 1,1 s ela é atingida com força (pode ser esquivada) e o chão fica com o efeito do elemento.' },
  elementalStorm:{ slot: 'special', name: 'Tempestade', kind: 'zone', dmg: 'elemental', power: 5, cost: 35, cast: 0.8, range: 150, radius: 42, duration: 5, vfx: 'zone',
                  names: ELEM_NAMES('Poça Torrencial', 'Campo Elétrico', 'Chão de Lava', 'Lamaçal'),
                  crit: { durMult: 1.5 }, tags: ['zone', 'damage', 'aoe'], desc: 'Cria por 5 s uma zona do elemento que fere e marca os inimigos dentro dela.' },
  blessing:     { slot: 'special', name: 'Bênção', kind: 'revive', dmg: null, power: 30, shield: 16, cost: 52, cast: 1.2, range: 220, vfx: 'holy',
                  crit: { shield: 12 }, tags: ['revive', 'heal'], desc: 'Revive um aliado nocauteado com 35% de vida. Sem nocauteados, cura e protege o aliado mais ferido.' },
  duplicate:    { slot: 'special', name: 'Duplicata', kind: 'clones', dmg: null, power: 0, cost: 38, cast: 0.3, duration: 4, vfx: 'flash',
                  tags: ['defensive', 'trick', 'evasive'], desc: 'Cria 2 ilusões por 4 s; os inimigos gastam golpes nelas.' },
  warCry:       { slot: 'special', name: 'Grito de Guerra', kind: 'buffAllies', dmg: null, power: 0, cost: 28, cast: 0.5, radius: 140, vfx: 'roar',
                  apply: { status: 'hasted', dur: 6 }, cleanse: ['slowed', 'tired', 'rooted'],
                  crit: { shield: 6 }, tags: ['buff'], desc: 'Aliados próximos ficam Acelerados por 6 s e se livram de Lento, Cansado e Preso.' },
  drain:        { slot: 'special', name: 'Dreno Vital', kind: 'beam', dmg: 'elemental', power: 20, cost: 31, cast: 0.5, range: 130, lifesteal: 0.6, vfx: 'drain',
                  tags: ['damage', 'ranged', 'selfheal'], desc: 'Drena o alvo e recupera 60% do dano causado.' },
  curse:        { slot: 'special', name: 'Maldição', kind: 'beam', dmg: 'elemental', power: 8, cost: 28, cast: 0.6, range: 150, vfx: 'curse',
                  apply: { status: 'armorBreak', dur: 6, status2: 'weakened', dur2: 5 },
                  tags: ['debuff', 'control'], desc: 'Deixa o alvo com Defesa Reduzida (6 s: defesas ' + stDown(STATUS_TUNING.armorBreak.def) + ' e ' + stUp(STATUS_TUNING.armorBreak.taken) + ' de dano recebido) e Enfraquecido (5 s).' },
  quillVolley:  { slot: 'special', name: 'Chuva de Espinhos', kind: 'multiProjectile', dmg: 'physical', power: 9, cost: 29, cast: 0.5, range: 135, speed: 240, count: 5, spread: 10, vfx: 'quill',
                  hit: { chance: 0.35, status: 'bleeding', dur: 2.5 }, crit: { status: 'bleeding', dur: 3 }, tags: ['damage', 'ranged', 'aoe'], desc: 'Dispara 5 espinhos em leque; cada um pode fazer o alvo Sangrar.' },
  taunt:        { slot: 'special', name: 'Provocar', kind: 'taunt', dmg: null, power: 0, cost: 21, cast: 0.2, radius: 95, duration: 3, vfx: 'roar',
                  tags: ['taunt', 'defensive'], desc: 'Provoca os inimigos por perto: por 3 s eles só atacam este monstro, que recebe ' + stDown(STATUS_TUNING.taunting.taken).slice(1) + ' menos dano.' },
  barrier:      { slot: 'special', name: 'Barreira', kind: 'shieldAlly', dmg: null, power: 0, shield: 46, cost: 26, cast: 0.4, range: 160, duration: 4.5, vfx: 'shield',
                  tags: ['shield', 'heal'], desc: 'Escudo grande num alvo só (quase o dobro de uma cura) no aliado em mais perigo; some depois de 4,5 s.' },
  dome:         { slot: 'special', name: 'Redoma', kind: 'shieldAoe', dmg: null, power: 0, shield: 27, cost: 30, cast: 0.5, radius: 100, duration: 3.5, vfx: 'shield',
                  tags: ['shield', 'heal'], desc: 'Escudo em área: este monstro e os aliados próximos ganham um escudo menor que o de alvo único, que some depois de 3,5 s.' },
  sanctuary:    { slot: 'special', name: 'Santuário', kind: 'sanctuary', dmg: null, power: 0, tickHeal: 1.1, cost: 42, cast: 0.8, range: 120, radius: 48, duration: 6, vfx: 'holy',
                  tags: ['heal', 'zone', 'defensive'], desc: 'Consagra o chão por 6 s: aliados dentro recuperam vida a cada 0,5 s e recebem 15% menos dano.' },
  mercyStrike:  { slot: 'special', name: 'Golpe de Misericórdia', kind: 'melee', dmg: 'physical', power: 22, cost: 27, cast: 0.25, range: 14, vfx: 'slash', execute: { below: 0.35, bonus: 1.2 },
                  crit: { status: 'bleeding', dur: 3 }, tags: ['damage', 'melee', 'execute'], desc: 'Golpe certeiro; em alvos com menos de 35% de vida causa mais que o dobro de dano.' },
  frenzy:       { slot: 'special', name: 'Frenesi', kind: 'selfBuff', dmg: null, power: 0, cost: 28, cast: 0.2, vfx: 'roar',
                  apply: { status: 'enraged', dur: 5 }, tags: ['buff', 'selfbuff'], desc: 'Entra em Frenesi por 5 s: ' + stUp(STATUS_TUNING.enraged.dmg) + ' de dano, ' + stUp(STATUS_TUNING.enraged.atk) + ' de velocidade de ataque e ' + stUp(STATUS_TUNING.enraged.move) + ' de movimento.' },
  markPrey:     { slot: 'special', name: 'Marcar Presa', kind: 'beam', dmg: null, power: 0, cost: 20, cast: 0.3, range: 170, vfx: 'curse',
                  apply: { status: 'marked', dur: 7 }, tags: ['debuff', 'mark'], desc: 'Marca o alvo por 7 s: ele recebe ' + stUp(STATUS_TUNING.marked.taken) + ' de dano de todos, e os aliados passam a caçá-lo.' },
  snipe:        { slot: 'special', name: 'Tiro Certeiro', kind: 'projectile', dmg: 'physical', power: 30, cost: 31, cast: 0.9, range: 240, speed: 430, sure: true, vfx: 'snipe',
                  farBonus: { dist: 120, bonus: 0.5 }, crit: { stun: 0.6 }, tags: ['damage', 'ranged'], desc: 'Mira devagar e dispara um tiro rapidíssimo que não pode ser esquivado; a mais de 120 px causa +50%.' },
  chainBolt:    { slot: 'special', name: 'Descarga em Cadeia', kind: 'chain', dmg: 'elemental', power: 18, cost: 31, cast: 0.5, range: 150, jumps: 3, falloff: 0.75, jumpRange: 90, vfx: 'lightning',
                  names: ELEM_NAMES('Onda em Cadeia', 'Relâmpago em Cadeia', 'Chama em Cadeia', 'Estilhaços em Cadeia'),
                  tags: ['damage', 'ranged', 'aoe'], desc: 'Descarga que salta entre até 3 inimigos (cada salto com 75% do dano) e marca todos com o elemento.' },
  terror:       { slot: 'special', name: 'Terror', kind: 'gaze', dmg: null, power: 0, cost: 31, cast: 0.5, range: 130, vfx: 'gaze',
                  apply: { status: 'feared', dur: 1.6 }, tags: ['control', 'cc', 'interrupt'], desc: 'Apavora o alvo, que foge por 1,6 s sem conseguir agir.' },
  blindingFlash:{ slot: 'special', name: 'Clarão', kind: 'aoeSelf', dmg: null, power: 0, cost: 24, cast: 0.3, radius: 75, vfx: 'flash',
                  apply: { status: 'blinded', dur: 3 }, tags: ['control', 'debuff', 'aoe'], desc: 'Clarão ofuscante: os inimigos por perto ficam Cegos por 3 s (' + Math.round(STATUS_TUNING.blinded.miss * 100) + '% de chance de errar).' },
  vortex:       { slot: 'special', name: 'Vórtice', kind: 'vortex', dmg: 'elemental', power: 4, cost: 35, cast: 0.6, range: 170, radius: 70, duration: 2.2, pull: 85, vfx: 'vortex',
                  names: ELEM_NAMES('Redemoinho de Água', 'Vórtice Magnético', 'Tornado de Fogo', 'Redemoinho de Areia'),
                  tags: ['control', 'aoe', 'zone'], desc: 'Abre um vórtice que puxa os inimigos para o centro por 2,2 s (junta todos para os golpes em área).' },
  silenceSeal:  { slot: 'special', name: 'Selo do Silêncio', kind: 'beam', dmg: 'elemental', power: 10, cost: 28, cast: 0.4, range: 160, vfx: 'curse',
                  apply: { status: 'silenced', dur: 2.5 }, tags: ['control', 'debuff', 'interrupt'], desc: 'Sela a voz do alvo: Silenciado por 2,5 s (sem especiais; interrompe a conjuração).' },
  detonate:     { slot: 'special', name: 'Detonar', kind: 'beam', dmg: 'elemental', power: 16, cost: 31, cast: 0.5, range: 150, detonate: 0.35, vfx: 'beam',
                  tags: ['damage', 'ranged', 'detonate'], desc: 'Consome as marcas e os efeitos negativos do alvo: +35% de dano por efeito consumido (até 4).' },
  flurry:       { slot: 'special', name: 'Rajada de Golpes', kind: 'flurry', dmg: 'physical', power: 8, cost: 28, cast: 0.15, range: 14, hits: 5, interval: 0.12, vfx: 'slash',
                  tags: ['damage', 'melee'], desc: 'Cinco golpes rápidos seguidos; cada um pode ser crítico.' },
  energyGift:   { slot: 'special', name: 'Transferir Energia', kind: 'energyGift', dmg: null, power: 0, cost: 18, cast: 0.3, range: 160, amount: 55, vfx: 'holy',
                  tags: ['energy', 'buff'], desc: 'Dá 55 de energia ao aliado que está mais perto de usar uma especial (monta combinações).' },
  // (v0.14) área, chão com efeitos, cenário, cura, efeitos negativos e roubo de vida
  channelBreath:{ slot: 'special', name: 'Sopro Contínuo', kind: 'channel', dmg: 'elemental', power: 4, cost: 36, cast: 0.3, range: 70, angle: 50, duration: 1.6, tick: 0.2, vfx: 'breath',
                  names: ELEM_NAMES('Jato Contínuo', 'Arco Voltaico', 'Lança-chamas', 'Tempestade de Areia'),
                  elemFx: { water: { knock: 16 } }, ground: { r: 16, dur: 4, power: 2 },
                  tags: ['damage', 'aoe', 'zone'], desc: 'Solta o elemento em cone por 1,6 s, ferindo várias vezes, e deixa o chão com o efeito do elemento (no Lança-chamas, o chão pega fogo e incendeia arbustos).' },
  elementRain:  { slot: 'special', name: 'Chuva Elemental', kind: 'rain', dmg: 'elemental', power: 12, cost: 40, cast: 0.7, range: 170, radius: 55, count: 5, impact: 20, delay: 0.6, interval: 0.22, vfx: 'rain',
                  names: ELEM_NAMES('Chuva Torrencial', 'Tempestade de Raios', 'Chuva de Meteoros', 'Chuva de Pedras'),
                  ground: { r: 16, dur: 3.5, power: 2 }, crit: { stun: 0.4 },
                  tags: ['damage', 'aoe', 'ranged', 'zone'], desc: 'Faz chover o elemento numa área: 5 impactos seguidos ferem quem estiver embaixo e deixam o chão com o efeito do elemento.' },
  sporeCloud:   { slot: 'special', name: 'Nuvem de Esporos', kind: 'spores', dmg: null, power: 0, cost: 32, cast: 0.6, range: 150, radius: 46, duration: 5, vfx: 'spores',
                  tags: ['debuff', 'aoe', 'zone'], desc: 'Solta uma nuvem de esporos por 5 s: inimigos dentro são envenenados (acumula) e ficam com Ferida Profunda (' + stDown(STATUS_TUNING.grievous.heal) + ' de cura).' },
  confusion:    { slot: 'special', name: 'Confundir', kind: 'gaze', dmg: null, power: 0, cost: 34, cast: 0.6, range: 130, vfx: 'gaze',
                  apply: { status: 'confused', dur: 2 }, tags: ['control', 'cc', 'interrupt'], desc: 'Confunde o alvo por 2 s: ele anda sem rumo e golpeia quem estiver mais perto, até os próprios aliados.' },
  vampBite:     { slot: 'special', name: 'Mordida Vampírica', kind: 'melee', dmg: 'physical', power: 20, cost: 26, cast: 0.3, range: 14, lifesteal: 0.7, vfx: 'bite',
                  apply: { status: 'bleeding', dur: 3 }, tags: ['damage', 'melee', 'selfheal'], desc: 'Mordida que recupera 70% do dano causado e faz o alvo Sangrar.' },
  plague:       { slot: 'special', name: 'Praga', kind: 'beam', dmg: null, power: 0, cost: 30, cast: 0.5, range: 150, vfx: 'curse', plague: { dur: 6, pct: 0.012, jumps: 3, range: 90 },
                  tags: ['debuff', 'dot'], desc: 'Infecta o alvo por 6 s (perde vida); quando acaba ou o alvo cai, a praga pula para o aliado dele mais perto (até 3 vezes).' },
  lifeGift:     { slot: 'special', name: 'Doação de Vida', kind: 'lifeGift', dmg: null, power: 26, cost: 30, cast: 0.3, range: 160, selfPct: 0.12, vfx: 'heal',
                  tags: ['heal'], desc: 'Dá 12% da própria vida ao aliado mais ferido, que recebe uma cura forte (alvo único) e regenera por 3 s.' },
  healRain:     { slot: 'special', name: 'Chuva Curativa', kind: 'healRain', dmg: null, power: 0, tickHeal: 1.25, cost: 34, cast: 0.8, range: 150, radius: 50, duration: 5, vfx: 'rain',
                  tags: ['heal', 'cleanse', 'zone'], desc: 'Chuva curativa por 5 s: aliados dentro recuperam vida e se livram de queimaduras, sangramentos, venenos, praga e Ferida Profunda; apaga o fogo do chão.' },
  bloodPact:    { slot: 'special', name: 'Pacto de Sangue', kind: 'buffAllies', dmg: null, power: 0, cost: 30, cast: 0.5, radius: 130, vfx: 'roar',
                  apply: { status: 'vampiric', dur: 7 }, tags: ['buff'], desc: 'Aliados próximos recuperam ' + Math.round(STATUS_TUNING.vampiric.steal * 100) + '% do dano que causarem por 7 s.' },
  stickyBomb:   { slot: 'special', name: 'Marca Explosiva', kind: 'bomb', dmg: 'elemental', power: 24, cost: 32, cast: 0.4, range: 150, radius: 44, delay: 2, knock: 60, vfx: 'bomb',
                  names: ELEM_NAMES('Bolha Explosiva', 'Carga Estática', 'Brasa Explosiva', 'Semente Explosiva'),
                  ground: { r: 22, dur: 4, power: 2.5 }, crit: { stun: 0.6 },
                  tags: ['damage', 'aoe', 'ranged'], desc: 'Gruda uma carga do elemento no alvo; após 2 s ela explode, fere todos os inimigos ao redor dele e deixa o chão com o efeito do elemento.' },

  // ---------------------------------------------------------
  // ESPECIAIS DE PERNAS / CAUDA
  // ---------------------------------------------------------
  charge:       { slot: 'special', name: 'Investida', kind: 'dash', dmg: 'physical', power: 26, cost: 28, cast: 0.3, range: 150, knock: 120, wallStun: 1, vfx: 'impact',
                  crit: { stun: 0.8 }, tags: ['damage', 'mobility', 'melee'], desc: 'Avança contra o alvo e o arremessa; se ele bater em parede ou obstáculo, fica atordoado por 1 s.' },
  crushingLeap: { slot: 'special', name: 'Salto Esmagador', kind: 'leap', dmg: 'physical', power: 28, cost: 35, cast: 0.3, range: 160, radius: 32, knock: 70, vfx: 'quake',
                  apply: { stun: 0.4 },
                  crit: { stun: 0.8 }, tags: ['damage', 'mobility', 'aoe'], desc: 'Salta na área do alvo; a aterrissagem fere e atordoa por 0,4 s (pode ser esquivada).' },
  tailSwipe:    { slot: 'special', name: 'Rabada', kind: 'aoeSelf', dmg: 'physical', power: 20, cost: 24, cast: 0.35, radius: 34, knock: 110, vfx: 'swipe',
                  crit: { knockMult: 2 }, tags: ['damage', 'aoe', 'melee', 'peel'], desc: 'Golpe giratório com a cauda que joga para longe todos ao redor (ótimo para proteger aliados).' },
  agileRetreat: { slot: 'special', name: 'Recuo Ágil', kind: 'retreat', dmg: null, power: 0, cost: 21, cast: 0.1, dashDist: 80, shield: 18, reactive: true, vfx: 'dash',
                  tags: ['defensive', 'mobility', 'evasive'], desc: 'Salta para longe do inimigo e ganha um escudo de 15% da vida. Também serve para escapar de um ataque anunciado.' },
  stomp:        { slot: 'special', name: 'Pisão', kind: 'aoeSelf', dmg: 'elemental', power: 20, cost: 28, cast: 0.5, radius: 42, vfx: 'quake',
                  apply: { status: 'slowed', dur: 2 },
                  names: ELEM_NAMES('Pisão Encharcado', 'Pisão Trovejante', 'Pisão Ígneo', 'Tremor'),
                  crit: { stun: 0.6 }, tags: ['damage', 'aoe', 'melee'], desc: 'Pisão elemental que deixa os inimigos próximos Lentos.' },
  whirl:        { slot: 'special', name: 'Redemoinho', kind: 'spin', dmg: 'physical', power: 8, cost: 31, cast: 0.2, radius: 28, duration: 1.2, tick: 0.3, pullIn: 30, vfx: 'swipe',
                  crit: { status: 'bleeding', dur: 2 }, tags: ['damage', 'aoe', 'melee'], desc: 'Gira por 1,2 s atingindo tudo ao redor várias vezes e puxando os inimigos para perto.' },
  fortify:      { slot: 'special', name: 'Enraizar', kind: 'selfBuff', dmg: null, power: 0, cost: 21, cast: 0.2, vfx: 'shield',
                  apply: { status: 'fortified', dur: 4, healPct: 0.1 },
                  tags: ['defensive', 'selfheal'], desc: 'Fica Enraizado por 4 s (' + stDown(STATUS_TUNING.fortified.taken) + ' de dano recebido, imune a empurrões) e recupera 10% da vida.' },
  elementalTrail:{ slot: 'special', name: 'Rastro', kind: 'trail', dmg: 'elemental', power: 4, cost: 28, cast: 0.2, duration: 4, vfx: 'zone',
                  names: ELEM_NAMES('Rastro de Espuma', 'Rastro Faiscante', 'Rastro de Fogo', 'Rastro de Lama'),
                  tags: ['zone', 'mobility'], desc: 'Por 4 s, corre mais rápido e deixa um rastro elemental que fere e marca os inimigos.' },
  ambush:       { slot: 'special', name: 'Emboscada', kind: 'stealth', dmg: null, power: 0, cost: 27, cast: 0.2, duration: 2, vfx: 'smoke',
                  tags: ['trick', 'mobility', 'evasive'], desc: 'Fica Oculto por 2 s (não pode ser alvo e os inimigos perdem a mira); o próximo ataque é crítico com +50% de dano.' },
  dive:         { slot: 'special', name: 'Mergulho', kind: 'dive', dmg: 'physical', power: 26, cost: 29, cast: 0.3, range: 150, radius: 22, duration: 0.8, vfx: 'splash',
                  apply: { stun: 0.5 },
                  tags: ['damage', 'mobility', 'cc'], desc: 'Submerge (intocável) e emerge sob o alvo, jogando-o para cima (atordoa por 0,5 s).' },
  swoop:        { slot: 'special', name: 'Voo Rasante', kind: 'swoop', dmg: 'physical', power: 22, cost: 24, cast: 0.25, range: 140, knock: 60, vfx: 'wind',
                  crit: { knockMult: 2 }, tags: ['damage', 'mobility'], desc: 'Voa através do alvo e retorna (intocável durante o voo).' },
  grabThrow:    { slot: 'special', name: 'Agarrar e Arremessar', kind: 'grab', dmg: 'physical', power: 22, cost: 31, cast: 0.4, range: 16, vfx: 'impact',
                  crit: { stun: 0.8 }, tags: ['damage', 'control', 'melee'], desc: 'Agarra e arremessa o alvo. A distância depende da Força do monstro e do Peso do alvo; bater em obstáculos causa dano extra e atordoa.' },
  shadowStep:   { slot: 'special', name: 'Passo Sombrio', kind: 'blink', dmg: 'physical', power: 20, cost: 24, cast: 0.3, range: 160, sure: true, vfx: 'slash',
                  crit: { status: 'bleeding', dur: 3 }, tags: ['damage', 'mobility'], desc: 'Teleporta-se para as costas do alvo e ataca (o golpe não pode ser esquivado).' },
  guardAlly:    { slot: 'special', name: 'Proteger', kind: 'guard', dmg: null, power: 0, cost: 21, cast: 0.2, range: 150, duration: 6, share: 0.6, vfx: 'shield',
                  tags: ['guard', 'defensive'], desc: 'Liga-se ao aliado em mais perigo por 6 s e recebe 60% do dano que ele sofreria.' },
  stoneWall:    { slot: 'special', name: 'Muralha', kind: 'wall', dmg: null, power: 0, cost: 31, cast: 0.5, range: 120, duration: 7, vfx: 'quake',
                  tags: ['wall', 'defensive'], desc: 'Ergue uma muralha de pedra entre a equipe e os inimigos por 7 s: bloqueia projéteis e passagem.' },
  counterStance:{ slot: 'special', name: 'Contra-golpe', kind: 'counter', dmg: 'physical', power: 18, cost: 21, cast: 0.1, duration: 2.5, vfx: 'slash',
                  tags: ['evasive', 'defensive', 'melee'], desc: 'Por 2,5 s, esquiva golpes corpo a corpo e revida cada um com um golpe que atordoa por 0,4 s.' },
  rejuvenate:   { slot: 'special', name: 'Renovar', kind: 'hot', dmg: null, power: 18, cost: 30, cast: 0.5, range: 150, duration: 6, count: 2, vfx: 'heal',
                  tags: ['heal', 'hot'], desc: 'Os 2 aliados mais feridos regeneram ao longo de 6 s (cada um, cerca de 75% de uma cura de alvo único).' },
  hook:         { slot: 'special', name: 'Gancho', kind: 'hook', dmg: 'physical', power: 14, cost: 28, cast: 0.4, range: 170, speed: 340, vfx: 'hook',
                  apply: { status: 'rooted', dur: 1 }, tags: ['control', 'ranged', 'pull'], desc: 'Lança um gancho que puxa o alvo até este monstro e o deixa Preso por 1 s (tira curandeiros e atiradores de trás).' },
  rootSnare:    { slot: 'special', name: 'Raízes', kind: 'aoeTarget', dmg: 'physical', power: 8, cost: 27, cast: 0.4, range: 170, radius: 40, delay: 0.5, vfx: 'roots',
                  apply: { status: 'rooted', dur: 2.5 }, tags: ['control', 'aoe', 'ranged'], desc: 'Raízes brotam na área do alvo: os inimigos ali ficam Presos por 2,5 s.' },
  trap:         { slot: 'special', name: 'Armadilha', kind: 'trap', dmg: 'physical', power: 14, cost: 18, cast: 0.3, range: 160, radius: 14, duration: 12, vfx: 'trap',
                  apply: { status: 'rooted', dur: 2 }, tags: ['control', 'trick'], desc: 'Esconde uma armadilha no caminho do alvo: o primeiro inimigo que pisar nela fica Preso por 2 s.' },
  reflexes:     { slot: 'special', name: 'Reflexos', kind: 'selfBuff', dmg: null, power: 0, cost: 20, cast: 0.1, vfx: 'wind',
                  apply: { status: 'evasive', dur: 4 }, tags: ['evasive', 'defensive'], desc: 'Por 4 s: +' + Math.round(STATUS_TUNING.evasive.dodge * 100) + '% de esquiva, e esquiva todos os ataques anunciados.' },
  smokeScreen:  { slot: 'special', name: 'Cortina de Fumaça', kind: 'smoke', dmg: null, power: 0, cost: 27, cast: 0.2, radius: 55, duration: 5, vfx: 'smoke',
                  tags: ['evasive', 'defensive', 'zone'], desc: 'Nuvem de fumaça por 5 s: aliados dentro esquivam 40% dos ataques à distância e não podem ser mirados de longe.' },
  phantomStep:  { slot: 'special', name: 'Passo Fantasma', kind: 'phase', dmg: null, power: 0, cost: 17, cast: 0, dashDist: 70, duration: 0.45, reactive: true, vfx: 'smoke',
                  tags: ['evasive', 'reactive'], desc: 'Reação: quando um ataque anunciado vem na sua direção, some e reaparece ao lado (fica intangível por um instante).' },
  mirror:       { slot: 'special', name: 'Espelho', kind: 'selfBuff', dmg: null, power: 0, cost: 22, cast: 0.2, vfx: 'shield',
                  apply: { status: 'reflecting', dur: 3 }, tags: ['defensive', 'reflect'], desc: 'Por 3 s, projéteis que o atingiriam voltam para quem os lançou.' },
  quake:        { slot: 'special', name: 'Terremoto', kind: 'quake', dmg: 'physical', power: 18, cost: 36, cast: 0.5, radius: 62, knock: 30, propRange: 110, props: 3, vfx: 'quake',
                  apply: { status: 'slowed', dur: 2 }, crit: { stun: 0.6 },
                  tags: ['damage', 'aoe', 'melee', 'prop'], desc: 'Faz o chão tremer: fere e deixa Lentos os inimigos por perto e arremessa neles as pedras e caixotes ao redor (até 3).' },
  rockfall:     { slot: 'special', name: 'Desmoronamento', kind: 'aoeTarget', dmg: 'physical', power: 22, cost: 34, cast: 0.6, range: 170, radius: 34, delay: 1, vfx: 'rockfall', rocks: 3, rocksDur: 14,
                  apply: { stun: 0.5 }, tags: ['damage', 'aoe', 'ranged', 'cc'], desc: 'Derruba pedras numa área: após 1 s fere e atordoa quem estiver embaixo, e 3 pedras ficam no chão (bloqueiam passagem e projéteis e podem ser arremessadas).' },
  wave:         { slot: 'special', name: 'Onda', kind: 'wave', dmg: 'elemental', power: 16, cost: 32, cast: 0.4, range: 190, speed: 200, width: 14, knock: 90, pierce: true, vfx: 'wave',
                  names: ELEM_NAMES('Maremoto', 'Onda de Choque', 'Onda de Calor', 'Onda de Terra'),
                  ground: { r: 15, dur: 3.5, power: 2, every: 34 },
                  tags: ['damage', 'aoe', 'ranged', 'zone'], desc: 'Uma onda do elemento avança em linha: fere e empurra todos no caminho (quebra em obstáculos) e deixa o chão com o efeito do elemento por onde passa.' },
  caltrops:     { slot: 'special', name: 'Estrepes', kind: 'caltrops', dmg: null, power: 0, cost: 26, cast: 0.3, range: 150, radius: 42, duration: 8, vfx: 'trap',
                  tags: ['zone', 'control', 'debuff'], desc: 'Espalha estrepes numa área por 8 s: inimigos que passam por ela ficam Lentos e Sangrando.' },
  web:          { slot: 'special', name: 'Teia', kind: 'aoeTarget', dmg: 'physical', power: 6, cost: 30, cast: 0.4, range: 160, radius: 30, delay: 0.45, vfx: 'web', webZone: { r: 38, dur: 6 },
                  apply: { status: 'rooted', dur: 1.8 }, tags: ['control', 'aoe', 'ranged'], desc: 'Lança uma teia: quem estiver na área fica Preso por 1,8 s, e a teia fica no chão por 6 s deixando Lento quem passa.' },
  garden:       { slot: 'special', name: 'Jardim Vital', kind: 'garden', dmg: null, power: 0, cost: 32, cast: 0.6, count: 2, duration: 16, vfx: 'heal',
                  tags: ['heal', 'prop'], desc: 'Faz brotar 2 abóboras perto dos aliados mais feridos: quem comer recupera 25% da vida (só a própria equipe consegue comer).' },
  totem:        { slot: 'special', name: 'Totem Elemental', kind: 'totem', dmg: 'elemental', power: 7, cost: 30, cast: 0.5, range: 140, duration: 8, every: 1.5, reach: 70, vfx: 'zap',
                  names: ELEM_NAMES('Totem das Marés', 'Para-raios Vivo', 'Totem de Brasas', 'Totem de Pedra'),
                  tags: ['damage', 'ranged', 'zone'], desc: 'Ergue um totem do elemento por 8 s que dispara sozinho no inimigo mais perto (até 70 px) a cada 1,5 s; é um obstáculo e pode ser destruído.' },
  swap:         { slot: 'special', name: 'Troca de Lugar', kind: 'swap', dmg: null, power: 0, cost: 26, cast: 0.2, range: 170, radius: 60, duration: 2, shield: 14, vfx: 'smoke',
                  tags: ['guard', 'defensive'], desc: 'Troca de lugar com o aliado em perigo: ele some por um instante e ganha um escudo, e este monstro provoca os inimigos dali por 2 s.' },
  reap:         { slot: 'special', name: 'Ceifar', kind: 'aoeSelf', dmg: 'physical', power: 16, cost: 30, cast: 0.35, radius: 40, lifesteal: 0.35, vfx: 'swipe',
                  apply: { status: 'grievous', dur: 3 }, tags: ['damage', 'aoe', 'melee', 'selfheal'], desc: 'Golpe giratório que fere todos ao redor, recupera 35% do dano causado e deixa Ferida Profunda (-50% de cura) por 3 s.' },
  cocoon:       { slot: 'special', name: 'Casulo', kind: 'cocoon', dmg: null, power: 18, cost: 32, cast: 0.3, range: 150, duration: 2, vfx: 'shield',
                  tags: ['shield', 'heal'], desc: 'Envolve o aliado em mais perigo (ou a si mesmo) num casulo por 2 s: não recebe dano nem age; ao sair, recebe uma cura.' },

  // ---------------- v0.18: habilidades das funções de cada raça ----------------
  // Peixe: suporte de buffs e debuffs; dano ao longo do tempo de valor fixo (Toxina)
  jellySting:   { slot: 'basic', name: 'Ferrão de Água-viva', kind: 'melee', dmg: 'physical', power: 5, cost: 4, range: 18, vfx: 'toxin',
                  hit: { toxin: 1 }, crit: { toxin: 1 }, desc: 'Ferroada leve que aplica uma dose de Toxina a cada acerto (dano fixo por dose, que não depende de Força nem de Elemento).' },
  urchinVolley: { slot: 'special', name: 'Espinhos de Ouriço', kind: 'multiProjectile', dmg: 'physical', power: 5, cost: 26, cast: 0.4, range: 130, speed: 240, count: 5, spread: 12, vfx: 'urchin',
                  hit: { toxin: 1 }, tags: ['damage', 'ranged', 'aoe', 'dot'], desc: 'Dispara 5 espinhos em leque; cada acerto causa pouco dano e aplica uma dose de Toxina.' },
  inkSpray:     { slot: 'special', name: 'Jato de Tinta', kind: 'cone', dmg: null, power: 0, cost: 24, cast: 0.35, range: 72, angle: 56, vfx: 'ink',
                  apply: { status: 'blinded', dur: 3, status2: 'slowed', dur2: 3 }, tags: ['debuff', 'control', 'aoe'], desc: 'Esguicha tinta em cone: os inimigos atingidos ficam Cegos e Lentos por 3 s.' },
  currentHymn:  { slot: 'special', name: 'Hino da Correnteza', kind: 'buffAllies', dmg: null, power: 0, cost: 34, cast: 0.5, radius: 140, vfx: 'hymn',
                  apply: { status: 'enraged', dur: 4 }, tags: ['buff'], desc: 'Canta para a equipe: os aliados a até 140 px ficam Enfurecidos por 4 s (mais dano e mais velocidade).' },
  toxinGlands:  { slot: 'passive', name: 'Glândulas de Toxina', mods: { toxinBasic: 1, toxinDur: 1.3 }, desc: 'O ataque básico também aplica uma dose de Toxina, e as doses deste monstro duram 30% a mais.' },
  // Ave: atirador crítico; suporte de buffs de velocidade
  featherDart:  { slot: 'basic', name: 'Dardo de Pena', kind: 'projectile', dmg: 'physical', power: 6, cost: 4, range: 135, speed: 320, vfx: 'feather',
                  critAdd: 0.12, critDmg: 0.4, desc: 'Atira uma pena afiada: chance de crítico maior e críticos mais fortes.' },
  featherStorm: { slot: 'special', name: 'Tempestade de Penas', kind: 'multiProjectile', dmg: 'physical', power: 9, cost: 30, cast: 0.5, range: 150, speed: 290, count: 4, spread: 9, vfx: 'feather',
                  critAdd: 0.15, critDmg: 0.4, tags: ['damage', 'ranged', 'aoe'], desc: 'Dispara 4 penas em leque, com chance de crítico maior e críticos mais fortes.' },
  tailwind:     { slot: 'special', name: 'Vento a Favor', kind: 'buffAllies', dmg: null, power: 0, cost: 30, cast: 0.4, radius: 150, vfx: 'tailwind',
                  apply: { status: 'hasted', dur: 6, status2: 'energized', dur2: 6 }, tags: ['buff', 'energy'], desc: 'Uma corrente de vento empurra a equipe: os aliados a até 150 px ficam Acelerados e Energizados por 6 s.' },
  dawnSong:     { slot: 'special', name: 'Canto da Alvorada', kind: 'buffAllies', dmg: null, power: 0, cost: 24, cast: 0.5, radius: 150, vfx: 'song',
                  apply: { status: 'energized', dur: 8 }, cleanse: ['slowed', 'tired'], tags: ['buff', 'energy'], desc: 'Canto que desperta a equipe: os aliados a até 150 px ficam Energizados por 8 s e se livram de Lento e Cansado.' },
  airCurrents:  { slot: 'passive', name: 'Correntes de Ar', mods: { auraSpeed: 0.12 }, desc: 'O monstro e os aliados a até 110 px dele atacam e andam 12% mais rápido.' },
  // Réptil: lutador com escudos em si; venenos pela vida atual
  venomFang:    { slot: 'special', name: 'Presa Venenosa', kind: 'melee', dmg: 'physical', power: 18, cost: 24, cast: 0.35, range: 14, vfx: 'venom',
                  apply: { poison: 3 }, crit: { poison: 2 }, tags: ['damage', 'melee', 'dot'], desc: 'Morde e injeta 3 doses de veneno (cada dose tira 0,5% da vida atual por segundo).' },
  poisonSpit:   { slot: 'basic', name: 'Cuspe Venenoso', kind: 'projectile', dmg: 'physical', power: 5, cost: 5, range: 110, speed: 220, vfx: 'venom',
                  hit: { poison: 1 }, desc: 'Cospe veneno à distância: cada acerto aplica uma dose de veneno.' },
  venomCloud:   { slot: 'special', name: 'Nuvem Venenosa', kind: 'aoeTarget', dmg: 'physical', power: 6, cost: 30, cast: 0.5, range: 160, radius: 42, delay: 0.45, vfx: 'venomCloud',
                  apply: { poison: 2 }, tags: ['damage', 'aoe', 'ranged', 'dot'], desc: 'Solta uma nuvem venenosa numa área: os inimigos ali sofrem pouco dano e recebem 2 doses de veneno.' },
  scaleArmor:   { slot: 'special', name: 'Escamas Endurecidas', kind: 'selfBuff', dmg: null, power: 0, cost: 24, cast: 0.2, vfx: 'scales',
                  apply: { status: 'fortified', dur: 3, shield: 30, shieldDur: 5 }, tags: ['defensive', 'shield'], desc: 'Endurece as escamas: ganha um escudo em si mesmo e fica Enraizado por 3 s (metade do dano e imune a empurrões).' },
  reactiveScales: { slot: 'passive', name: 'Escamas Reativas', mods: { hitShield: 0.06, hitShieldCd: 4 }, desc: 'Ao levar um golpe, ganha um escudo de 6% da vida (no máximo a cada 4 s).' },
  // Canino: controlador de atordoar e silenciar (o roubo de vida vem da biologia)
  silencingHowl: { slot: 'special', name: 'Uivo Silenciador', kind: 'aoeSelf', dmg: null, power: 0, cost: 28, cast: 0.4, radius: 75, interrupt: true, vfx: 'howl',
                  apply: { status: 'silenced', dur: 1.8 }, tags: ['control', 'debuff', 'interrupt', 'aoe'], desc: 'Uivo que corta o ar: os inimigos a até 75 px ficam Silenciados por 1,8 s (e quem estava conjurando é interrompido).' },
  // Felino: assassino crítico; assassino de velocidade de ataque
  quickClaws:   { slot: 'basic', name: 'Garras Velozes', kind: 'melee', dmg: 'physical', power: 4.5, cost: 3, range: 13, atkSpdMult: 1.6, vfx: 'claws',
                  desc: 'Arranha muitas vezes por segundo: golpes fracos e muito rápidos (sofre com redução de dano fixa).' },
  precisePounce: { slot: 'special', name: 'Bote Preciso', kind: 'blink', dmg: 'physical', power: 24, cost: 27, cast: 0.3, range: 160, sure: true, vfx: 'pounce',
                  critAdd: 0.4, critDmg: 0.6, tags: ['damage', 'mobility'], desc: 'Salta nas costas do alvo e ataca com muito mais chance de crítico, e críticos bem mais fortes.' },
  huntRhythm:   { slot: 'special', name: 'Ritmo de Caça', kind: 'selfBuff', dmg: null, power: 0, cost: 22, cast: 0.1, vfx: 'rhythm',
                  apply: { status: 'hasted', dur: 6 }, tags: ['buff', 'selfbuff'], desc: 'Acelera o próprio ritmo: fica Acelerado por 6 s.' },
  lethalInstinct: { slot: 'passive', name: 'Instinto Letal', mods: { critAdd: 0.06, critDmg: 0.5 }, desc: '+6% de chance de crítico e críticos +50% mais fortes.' },
  // Fantasma: assassino de dano ao longo do tempo; controlador de medo e lentidão
  wither:       { slot: 'special', name: 'Definhar', kind: 'beam', dmg: null, power: 0, cost: 28, cast: 0.5, range: 160, vfx: 'wither',
                  apply: { status: 'withering', dur: 6 }, tags: ['debuff', 'dot'], desc: 'Faz o alvo Definhar por 6 s: ele perde vida cada vez mais depressa.' },
  soulHarvest:  { slot: 'special', name: 'Colheita de Almas', kind: 'beam', dmg: 'elemental', power: 8, cost: 30, cast: 0.4, range: 160, consumeDots: 1.5, vfx: 'harvest',
                  tags: ['damage', 'ranged', 'detonate'], desc: 'Colhe a alma do alvo: tudo o que faltava dos danos ao longo do tempo nele cai de uma vez, 50% mais forte.' },
  direPresence: { slot: 'passive', name: 'Presença Funesta', mods: { dotMult: 1.3 }, desc: 'Os danos ao longo do tempo que este monstro aplica causam 30% a mais.' },
  chillTouch:   { slot: 'basic', name: 'Toque Gélido', kind: 'melee', dmg: 'elemental', power: 7, cost: 5, range: 16, vfx: 'chill',
                  hit: { every: 2, status: 'slowed', dur: 2 }, crit: { status: 'feared', dur: 0.8 }, desc: 'Toque frio que causa dano elemental; a cada 2 acertos deixa o alvo Lento.' },
  // Aberração: tanque; assassino de tanques (ignora a Defesa)
  corrosiveBite: { slot: 'special', name: 'Mordida Corrosiva', kind: 'melee', dmg: 'physical', power: 22, cost: 27, cast: 0.35, range: 14, armorPen: 1, vfx: 'corrode',
                  apply: { status: 'armorBreak', dur: 4 }, tags: ['damage', 'melee', 'debuff'], desc: 'Mordida ácida que ignora toda a Defesa do alvo e o deixa com Defesa Reduzida.' },
  piercingStinger: { slot: 'basic', name: 'Ferrão Perfurante', kind: 'melee', dmg: 'physical', power: 7, cost: 5, range: 16, armorPen: 0.6, vfx: 'pierce',
                  desc: 'Ferroada que ignora 60% da Defesa do alvo.' },
  chitinPlates: { slot: 'passive', name: 'Placas Quitinosas', mods: { flatReduce: 2.5, defAdd: 0.05 }, desc: 'Placas duras tiram um valor fixo de cada golpe recebido (quem bate muitas vezes e fraco sofre mais) e dão +5% de Defesa.' },
  // Elemental: suporte de debuffs
  erosion:      { slot: 'special', name: 'Erosão', kind: 'aoeTarget', dmg: null, power: 0, cost: 28, cast: 0.5, range: 170, radius: 44, delay: 0.5, vfx: 'erosion',
                  apply: { status: 'armorBreak', dur: 4, status2: 'weakened', dur2: 4 }, tags: ['debuff', 'aoe', 'ranged'], desc: 'Desgasta uma área: os inimigos ali ficam com Defesa Reduzida e Enfraquecidos por 4 s.' },

  // ---------------- v0.45: cada parte com 2 habilidades só dela ----------------
  // (pedido do dono do jogo: "cada parte da biologia de cada raça tenha 2 magias diferentes umas das outras e jamais
  //  repetir"). Cada raça tem 40 habilidades diferentes (10 básicos, 10 passivas e 20 especiais), e estas nasceram para
  //  as partes que repetiam. Efeitos novos do golpe (hit): selfStatus/selfDur (em quem bate), allyStatus/allyDur/allyPct
  //  (num aliado: Regenerando no mais ferido, o resto no mais perto), allyShield (escudo de % da vida no aliado mais
  //  ferido), allyEnergy (energia no aliado com menos) e cleanseAlly (tira efeitos negativos de quem tem mais).
  // Peixe: debuffs nos básicos (o suporte enfraquece e o dano é a Toxina)
  suckerFin:    { slot: 'basic', name: 'Nadadeira Ventosa', kind: 'melee', dmg: 'physical', power: 5, cost: 4, range: 14, drain: 4, vfx: 'bite',
                  crit: { status: 'tired', dur: 2 }, desc: 'Gruda a ventosa no alvo: cada acerto rouba 4 de energia dele para este monstro.' },
  numbingFin:   { slot: 'basic', name: 'Nadadeira Entorpecente', kind: 'melee', dmg: 'physical', power: 6, cost: 4, range: 16, vfx: 'impact',
                  hit: { every: 3, status: 'tired', dur: 3 }, crit: { status: 'tired', dur: 3 }, desc: 'A cada 3 acertos, o alvo fica Cansado por 3 s (recupera menos energia).' },
  stingrayBarb: { slot: 'basic', name: 'Farpa de Arraia', kind: 'melee', dmg: 'physical', power: 6, cost: 4, range: 20, vfx: 'pierce',
                  hit: { every: 3, status: 'armorBreak', dur: 2.5 }, crit: { toxin: 1 }, desc: 'Farpa de longo alcance; a cada 3 acertos, o alvo fica com Defesa Reduzida por 2,5 s.' },
  dazzleFin:    { slot: 'basic', name: 'Véu Ofuscante', kind: 'melee', dmg: 'physical', power: 5, cost: 4, range: 22, vfx: 'whip',
                  hit: { every: 3, status: 'blinded', dur: 2 }, crit: { status: 'blinded', dur: 2 }, desc: 'As nadadeiras-véu brilham no golpe; a cada 3 acertos, o alvo fica Cego por 2 s.' },
  exposeCut:    { slot: 'basic', name: 'Corte Revelador', kind: 'melee', dmg: 'physical', power: 8, cost: 5, range: 14, atkSpdMult: 0.9, vfx: 'slash',
                  hit: { every: 3, status: 'exposed', dur: 3 }, crit: { status: 'bleeding', dur: 2 }, desc: 'Corta as escamas do alvo; a cada 3 acertos, ele fica Exposto por 3 s (recebe mais dano de todos).' },
  // Ave: tiros rápidos e críticos; o suporte de velocidade ajuda a equipe pelo ataque básico
  swiftFeather: { slot: 'basic', name: 'Pena Veloz', kind: 'projectile', dmg: 'physical', power: 4, cost: 3, range: 125, speed: 340, atkSpdMult: 1.35, vfx: 'feather',
                  crit: { doubleHit: true }, desc: 'Penas leves disparadas muito depressa (+35% de velocidade de ataque); no crítico, acerta duas vezes.' },
  updraft:      { slot: 'basic', name: 'Corrente Ascendente', kind: 'melee', dmg: 'physical', power: 6, cost: 4, range: 20, knock: 30, vfx: 'wind',
                  hit: { every: 3, allyEnergy: 12 }, desc: 'Bate as asas e levanta o vento; a cada 3 acertos, dá 12 de energia ao aliado com menos energia.' },
  razorFeather: { slot: 'basic', name: 'Pena Cortante', kind: 'projectile', dmg: 'physical', power: 6, cost: 5, range: 130, speed: 300, pierce: true, vfx: 'feather',
                  crit: { status: 'bleeding', dur: 2 }, desc: 'Pena afiada que atravessa e acerta todos os inimigos na linha.' },
  windFeather:  { slot: 'basic', name: 'Pena do Vento', kind: 'projectile', dmg: 'physical', power: 5, cost: 4, range: 130, speed: 300, vfx: 'feather',
                  hit: { every: 3, allyStatus: 'hasted', allyDur: 2 }, desc: 'Pena levada pelo vento; a cada 3 acertos, o aliado mais perto fica Acelerado por 2 s.' },
  raptorTalons: { slot: 'basic', name: 'Garras de Rapina', kind: 'melee', dmg: 'physical', power: 8, cost: 5, range: 14, critAdd: 0.1, critDmg: 0.3, vfx: 'slash',
                  crit: { status: 'bleeding', dur: 3 }, desc: 'Garras de ave de rapina: mais chance de crítico, críticos mais fortes, e o crítico faz Sangrar.' },
  // Réptil: lutador que se protege e envenena
  venomClaw:    { slot: 'basic', name: 'Garra Entorpecente', kind: 'melee', dmg: 'physical', power: 7, cost: 5, range: 14, vfx: 'slash',
                  hit: { every: 3, poison: 1, status: 'slowed', dur: 2 }, crit: { poison: 1 }, desc: 'A cada 3 acertos, injeta uma dose de veneno e deixa o alvo Lento por 2 s.' },
  armoredBlow:  { slot: 'basic', name: 'Golpe Couraçado', kind: 'melee', dmg: 'physical', power: 7, cost: 5, range: 13, knock: 25, vfx: 'impact',
                  hit: { every: 4, selfStatus: 'fortified', selfDur: 1.2 }, crit: { stun: 0.4 }, desc: 'A cada 4 acertos, fica Enraizado por 1,2 s (metade do dano e imune a empurrões).' },
  spineRake:    { slot: 'basic', name: 'Rasgo Espinhoso', kind: 'melee', dmg: 'physical', power: 6, cost: 4, range: 16, vfx: 'pierce',
                  hit: { every: 3, status: 'grievous', dur: 3 }, crit: { status: 'bleeding', dur: 2.5 }, desc: 'A cada 3 acertos, o alvo fica com Ferida Profunda por 3 s (recebe menos cura).' },
  stickyTongue: { slot: 'basic', name: 'Língua Grudenta', kind: 'melee', dmg: 'physical', power: 6, cost: 5, range: 36, vfx: 'whip',
                  hit: { every: 3, status: 'rooted', dur: 1 }, crit: { pull: 26 }, desc: 'Língua comprida que alcança longe; a cada 3 acertos, gruda o alvo no lugar (Preso por 1 s).' },
  heavyPaw:     { slot: 'basic', name: 'Patada Pesada', kind: 'melee', dmg: 'physical', power: 10, cost: 6, range: 12, atkSpdMult: 0.8, knock: 55, vfx: 'impact',
                  crit: { stun: 0.5 }, desc: 'Patadas lentas e pesadas que jogam o alvo longe.' },
  // Canino: lutador que rouba vida e controla
  thirstyClaw:  { slot: 'basic', name: 'Garra Sedenta', kind: 'melee', dmg: 'physical', power: 7, cost: 5, range: 14, lifesteal: 0.12, bleedBonus: 0.4, vfx: 'slash',
                  desc: 'Recupera 12% do dano como vida; em alvo Sangrando causa +40% e recupera mais.' },
  throatStrike: { slot: 'basic', name: 'Golpe na Garganta', kind: 'melee', dmg: 'physical', power: 7, cost: 5, range: 13, vfx: 'impact',
                  hit: { every: 4, status: 'silenced', dur: 1.2 }, crit: { status: 'silenced', dur: 1 }, desc: 'A cada 4 acertos, o alvo fica Silenciado por 1,2 s.' },
  pinDown:      { slot: 'basic', name: 'Prender no Chão', kind: 'melee', dmg: 'physical', power: 8, cost: 5, range: 13, atkSpdMult: 0.9, vfx: 'impact',
                  hit: { every: 4, status: 'rooted', dur: 1.2 }, crit: { stun: 0.4 }, desc: 'A cada 4 acertos, prende o alvo no chão (Preso por 1,2 s).' },
  spurKick:     { slot: 'basic', name: 'Esporão', kind: 'melee', dmg: 'physical', power: 8, cost: 5, range: 14, armorPen: 0.25, vfx: 'pierce',
                  crit: { stun: 0.6 }, desc: 'Golpe com os esporões que ignora 25% da Defesa; o crítico atordoa.' },
  trip:         { slot: 'basic', name: 'Rasteira', kind: 'melee', dmg: 'physical', power: 7, cost: 5, range: 14, knock: 20, vfx: 'impact',
                  hit: { every: 3, status: 'slowed', dur: 2, status2: 'tired', dur2: 2 }, desc: 'A cada 3 acertos, derruba o alvo: Lento e Cansado por 2 s.' },
  rendClaws:    { slot: 'basic', name: 'Garras Dilacerantes', kind: 'melee', dmg: 'physical', power: 7, cost: 5, range: 14, lifesteal: 0.1, vfx: 'slash',
                  hit: { every: 3, status: 'grievous', dur: 3 }, desc: 'Recupera 10% do dano como vida; a cada 3 acertos, deixa Ferida Profunda por 3 s.' },
  // Felino: assassino crítico e de velocidade de ataque
  preciseSwipe: { slot: 'basic', name: 'Patada Precisa', kind: 'melee', dmg: 'physical', power: 7, cost: 4, range: 14, critAdd: 0.12, critDmg: 0.35, vfx: 'slash',
                  desc: 'Patada certeira: mais chance de crítico e críticos mais fortes.' },
  weakSpot:     { slot: 'basic', name: 'Ponto Fraco', kind: 'melee', dmg: 'physical', power: 6, cost: 4, range: 14, critAdd: 0.08, vfx: 'pierce',
                  crit: { status: 'exposed', dur: 4 }, desc: 'Procura o ponto fraco: mais chance de crítico, e o crítico deixa o alvo Exposto por 4 s.' },
  twinClaws:    { slot: 'basic', name: 'Garras Gêmeas', kind: 'melee', dmg: 'physical', power: 4.5, cost: 3, range: 13, atkSpdMult: 1.15, critAdd: 0.06, vfx: 'claws',
                  crit: { doubleHit: true }, desc: 'Golpes rápidos com as duas patas; no crítico, acerta duas vezes.' },
  deepCut:      { slot: 'basic', name: 'Corte Profundo', kind: 'melee', dmg: 'physical', power: 8, cost: 5, range: 14, atkSpdMult: 0.9, bleedBonus: 0.35, vfx: 'slash',
                  crit: { status: 'bleeding', dur: 3 }, desc: 'Corte fundo: em alvo Sangrando causa +35%; o crítico faz Sangrar.' },
  rhythmClaws:  { slot: 'basic', name: 'Garras Ritmadas', kind: 'melee', dmg: 'physical', power: 5, cost: 3, range: 13, atkSpdMult: 1.2, vfx: 'claws',
                  hit: { every: 5, selfStatus: 'hasted', selfDur: 1.2 }, desc: 'Golpes rápidos (+20%); a cada 5 acertos, fica Acelerado por 1,2 s.' },
  finishingSwipe:{ slot: 'basic', name: 'Patada Final', kind: 'melee', dmg: 'physical', power: 6.5, cost: 4, range: 14, execute: { below: 0.3, bonus: 0.6, quiet: true }, vfx: 'slash',
                  desc: 'Feita para acabar a caçada: +60% de dano em alvos com menos de 30% da vida.' },
  mesmerClaw:   { slot: 'basic', name: 'Garra Hipnótica', kind: 'melee', dmg: 'physical', power: 6, cost: 4, range: 14, critAdd: 0.08, vfx: 'slash',
                  crit: { stun: 0.6 }, desc: 'As garras místicas confundem o alvo: mais chance de crítico, e o crítico atordoa por 0,6 s.' },
  saberThrust:  { slot: 'special', name: 'Estocada de Sabre', kind: 'melee', dmg: 'physical', power: 24, cost: 27, cast: 0.35, range: 16, armorPen: 0.3, critAdd: 0.2, critDmg: 0.4, vfx: 'bite',
                  apply: { status: 'bleeding', dur: 3 }, tags: ['damage', 'melee'], desc: 'Crava as presas de sabre: ignora 30% da Defesa, tem muito mais chance de crítico e faz o alvo Sangrar.' },
  sprintStrike: { slot: 'special', name: 'Arrancada', kind: 'dash', dmg: 'physical', power: 20, cost: 24, cast: 0.2, range: 160, knock: 40, critAdd: 0.25, critDmg: 0.3, vfx: 'impact',
                  crit: { status: 'bleeding', dur: 3 }, tags: ['damage', 'mobility', 'melee'], desc: 'Dispara até o alvo e golpeia com muito mais chance de crítico.' },
  acroLeap:     { slot: 'special', name: 'Salto Acrobático', kind: 'retreat', dmg: null, power: 0, cost: 20, cast: 0.1, dashDist: 90, nextCrit: true, reactive: true, vfx: 'dash',
                  tags: ['mobility', 'evasive', 'trick'], desc: 'Salta para longe do inimigo, e o próximo ataque é crítico com +50% de dano. Também serve para escapar de um ataque anunciado.' },
  // Réptil (cabeça): o giro do crocodilo
  deathRoll:    { slot: 'special', name: 'Giro Mortal', kind: 'melee', dmg: 'physical', power: 22, cost: 28, cast: 0.4, range: 14, vfx: 'bite',
                  apply: { stun: 0.8, status: 'bleeding', dur: 3 }, crit: { stun: 1.1 }, tags: ['damage', 'melee', 'control', 'cc'], desc: 'Morde e gira com o alvo: ele fica atordoado por 0,8 s e Sangrando.' },
  // Fantasma: o dano ao longo do tempo e o medo também no ataque básico
  witherTouch:  { slot: 'basic', name: 'Toque Definhante', kind: 'melee', dmg: 'elemental', power: 6, cost: 5, range: 16, armorPen: 0.15, vfx: 'burst',
                  hit: { every: 3, status: 'withering', dur: 2.5 }, desc: 'Toque frio; a cada 3 acertos, o alvo fica Definhando por 2,5 s.' },
  shackles:     { slot: 'basic', name: 'Grilhões', kind: 'melee', dmg: 'elemental', power: 6, cost: 5, range: 30, armorPen: 0.15, vfx: 'whip',
                  hit: { every: 3, status: 'rooted', dur: 1 }, crit: { status: 'slowed', dur: 2 }, desc: 'Correntes fantasmas de longo alcance; a cada 3 acertos, prendem o alvo (Preso por 1 s).' },
  shadowRake:   { slot: 'basic', name: 'Garra Sombria', kind: 'melee', dmg: 'elemental', power: 7, cost: 5, range: 14, armorPen: 0.15, vfx: 'slash',
                  hit: { every: 3, status: 'bleeding', dur: 2.5 }, desc: 'Garras de sombra (dano elemental); a cada 3 acertos, o alvo Sangra.' },
  chillMist:    { slot: 'basic', name: 'Névoa Gélida', kind: 'projectile', dmg: 'elemental', power: 5, cost: 5, range: 115, speed: 180, armorPen: 0.15, vfx: 'orb',
                  hit: { every: 2, status: 'slowed', dur: 1.5 }, desc: 'Sopro de névoa fria à distância; a cada 2 acertos, deixa o alvo Lento.' },
  reaperTouch:  { slot: 'basic', name: 'Toque Ceifador', kind: 'melee', dmg: 'elemental', power: 6, cost: 5, range: 14, armorPen: 0.15, execute: { below: 0.3, bonus: 0.7, quiet: true }, vfx: 'burst',
                  desc: 'Toque de mãos de osso: +70% de dano em alvos com menos de 30% da vida.' },
  wailBolt:     { slot: 'basic', name: 'Lamento', kind: 'projectile', dmg: 'elemental', power: 6, cost: 6, range: 120, speed: 200, armorPen: 0.15, vfx: 'orb',
                  hit: { every: 4, status: 'feared', dur: 0.8 }, desc: 'Um lamento que voa até o alvo; a cada 4 acertos, ele fica Apavorado por 0,8 s.' },
  dreadLaugh:   { slot: 'special', name: 'Riso Macabro', kind: 'aoeSelf', dmg: null, power: 0, cost: 30, cast: 0.4, radius: 65, vfx: 'roar',
                  apply: { status: 'feared', dur: 1.1 }, tags: ['control', 'cc', 'aoe'], desc: 'Uma gargalhada de gelar o sangue: os inimigos por perto ficam Apavorados por 1,1 s.' },
  // Deus: o ataque básico cura, protege, dá energia e purifica a equipe
  thousandHands:{ slot: 'basic', name: 'Mil Mãos', kind: 'melee', dmg: 'physical', power: 4.5, cost: 3, range: 14, atkSpdMult: 1.35, vfx: 'impact',
                  hit: { every: 4, healAlly: 1 }, desc: 'Muitos braços golpeiam depressa (+35% de velocidade de ataque); a cada 4 acertos, cura o aliado mais ferido no dano do golpe.' },
  holyTouch:    { slot: 'basic', name: 'Toque Sagrado', kind: 'melee', dmg: 'elemental', power: 6, cost: 5, range: 14, vfx: 'burst',
                  hit: { every: 4, allyStatus: 'regen', allyDur: 2.5, allyPct: 0.012 }, desc: 'Golpe de luz; a cada 4 acertos, o aliado mais ferido fica Regenerando por 2,5 s.' },
  wardWing:     { slot: 'basic', name: 'Asa Protetora', kind: 'melee', dmg: 'physical', power: 6, cost: 5, range: 20, knock: 30, vfx: 'wind',
                  hit: { every: 3, allyShield: 0.05 }, desc: 'Bate as asas sagradas; a cada 3 acertos, o aliado mais ferido ganha um escudo de 5% da vida.' },
  challengeStrike:{ slot: 'basic', name: 'Golpe do Desafio', kind: 'melee', dmg: 'physical', power: 7, cost: 5, range: 13, knock: 20, vfx: 'impact',
                  hit: { every: 3, status: 'taunted', dur: 1.5 }, desc: 'Golpe que desafia o alvo; a cada 3 acertos, ele fica Provocado por 1,5 s (só ataca este monstro).' },
  energyTouch:  { slot: 'basic', name: 'Toque Energizante', kind: 'melee', dmg: 'elemental', power: 6, cost: 4, range: 14, vfx: 'burst',
                  hit: { every: 2, allyEnergy: 8 }, desc: 'A cada 2 acertos, dá 8 de energia ao aliado com menos energia.' },
  cleansingTouch:{ slot: 'basic', name: 'Toque Purificador', kind: 'melee', dmg: 'elemental', power: 6, cost: 5, range: 14, vfx: 'burst',
                  hit: { every: 4, cleanseAlly: 1 }, desc: 'A cada 4 acertos, tira um efeito negativo do aliado (ou de si mesmo) que tem mais.' },
  graceHalo:    { slot: 'special', name: 'Halo da Graça', kind: 'hot', dmg: null, power: 11, cost: 36, cast: 0.6, range: 150, duration: 5, count: 6, vfx: 'heal',
                  tags: ['heal', 'hot'], desc: 'Todos os aliados feridos regeneram ao longo de 5 s (cada um, cerca de 45% de uma cura de alvo único).' },
  // Aberração: tanque que fura tanques
  crusherClaw:  { slot: 'basic', name: 'Pinça Esmagadora', kind: 'melee', dmg: 'physical', power: 9, cost: 6, range: 14, atkSpdMult: 0.85, armorPen: 0.5, vfx: 'impact',
                  hit: { every: 3, status: 'armorBreak', dur: 2.5 }, desc: 'Esmaga com a pinça, ignorando metade da Defesa; a cada 3 acertos, deixa Defesa Reduzida por 2,5 s.' },
  lopsidedBlow: { slot: 'basic', name: 'Golpe Desigual', kind: 'melee', dmg: 'physical', power: 9, cost: 6, range: 14, atkSpdMult: 0.85, armorPen: 0.3, knock: 45, vfx: 'impact',
                  hit: { splash: 22 }, desc: 'O braço maior acerta o alvo e quem estiver colado nele (metade do dano a até 22 px).' },
  slimeSlap:    { slot: 'basic', name: 'Tapa Gosmento', kind: 'melee', dmg: 'physical', power: 7, cost: 5, range: 16, armorPen: 0.3, vfx: 'burst',
                  hit: { every: 2, status: 'slowed', dur: 1.5 }, crit: { status: 'rooted', dur: 1 }, desc: 'Gosma grudenta: a cada 2 acertos, deixa o alvo Lento.' },
  corrodeClaw:  { slot: 'basic', name: 'Garra Corrosiva', kind: 'melee', dmg: 'physical', power: 7, cost: 5, range: 14, armorPen: 0.5, vfx: 'slash',
                  hit: { every: 3, status: 'grievous', dur: 2.5 }, desc: 'Garras tortas com ácido: ignoram metade da Defesa; a cada 3 acertos, deixam Ferida Profunda.' },
  // Elemental: magia e debuffs no ataque básico
  erodeTouch:   { slot: 'basic', name: 'Toque Erosivo', kind: 'melee', dmg: 'elemental', power: 7, cost: 5, range: 14, vfx: 'burst',
                  hit: { every: 3, status: 'armorBreak', dur: 2.5 }, desc: 'Golpe elemental que desgasta: a cada 3 acertos, Defesa Reduzida por 2,5 s.' },
  drainSpark:   { slot: 'basic', name: 'Faísca Drenante', kind: 'projectile', dmg: 'elemental', power: 6, cost: 5, range: 120, speed: 260, drain: 3, vfx: 'orb',
                  desc: 'Disparo elemental que rouba 3 de energia do alvo a cada acerto.' },
  crystalShard: { slot: 'basic', name: 'Estilhaço Cristalino', kind: 'projectile', dmg: 'elemental', power: 6, cost: 6, range: 125, speed: 280, pierce: true, vfx: 'orb',
                  desc: 'Estilhaço do elemento que atravessa e acerta todos os inimigos na linha.' },
  seismicFist:  { slot: 'basic', name: 'Punho Sísmico', kind: 'melee', dmg: 'elemental', power: 9, cost: 6, range: 14, atkSpdMult: 0.85, knock: 40, vfx: 'impact',
                  hit: { every: 3, status: 'slowed', dur: 2 }, desc: 'Socos lentos e pesados do elemento; a cada 3 acertos, deixam o alvo Lento.' },
  sapLash:      { slot: 'basic', name: 'Açoite Sugador', kind: 'melee', dmg: 'elemental', power: 6, cost: 5, range: 30, vfx: 'whip',
                  hit: { every: 3, status: 'weakened', dur: 2.5 }, desc: 'Tentáculo do elemento de longo alcance; a cada 3 acertos, deixa o alvo Enfraquecido.' },
  // Humanoide: arremesso e martelo
  bolas:        { slot: 'basic', name: 'Boleadeira', kind: 'projectile', dmg: 'physical', power: 5, cost: 5, range: 120, speed: 240, vfx: 'pebble',
                  hit: { every: 2, status: 'slowed', dur: 1.5 }, crit: { status: 'rooted', dur: 1 }, desc: 'Arremessa a boleadeira: a cada 2 acertos, enrola as pernas do alvo (Lento).' },
  warHammer:    { slot: 'basic', name: 'Martelo de Guerra', kind: 'melee', dmg: 'physical', power: 11, cost: 6, range: 14, atkSpdMult: 0.75, knock: 60, vfx: 'impact',
                  hit: { every: 3, stun: 0.4 }, crit: { stun: 0.6 }, desc: 'Marteladas lentas e pesadas; a cada 3 acertos, atordoa por 0,4 s.' },
  // Criatura Mítica: tiros críticos e magia
  dragonSpark:  { slot: 'basic', name: 'Faísca de Dragão', kind: 'projectile', dmg: 'elemental', power: 7, cost: 5, range: 130, speed: 280, critAdd: 0.1, critDmg: 0.3, vfx: 'orb',
                  names: ELEM_NAMES('Gota de Dragão', 'Faísca de Dragão', 'Brasa de Dragão', 'Seixo de Dragão'),
                  desc: 'Disparo elemental de dragão: mais chance de crítico e críticos mais fortes.' },
  prismFeather: { slot: 'basic', name: 'Pena Prismática', kind: 'projectile', dmg: 'elemental', power: 6, cost: 5, range: 130, speed: 290, vfx: 'feather',
                  hit: { ricochet: 70 }, desc: 'Pena do elemento que ricocheteia num segundo inimigo por perto (metade do dano).' },
  royalTalon:   { slot: 'basic', name: 'Garra Real', kind: 'melee', dmg: 'physical', power: 9, cost: 5, range: 15, armorPen: 0.2, critAdd: 0.1, critDmg: 0.4, vfx: 'slash',
                  desc: 'Garras majestosas: ignoram 20% da Defesa, com mais chance de crítico e críticos mais fortes.' },
  hoofKick:     { slot: 'basic', name: 'Coice', kind: 'melee', dmg: 'physical', power: 9, cost: 5, range: 14, knock: 70, vfx: 'impact',
                  hit: { every: 3, stun: 0.4 }, desc: 'Coice que joga o alvo longe; a cada 3 acertos, atordoa por 0,4 s.' },
};

for (const id in ABILITIES) ABILITIES[id].id = id;

// ---------------------------------------------------------
// A FUNÇÃO do monstro sai da BUILD, não do corpo: cada habilidade escolhida
// puxa a build para uma ou mais funções (tank, support, striker, ranged,
// controller). A soma das 4 habilidades, dos traços e dos reforços de DNA
// decide a função (monsterRole em js/monster.js). A função não dá atributos:
// o que o monstro faz vem das próprias peças da build.
// ---------------------------------------------------------
const BUILD_ROLE = {
  // ataques básicos
  claw: { striker: 1 }, punch: { striker: 0.6, tank: 0.3 }, finSlap: { controller: 0.5, tank: 0.3 },
  sting: { striker: 0.6, controller: 0.4 }, peck: { striker: 1 }, whip: { controller: 0.7, striker: 0.3 },
  elementalBolt: { ranged: 1 }, spectralOrb: { ranged: 0.8, controller: 0.3 }, pebbleToss: { ranged: 1 },
  elementalTouch: { striker: 0.8 }, wingBuffet: { controller: 0.6, striker: 0.3 }, tentacleLash: { controller: 0.8 },
  bladeArm: { striker: 1 }, chainLash: { controller: 0.7, striker: 0.3 }, lifePulse: { support: 1.2 }, shieldBash: { tank: 1.2 },
  // passivas
  shell: { tank: 1.2 }, thickHide: { tank: 1.2 }, regeneration: { tank: 0.6, support: 0.2 }, slippery: { tank: 0.3 },
  hotBlood: { striker: 1.2 }, heavyBody: { tank: 1.3 }, thorns: { tank: 1 }, elementalAura: { controller: 0.8, ranged: 0.4 },
  conduit: { controller: 0.8 }, hunter: { striker: 1.2 }, ethereal: { tank: 0.5 }, braveHeart: { striker: 0.8, tank: 0.4 },
  agility: { striker: 0.6 }, adaptive: { tank: 0.5 }, divinePresence: { support: 1.4 }, unstable: { striker: 0.5 },
  keenEyes: { ranged: 1.2 }, lightFrame: { striker: 0.8 }, ironWill: { tank: 1 }, scavenger: { striker: 0.3 },
  guardian: { tank: 1.4 }, imposing: { tank: 1.4 }, healingAura: { support: 1.4 }, predator: { striker: 1.2 },
  sniper: { ranged: 1.4 }, disruptor: { controller: 1.4 }, sixthSense: { ranged: 0.5, striker: 0.3 },
  // especiais
  fierceBite: { striker: 1 }, drillPeck: { striker: 0.8, controller: 0.3 }, headbutt: { striker: 0.5, controller: 0.6 },
  breath: { striker: 0.6, ranged: 0.4 }, jet: { ranged: 1 }, roar: { controller: 1, tank: 0.3 },
  hypnoGaze: { controller: 1.2 }, sonicScream: { controller: 0.7, striker: 0.4 }, telekinesis: { controller: 0.7, ranged: 0.5 },
  mindBeam: { ranged: 1 }, healingLight: { support: 1.2 }, soothingSong: { support: 1.2 }, purify: { support: 1.1 },
  meteor: { ranged: 0.8, striker: 0.4 }, elementalStorm: { controller: 0.6, ranged: 0.5 }, blessing: { support: 1.3 },
  duplicate: { controller: 0.4 }, warCry: { support: 1 }, drain: { ranged: 0.6, striker: 0.4 },
  curse: { controller: 1.2 }, quillVolley: { ranged: 1 }, taunt: { tank: 1.4 },
  barrier: { support: 1.2, tank: 0.2 }, dome: { support: 1.1, tank: 0.4 }, sanctuary: { support: 1.2 }, mercyStrike: { striker: 1.2 },
  frenzy: { striker: 1 }, markPrey: { controller: 0.6, ranged: 0.4 }, snipe: { ranged: 1.2 },
  chainBolt: { ranged: 1 }, terror: { controller: 1.2 }, blindingFlash: { controller: 1 },
  vortex: { controller: 1.2 }, silenceSeal: { controller: 1.2 }, detonate: { ranged: 0.8, controller: 0.3 },
  flurry: { striker: 1 }, energyGift: { support: 1.2 }, charge: { striker: 1 },
  crushingLeap: { striker: 0.8, tank: 0.2 }, tailSwipe: { striker: 0.5, tank: 0.5 }, agileRetreat: { ranged: 0.5 },
  stomp: { striker: 0.6, tank: 0.4 }, whirl: { striker: 1 }, fortify: { tank: 1.2 },
  elementalTrail: { controller: 0.6, ranged: 0.2 }, ambush: { striker: 0.8 }, dive: { striker: 0.7, controller: 0.3 },
  swoop: { striker: 1 }, grabThrow: { controller: 0.7, tank: 0.4 }, shadowStep: { striker: 1 },
  guardAlly: { tank: 1.3 }, stoneWall: { tank: 1.1, controller: 0.2 }, counterStance: { tank: 0.7, striker: 0.4 },
  rejuvenate: { support: 1.2 }, hook: { controller: 1 }, rootSnare: { controller: 1.1 },
  trap: { controller: 1 }, reflexes: { tank: 0.3 }, smokeScreen: { support: 0.4, controller: 0.4 },
  phantomStep: { ranged: 0.3 }, mirror: { tank: 0.8, controller: 0.3 },
  // (v0.14)
  vampTouch: { striker: 0.6, tank: 0.4 }, acidSpit: { ranged: 0.6, controller: 0.5 }, scatterShot: { ranged: 0.8, controller: 0.2 },
  bloodthirst: { striker: 1, tank: 0.3 }, generousHeart: { support: 1.3 }, elementalSteps: { controller: 1, ranged: 0.2 },
  toxicBody: { tank: 0.9, controller: 0.4 }, packInstinct: { striker: 1 }, terrainAffinity: { controller: 0.6, tank: 0.4 },
  channelBreath: { striker: 0.5, ranged: 0.4, controller: 0.3 }, elementRain: { ranged: 0.9, controller: 0.3 }, sporeCloud: { controller: 1.1, ranged: 0.2 },
  confusion: { controller: 1.2 }, vampBite: { striker: 0.8, tank: 0.4 }, plague: { controller: 1, ranged: 0.3 },
  lifeGift: { support: 1.2, tank: 0.3 }, healRain: { support: 1.3 }, bloodPact: { support: 0.8, striker: 0.5 },
  stickyBomb: { ranged: 0.8, striker: 0.3 }, quake: { striker: 0.6, tank: 0.4, controller: 0.2 }, rockfall: { controller: 0.7, ranged: 0.4, tank: 0.2 },
  wave: { ranged: 0.7, controller: 0.5 }, caltrops: { controller: 1, tank: 0.2 }, web: { controller: 1.1 },
  garden: { support: 1.2 }, totem: { ranged: 0.7, controller: 0.4 }, swap: { tank: 1.2, support: 0.3 },
  reap: { striker: 0.8, tank: 0.3 }, cocoon: { support: 1.1, tank: 0.3 },
  // (v0.18: funções das raças)
  jellySting: { controller: 0.6, striker: 0.4 }, urchinVolley: { controller: 0.6, ranged: 0.5 }, inkSpray: { controller: 1, support: 0.3 },
  currentHymn: { support: 1.4 }, toxinGlands: { controller: 0.8, striker: 0.4 },
  featherDart: { ranged: 1.1 }, featherStorm: { ranged: 1.2 }, tailwind: { support: 1.3 }, dawnSong: { support: 1.2 }, airCurrents: { support: 1.1 },
  venomFang: { striker: 0.7, controller: 0.4 }, poisonSpit: { ranged: 0.6, controller: 0.5 }, venomCloud: { controller: 0.9, ranged: 0.3 },
  scaleArmor: { tank: 1, striker: 0.2 }, reactiveScales: { tank: 1.1 },
  silencingHowl: { controller: 1.2 },
  quickClaws: { striker: 1.1 }, precisePounce: { striker: 1.2 }, huntRhythm: { striker: 1 }, lethalInstinct: { striker: 1.2 },
  wither: { controller: 0.8, striker: 0.5 }, soulHarvest: { striker: 0.8, ranged: 0.5 }, direPresence: { controller: 0.8, striker: 0.4 }, chillTouch: { controller: 0.7, striker: 0.3 },
  corrosiveBite: { striker: 1.1 }, piercingStinger: { striker: 1 }, chitinPlates: { tank: 1.3 },
  erosion: { controller: 1, support: 0.3 },
  // (v0.45: cada parte com 2 habilidades só dela)
  suckerFin: { controller: 0.6, support: 0.4 }, numbingFin: { controller: 0.8, support: 0.2 }, stingrayBarb: { controller: 0.6, striker: 0.4 },
  dazzleFin: { controller: 0.8, support: 0.2 }, exposeCut: { striker: 0.6, controller: 0.5 },
  swiftFeather: { ranged: 1.1 }, updraft: { support: 0.9, controller: 0.3 }, razorFeather: { ranged: 1 }, windFeather: { support: 0.8, ranged: 0.5 },
  raptorTalons: { striker: 1 },
  venomClaw: { striker: 0.6, controller: 0.5 }, armoredBlow: { tank: 1, striker: 0.3 }, spineRake: { striker: 0.6, controller: 0.5 },
  stickyTongue: { controller: 0.9 }, heavyPaw: { tank: 0.6, striker: 0.5 }, deathRoll: { striker: 0.7, controller: 0.6 },
  thirstyClaw: { striker: 0.9, tank: 0.2 }, throatStrike: { controller: 0.9, striker: 0.3 }, pinDown: { controller: 0.8, tank: 0.3 },
  spurKick: { striker: 0.9 }, trip: { controller: 0.8, striker: 0.2 }, rendClaws: { striker: 0.8, controller: 0.3 },
  preciseSwipe: { striker: 1.1 }, weakSpot: { striker: 0.8, controller: 0.3 }, twinClaws: { striker: 1.1 }, deepCut: { striker: 1.1 },
  rhythmClaws: { striker: 1.1 }, finishingSwipe: { striker: 1.1 }, mesmerClaw: { striker: 0.8, controller: 0.3 },
  saberThrust: { striker: 1.2 }, sprintStrike: { striker: 1 }, acroLeap: { striker: 0.6 },
  witherTouch: { controller: 0.6, striker: 0.5 }, shackles: { controller: 0.9 }, shadowRake: { striker: 0.8, controller: 0.2 },
  chillMist: { ranged: 0.7, controller: 0.5 }, reaperTouch: { striker: 0.9 }, wailBolt: { ranged: 0.6, controller: 0.6 }, dreadLaugh: { controller: 1.2 },
  thousandHands: { striker: 0.6, support: 0.5 }, holyTouch: { support: 1.1 }, wardWing: { support: 0.8, tank: 0.4 }, challengeStrike: { tank: 1.2 },
  energyTouch: { support: 1.1 }, cleansingTouch: { support: 1.1 }, graceHalo: { support: 1.2 },
  crusherClaw: { striker: 0.8, controller: 0.3 }, lopsidedBlow: { striker: 0.8, tank: 0.3 }, slimeSlap: { controller: 0.7, tank: 0.3 }, corrodeClaw: { striker: 0.9 },
  erodeTouch: { controller: 0.7, striker: 0.3 }, drainSpark: { ranged: 0.8, controller: 0.4 }, crystalShard: { ranged: 1 },
  seismicFist: { controller: 0.6, striker: 0.4 }, sapLash: { controller: 0.8 },
  bolas: { ranged: 0.7, controller: 0.4 }, warHammer: { striker: 0.7, tank: 0.4 },
  dragonSpark: { ranged: 1.1 }, prismFeather: { ranged: 1 }, royalTalon: { striker: 1.1 }, hoofKick: { striker: 0.6, controller: 0.4 },
};

// Fontes de ESQUIVA: esquivar não é de todo monstro. Só esquiva quem tem biologia,
// traço ou habilidade para isso (e a velocidade de movimento ainda pesa: lento quase
// não esquiva). Habilidades que dão esquiva (passivas ágeis e especiais evasivas):
const DODGE_ABILITIES = ['agility', 'lightFrame', 'sixthSense', 'slippery', 'agileRetreat', 'phantomStep', 'reflexes', 'smokeScreen', 'duplicate', 'ambush', 'shadowStep', 'counterStance', 'acroLeap'];

// FUNÇÕES-CHAVE: a resposta que cada habilidade dá às provas dos chefes (uma por comportamento). As forças de cada
// raça (FAMILIES[f].keys em js/data/families.js) são as que os leques dela oferecem e as outras são as fraquezas:
// montar a equipe é juntar raças que se completam. Qualquer monstro aplica efeitos no chefe (v0.18).
// Tiro e Magia contam só no ataque básico (o dano de todo momento); especiais de dano não têm função-chave.
// (v0.32: Golpes rápidos, Velocidade e Provocação, para as provas dos chefes do 51 ao 100)
const KEY_FUNCTIONS = {
  paralisia:       { name: 'Paralisia', color: '#ffd43b', answers: ['charge'], desc: 'atordoar, petrificar, apavorar, confundir ou silenciar: quebra o golpe carregado dos chefes' },
  cura:            { name: 'Cura', color: '#6dff8b', answers: ['pulse'], desc: 'curas nas especiais: seguram as ondas que ferem a equipe toda' },
  curaContinua:    { name: 'Cura contínua', color: '#9dffb8', answers: ['silence'], desc: 'cura na passiva ou no ataque básico: continua mesmo com a equipe silenciada' },
  purificacao:     { name: 'Purificação', color: '#8fe0ff', answers: ['noheal', 'toxic'], desc: 'tira efeitos negativos, como a Ferida Profunda do Miasma e as doses do ar tóxico' },
  protecao:        { name: 'Proteção', color: '#9fd8ff', answers: ['hunt', 'unstoppable', 'chaos'], desc: 'escudos, Proteger, Troca de Lugar e Casulo: salvam a presa da Caçada, aguentam o golpe que não se interrompe e os golpes imensos da Verdade' },
  ferimentos:      { name: 'Ferimentos', color: '#ff6b6b', answers: ['regen'], desc: 'sangrar, envenenar, Toxina e Definhar: cortam a regeneração' },
  quebra:          { name: 'Quebra de defesa', color: '#ffae5c', answers: ['shell'], desc: 'Defesa Reduzida: a única coisa que abre a carapaça' },
  enfraquecimento: { name: 'Enfraquecimento', color: '#c9a0ff', answers: ['enrage'], desc: 'enfraquecer: segura a fúria' },
  tiro:            { name: 'Tiro', color: '#e8e2cf', answers: ['thorns'], desc: 'ataque básico de dano à distância: bate sem encostar nos espinhos (o Pulso Vital, de quem cura, bate pouco)' },
  magia:           { name: 'Magia', color: '#b388ff', answers: ['ethereal'], desc: 'ataque básico de dano elemental: atravessa a forma etérea' },
  rajada:          { name: 'Golpes rápidos', color: '#bfe8ff', answers: ['hitshield'], desc: 'ataques muito rápidos ou que acertam várias vezes (e Acelerar a equipe): a couraça que só cede a muitos golpes quebra a tempo' },
  velocidade:      { name: 'Velocidade', color: '#7dffb0', answers: ['flee'], desc: 'investidas, saltos, Acelerar e deixar Lento: alcançam o chefe que foge o tempo todo' },
  provocacao:      { name: 'Provocação', color: '#ff7a3d', answers: ['crush'], desc: 'Provocar e chamar a atenção (Presença Imponente, Guardião): o tanque de muita vida segura o golpe que derrubaria qualquer outro' },
};
const KEY_IDS = Object.keys(KEY_FUNCTIONS);
// comportamento do chefe -> funções-chave que respondem (com Imparável, o golpe carregado pede Proteção, não Paralisia)
function mechKeys(type, mechs) {
  if (type === 'charge' && (mechs || []).some((m) => m.type === 'unstoppable')) type = 'unstoppable';
  return KEY_IDS.filter((k) => KEY_FUNCTIONS[k].answers.includes(type));
}
const ABILITY_KEYS = {
  punch: ['paralisia'], headbutt: ['paralisia'], hypnoGaze: ['paralisia'], sonicScream: ['paralisia'], telekinesis: ['paralisia'], terror: ['paralisia'],
  silenceSeal: ['paralisia'], confusion: ['paralisia'], dive: ['paralisia', 'velocidade'], crushingLeap: ['paralisia', 'velocidade'], rockfall: ['paralisia'],
  healingLight: ['cura'], rejuvenate: ['cura'], lifeGift: ['cura'], blessing: ['cura'], sanctuary: ['cura'], garden: ['cura'], soothingSong: ['cura'],
  lifePulse: ['curaContinua'], healingAura: ['curaContinua'], generousHeart: ['curaContinua'], divinePresence: ['curaContinua'],
  purify: ['purificacao'], healRain: ['purificacao'],
  barrier: ['protecao'], dome: ['protecao'], cocoon: ['protecao'], guardAlly: ['protecao'], swap: ['protecao'], guardian: ['protecao', 'provocacao'],
  claw: ['ferimentos'], sting: ['ferimentos'], vampBite: ['ferimentos'], quillVolley: ['ferimentos', 'rajada'], caltrops: ['ferimentos'], plague: ['ferimentos'],
  sporeCloud: ['ferimentos'], toxicBody: ['ferimentos'],
  curse: ['quebra'], drillPeck: ['quebra'], acidSpit: ['quebra', 'tiro'],
  roar: ['enfraquecimento'], tentacleLash: ['enfraquecimento'],
  pebbleToss: ['tiro'], elementalBolt: ['tiro', 'magia'], spectralOrb: ['tiro', 'magia'], scatterShot: ['tiro', 'magia'],
  elementalTouch: ['magia'], chainLash: ['magia'],
  // (v0.18)
  jellySting: ['ferimentos'], urchinVolley: ['ferimentos', 'rajada'], toxinGlands: ['ferimentos'], venomFang: ['ferimentos'], poisonSpit: ['ferimentos', 'tiro'],
  venomCloud: ['ferimentos'], wither: ['ferimentos'], silencingHowl: ['paralisia'], corrosiveBite: ['quebra'], erosion: ['quebra', 'enfraquecimento'],
  featherDart: ['tiro'], chillTouch: ['magia', 'velocidade'],
  // (v0.32) Golpes rápidos: ataques muito rápidos, que acertam várias vezes ou que aceleram a equipe
  quickClaws: ['rajada'], peck: ['rajada'], flurry: ['rajada'], featherStorm: ['rajada'],
  huntRhythm: ['rajada', 'velocidade'], warCry: ['rajada', 'velocidade'], tailwind: ['rajada', 'velocidade'],
  // Velocidade: investidas e saltos, correr mais e deixar o alvo Lento
  charge: ['velocidade'], swoop: ['velocidade'], shadowStep: ['velocidade'], precisePounce: ['velocidade'],
  airCurrents: ['velocidade'], agility: ['velocidade'], wingBuffet: ['velocidade'],
  // Provocação: Provocar e chamar a atenção dos inimigos
  taunt: ['provocacao'], imposing: ['provocacao'],
  // (v0.45) as habilidades novas de cada parte
  stingrayBarb: ['quebra'], swiftFeather: ['tiro', 'rajada'], razorFeather: ['tiro'], windFeather: ['tiro', 'velocidade'],
  venomClaw: ['ferimentos', 'velocidade'], deathRoll: ['paralisia', 'ferimentos'], throatStrike: ['paralisia'], trip: ['velocidade'],
  rhythmClaws: ['rajada', 'velocidade'], saberThrust: ['ferimentos'], sprintStrike: ['velocidade'],
  witherTouch: ['ferimentos', 'magia'], shackles: ['magia'], shadowRake: ['ferimentos', 'magia'], chillMist: ['tiro', 'magia', 'velocidade'],
  reaperTouch: ['magia'], wailBolt: ['tiro', 'magia', 'paralisia'], dreadLaugh: ['paralisia'],
  thousandHands: ['rajada'], holyTouch: ['curaContinua', 'magia'], wardWing: ['protecao'], challengeStrike: ['provocacao'],
  energyTouch: ['magia'], cleansingTouch: ['purificacao', 'magia'], graceHalo: ['cura'],
  crusherClaw: ['quebra'], slimeSlap: ['velocidade'],
  erodeTouch: ['quebra', 'magia'], drainSpark: ['tiro', 'magia'], crystalShard: ['tiro', 'magia'], seismicFist: ['magia', 'velocidade'], sapLash: ['enfraquecimento', 'magia'],
  bolas: ['tiro', 'velocidade'], warHammer: ['paralisia'],
  dragonSpark: ['tiro', 'magia'], prismFeather: ['tiro', 'magia'], hoofKick: ['paralisia'],
};
const abilityKeys = (id) => ABILITY_KEYS[id] || [];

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
  if (ab.power && ab.dmg) parts.push('Poder ' + fmtNum(ab.power, ab.lv > 1 ? 1 : 0) + (ab.hits ? ' x' + ab.hits : ''));
  if (ab.power && !ab.dmg && ab.kind && ab.kind.startsWith('heal')) parts.push('Cura ' + fmtNum(ab.power, ab.lv > 1 ? 1 : 0));
  if (ab.shield) parts.push('Escudo ' + fmtNum(ab.shield, ab.lv > 1 ? 1 : 0));
  parts.push('Energia ' + fmtNum(ab.cost, ab.lv > 1 ? 1 : 0));
  if (ab.cast) parts.push('Conjuração ' + fmtNum(ab.cast) + 's');
  if (ab.range) parts.push('Alcance ' + ab.range + ' px');
  if (ab.radius) parts.push('Raio ' + ab.radius + ' px');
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
  if (c.pull) out.push('puxa o alvo ' + (typeof pullDistance === 'function' ? Math.round(pullDistance(c.pull)) + ' px' : 'para perto'));
  if (c.statusDurMult) out.push('marca elemental dura ' + fmtNum(c.statusDurMult) + 'x mais');
  if (c.splash) out.push('respinga metade do dano nos inimigos a até ' + c.splash + ' px do alvo');
  if (c.regen) out.push('regeneração por ' + c.regen + 's');
  if (c.shieldPct) out.push('escudo de ' + Math.round(c.shieldPct * 100) + '% da vida');
  if (c.shield) out.push('escudo de ' + fmtNum(c.shield) + ' de poder');
  if (c.durMult) out.push('zona dura ' + fmtNum(c.durMult) + 'x mais');
  return out.join(', ');
}
