'use strict';
// =============================================================
// Descrições detalhadas das habilidades (no estilo das fichas de
// habilidade de MOBA): cabeçalho com custo, conjuração e alcance,
// texto com as palavras-chave destacadas e uma coluna de valores
// por aprimoramento (0 / 1 / 2 / 3), com o escalonamento pela
// Força ou pelo Elemento. Os números saem SEMPRE dos dados da
// habilidade (ABILITIES): mudou o dado, muda a descrição.
//
// Marcas no texto:
//   [D]            tipo de dano da habilidade ("dano físico" / "dano elemental")
//   [S:status]     nome do status, na cor dele (STATUS_DEFS)
//   [K:tipo:texto] palavra-chave (cura, escudo, energia, forca, elemento, defesa, marca, chao, esquiva, critico)
//   {campo.sub}    número tirado da habilidade (ex.: {apply.dur} = 2,5)
//   {campo:%}      em porcentagem (0.3 -> 30%)
//   {campo:+%}     bônus de um multiplicador (1.45 -> 45%)
//   {campo:-%}     redução de um multiplicador (0.8 -> 20%)
//   {ST.status.campo} força de um efeito (STATUS_TUNING em js/data/elements.js), com os mesmos formatos
// O dano de uma habilidade é Poder x (0,5 + atributo / 30): metade do Poder de base
// e Poder/30 por ponto de Força (físico) ou de Elemento (elemental, curas e zonas).
// =============================================================

const AB_TEXT = {
  // ---------------- ataques básicos ----------------
  claw: 'Ataca com as garras em golpes rápidos, causando [D] ao alvo. A cada {hit.every} acertos, o alvo fica [S:bleeding] por {hit.dur} s.',
  punch: 'Soca o alvo, causando [D] e empurrando-o. A cada {hit.every} acertos, o soco deixa o alvo [S:stunned] por {hit.stun} s.',
  finSlap: 'Dá um tapa forte com a nadadeira que causa [D] e joga o alvo para longe: bom para afastar inimigos de aliados frágeis.',
  sting: 'Ferroa o alvo, causando [D]. Cada ferroada aplica uma dose de [S:poisoned]: cada dose tira {ST.poisoned.pct:%} da vida ATUAL por segundo, até {ST.poisoned.max} doses.',
  peck: 'Bica o alvo muito depressa, causando [D]. Ataca {atkSpdMult:+%} mais rápido que o normal.',
  whip: 'Chicoteia o alvo a até {range} px (bem mais que um golpe corpo a corpo comum), causando [D]. A cada {hit.every} acertos, puxa o alvo para perto.',
  elementalBolt: 'Dispara uma rajada do elemento que causa [D] ao primeiro inimigo atingido e o deixa com a [K:marca:marca do elemento].',
  spectralOrb: 'Lança um orbe espectral lento que persegue o alvo até acertar, causando [D]. Por perseguir, é muito difícil de esquivar.',
  pebbleToss: 'Arremessa uma pedra que causa [D] ao alvo e ricocheteia no inimigo mais perto dele (a até {hit.ricochet} px), causando metade do dano.',
  elementalTouch: 'Golpeia com o elemento do monstro, causando [D]. A [K:marca:marca] que deixa no alvo dura {markMult:+%} a mais.',
  wingBuffet: 'Bate as asas contra o alvo, causando [D], empurrando-o e deixando-o [S:slowed] por {hit.dur} s.',
  tentacleLash: 'Açoita o alvo com tentáculos a até {range} px (mais que o corpo a corpo comum), causando [D]. A cada {hit.every} acertos, o alvo fica [S:weakened] por {hit.dur} s (causa {ST.weakened.dmg:-%} menos dano).',
  bladeArm: 'Corta com lâminas pesadas, causando [D] que ignora {armorPen:%} da [K:defesa:Defesa] do alvo. Ataca {atkSpdMult:-%} mais devagar que o normal.',
  chainLash: 'Açoita com uma corrente espectral a até {range} px, causando [D]. A cada {hit.every} acertos, puxa o alvo para perto.',
  lifePulse: 'Dispara um pulso de energia vital que causa [D] ao inimigo e [K:cura:cura] o aliado mais ferido em {hit.healAlly:%} do dano causado.',
  shieldBash: 'Golpeia com o escudo, causando [D] e empurrando o alvo. Cada acerto dá ao monstro um [K:escudo:escudo] de {hit.shieldPct:%} da vida máxima, que acumula até 15%.',
  vampTouch: 'Golpe vampírico que causa [D] e recupera {lifesteal:%} do dano causado como [K:cura:vida].',
  acidSpit: 'Cospe ácido à distância, causando [D]. A cada {hit.every} acertos, o alvo fica com [S:grievous] por {hit.dur} s (recebe {ST.grievous.heal:-%} menos cura) e com [S:armorBreak] por {hit.dur2} s.',
  scatterShot: 'Dispara uma carga do elemento que estoura no alvo, causando [D]; metade desse dano respinga nos inimigos a até {hit.splash} px dele.',

  // ---------------- passivas ----------------
  shell: 'Uma couraça dura dá +{mods.defAdd:%} de [K:defesa:Defesa], tira {mods.flatReduce} de cada golpe recebido no nível 1 (cresce com o nível; nunca mais que 75% do golpe) e deixa o monstro imune a [S:armorBreak].',
  thickHide: 'O couro grosso dá +{mods.edefAdd:%} de [K:defesa:Defesa Elemental], e as [K:marca:marcas elementais] duram {mods.markResist:%} menos neste monstro.',
  regeneration: 'Recupera {mods.regenPct:%} da vida máxima por segundo. Enquanto estiver [S:bleeding], [S:burning] ou [S:poisoned], recupera só um quarto disso.',
  slippery: 'A pele escorregadia dá {mods.evadeProj:%} de chance de desviar de projéteis, e o monstro não pode ser agarrado nem puxado.',
  hotBlood: 'Abaixo de 50% da vida o sangue ferve: +{mods.lowHpAtkSpd:%} de velocidade de ataque e +{mods.lowHpDmg:%} de dano.',
  heavyBody: 'Corpo maciço: +{mods.hpMult:+%} de vida máxima e +{mods.weightMult:+%} de peso, o que deixa o monstro difícil de empurrar e de arremessar.',
  thorns: 'Espinhos devolvem a quem atacou {mods.thorns:%} do dano corpo a corpo que este monstro recebe.',
  elementalAura: '+{mods.elemMult:+%} de [K:elemento:Elemento], e as [K:marca:marcas] que o monstro aplica duram {mods.statusDurMult:+%} a mais.',
  conduit: 'Conduz energia: +{mods.regenMult:+%} de [K:energia:energia] por segundo e +{mods.reactionEnergy} de energia a cada reação elemental que causar.',
  hunter: 'Contra alvos abaixo de 50% da vida: +{mods.lowHpCrit:%} de chance de crítico e +{mods.chaseMove:%} de velocidade para persegui-los.',
  ethereal: 'O corpo etéreo dá {mods.ignorePhys:%} de chance de um golpe físico atravessá-lo sem causar dano.',
  braveHeart: 'Para cada aliado nocauteado: +{mods.allyKoDmg:%} de dano causado e {mods.allyKoDef:%} menos dano recebido.',
  agility: '+{mods.moveMult:+%} de velocidade de movimento. [K:esquiva:Esquiva]: {mods.dodgeAdd:%} de chance de sair do caminho de ataques anunciados (com recarga {mods.dodgeCd:-%} menor) e +{mods.evadeAdd:%} contra ataques básicos. Quanto mais rápido o monstro, melhor ele esquiva.',
  adaptive: 'Imune à marca do próprio elemento, e as reações elementais que sofre causam {mods.reactionResist:%} menos.',
  divinePresence: 'Aliados a até 95 px ganham +{mods.auraEnergy} de [K:energia:energia] por segundo e recebem {mods.auraHeal:%} mais [K:cura:cura].',
  unstable: 'No início de cada luta, um atributo sorteado recebe +{mods.unstable:%}.',
  keenEyes: '+{mods.critAdd:%} de chance de crítico e +{mods.rangeMult:+%} de alcance nos ataques à distância; os ataques deste monstro não podem ser esquivados.',
  lightFrame: '+{mods.atkSpdMult:+%} de velocidade de ataque e {mods.weightMult:-%} menos peso. [K:esquiva:Esquiva]: {mods.dodgeAdd:%} de chance de sair do caminho de ataques anunciados e +{mods.evadeAdd:%} contra ataques básicos; quanto mais rápido, melhor.',
  ironWill: 'Controles duram {mods.ccReduce:%} menos neste monstro: [S:stunned], [S:petrified], [S:feared], [S:silenced] e [S:rooted].',
  scavenger: 'Frutas e cristais do cenário rendem o dobro para este monstro, e ele usa o cenário com mais frequência.',
  guardian: 'Protege quem está ao lado: recebe {mods.guard:%} do dano dos aliados a até 55 px no lugar deles e atrai a atenção dos inimigos a até 70 px. Com um aliado a até 90 px, ganha +{mods.guardDef:%} de [K:defesa:Defesa].',
  imposing: 'Atrai muito a atenção dos inimigos a até 70 px e, a cada {mods.tauntPulse} s, deixa os que estão a até 70 px (de borda a borda) [S:taunted] por 2 s.',
  healingAura: 'Aliados a até 80 px recuperam {mods.healAura:%} da vida máxima por segundo, e as [K:cura:curas] e os [K:escudo:escudos] deste monstro são {mods.healPower:%} mais fortes.',
  predator: '+{mods.execute:%} de dano em alvos com menos de 35% da vida. Ao nocautear um inimigo, recupera {mods.koHeal:%} da vida e {mods.koEnergy} de [K:energia:energia].',
  sniper: '+{mods.farDmg:%} de dano em alvos a mais de 90 px.',
  disruptor: 'Os controles e efeitos negativos que aplica duram {mods.ccMult:+%} a mais e deixam o alvo [S:exposed] (recebe 12% mais dano). Cada acerto tira {mods.drainHit} de [K:energia:energia] do alvo.',
  sixthSense: '[K:esquiva:Esquiva]: {mods.dodgeAdd:%} de chance de sair do caminho de ataques anunciados, com recarga {mods.dodgeCd:-%} menor. Quanto mais rápido o monstro, melhor ele esquiva.',
  bloodthirst: 'Recupera como [K:cura:vida] {mods.lifesteal:%} de todo dano que causa, o dobro contra alvos [S:bleeding].',
  generousHeart: 'Quando um aliado cai abaixo de 35% da vida, [K:cura:cura] na hora {mods.rescueHeal:%} da vida máxima dele (recarga de {mods.rescueCd} s).',
  elementalSteps: 'Por onde anda, deixa o [K:chao:chão] com o efeito do elemento: Fogo queima quem pisa, Água molha e atrasa, Eletricidade dá choque e Terra atola.',
  toxicBody: 'Quem golpeia este monstro corpo a corpo leva uma dose de [S:poisoned]. +{mods.defAdd:%} de [K:defesa:Defesa].',
  packInstinct: '+{mods.packDmg:%} de dano para cada aliado a até 80 px (até +18%).',
  terrainAffinity: 'No [K:chao:chão] do próprio elemento (água, lava, campo elétrico ou lama, do mapa ou de habilidades): +{mods.terrain:%} de dano e recupera 1% da vida por segundo; esse chão não o fere nem o atrasa.',

  // ---------------- especiais ----------------
  fierceBite: 'Crava os dentes no alvo, causando [D]. Se o alvo estiver [S:bleeding], a mordida causa {bleedBonus:%} a mais e recupera 20% do dano como [K:cura:vida].',
  drillPeck: 'Bicada giratória que causa [D], ignora {armorPen:%} da [K:defesa:Defesa] e deixa o alvo com [S:armorBreak] por {apply.dur} s.',
  headbutt: 'Cabeçada que causa [D], arremessa o alvo para trás e o deixa [S:stunned] por {apply.stun} s.',
  breath: 'Sopra o elemento num cone de {angle}° à frente, causando [D] a todos os inimigos atingidos e deixando o [K:chao:chão] com o efeito do elemento. Efeito extra por elemento: Água empurra, Eletricidade deixa [S:stunned] por um instante, Fogo deixa [S:burning] (e o chão pega fogo) e Terra deixa [S:slowed].',
  jet: 'Dispara um jato veloz em linha reta que atravessa os inimigos, causando [D] e empurrando todos no caminho.',
  roar: 'Ruge contra os inimigos a até {radius} px: todos ficam [S:weakened] por {apply.dur} s (causam {ST.weakened.dmg:-%} menos dano), são empurrados e perdem a conjuração que estavam fazendo.',
  hypnoGaze: 'Encara o alvo e o hipnotiza: ele fica [S:stunned] por {apply.stun} s.',
  sonicScream: 'Grito em cone que causa [D] a todos à frente, empurra com força e deixa os atingidos [S:silenced] por {apply.dur} s.',
  telekinesis: 'Ergue com a mente o objeto do cenário mais perto e o arremessa no alvo, causando [D] (escala com o [K:elemento:Elemento]) e deixando-o [S:stunned] por {apply.stun} s. Sem objeto por perto, dispara um orbe psíquico.',
  mindBeam: 'Raio mental instantâneo, a até {range} px, que causa [D] e rouba {drain} de [K:energia:energia] do alvo.',
  healingLight: 'Cura de alvo único: [K:cura:cura] forte no aliado com menos vida (ou no próprio monstro). Em quem está abaixo de 30% da vida, cura {emergency:+%} a mais.',
  soothingSong: 'Cura em área: os aliados a até {radius} px recuperam [K:cura:vida] (cada um, cerca de 70% de uma cura de alvo único).',
  purify: 'Purifica os aliados a até {radius} px: perdem todos os efeitos negativos (inclusive a [S:grievous] e as doses do ar tóxico) e recuperam um pouco de [K:cura:vida].',
  meteor: 'Marca uma área de raio {radius} px no alvo; após {delay} s, ela é atingida com força, causando [D] a todos dentro (dá para sair a tempo) e deixando o [K:chao:chão] com o efeito do elemento. Efeito extra: Água empurra, Eletricidade e Terra atordoam, Fogo queima.',
  elementalStorm: 'Cria por {duration} s uma zona do elemento de raio {radius} que causa [D] a cada 0,5 s aos inimigos dentro dela e os deixa com a [K:marca:marca do elemento].',
  blessing: 'Revive um aliado nocauteado com 35% da vida. Sem ninguém nocauteado, [K:cura:cura] o aliado mais ferido e lhe dá um [K:escudo:escudo] por 4 s.',
  duplicate: 'Cria 2 ilusões do monstro por {duration} s; os inimigos gastam golpes nelas.',
  warCry: 'Grito de guerra que deixa os aliados a até {radius} px [S:hasted] por {apply.dur} s e os livra de [S:slowed], [S:tired] e [S:rooted].',
  drain: 'Drena a vida do alvo com um raio que causa [D] e recupera {lifesteal:%} do dano causado como [K:cura:vida].',
  curse: 'Amaldiçoa o alvo: causa [D] e o deixa com [S:armorBreak] (defesas {ST.armorBreak.def:-%} menores e +{ST.armorBreak.taken:+%} de dano recebido) por {apply.dur} s e [S:weakened] (causa {ST.weakened.dmg:-%} menos dano) por {apply.dur2} s.',
  quillVolley: 'Dispara {count} espinhos em leque; cada um causa [D] e tem {hit.chance:%} de chance de deixar o alvo [S:bleeding] por {hit.dur} s.',
  taunt: 'Provoca os inimigos a até {radius} px: por {duration} s eles só atacam este monstro, que recebe {ST.taunting.taken:-%} menos dano enquanto provoca.',
  barrier: 'Escudo de alvo único: envolve o aliado em mais perigo num [K:escudo:escudo] grande (quase o dobro de uma cura de alvo único) que absorve o dano e some depois de {duration} s.',
  dome: 'Escudo em área: este monstro e os aliados a até {radius} px ganham um [K:escudo:escudo] cada (cerca de 60% do escudo de alvo único) que some depois de {duration} s. Bom antes de um golpe em área.',
  sanctuary: 'Consagra uma área de raio {radius} px por {duration} s: aliados dentro [K:cura:recuperam vida] a cada 0,5 s e recebem 15% menos dano.',
  mercyStrike: 'Golpe certeiro que causa [D]. Em alvos com menos de {execute.below:%} da vida, causa {execute.bonus:%} a mais (mais que o dobro).',
  frenzy: 'Entra em frenesi: fica [S:enraged] por {apply.dur} s (+{ST.enraged.dmg:+%} de dano, +{ST.enraged.atk:+%} de velocidade de ataque e +{ST.enraged.move:+%} de movimento).',
  markPrey: 'Marca o alvo como presa: ele fica [S:marked] por {apply.dur} s (recebe {ST.marked.taken:+%} mais dano de todos), e os aliados passam a caçá-lo.',
  snipe: 'Mira devagar e dispara um tiro rapidíssimo que causa [D] e não pode ser esquivado. Contra alvos a mais de {farBonus.dist} px, causa {farBonus.bonus:%} a mais.',
  chainBolt: 'Descarga que atinge o alvo e salta para até {jumps} inimigos a até {jumpRange} px; cada salto causa {falloff:%} do dano do anterior, e todos ficam com a [K:marca:marca do elemento].',
  terror: 'Apavora o alvo: ele fica [S:feared] por {apply.dur} s, fugindo sem conseguir agir.',
  blindingFlash: 'Clarão ofuscante: os inimigos a até {radius} px ficam [S:blinded] por {apply.dur} s ({ST.blinded.miss:%} de chance de errar ataques básicos e golpes corpo a corpo).',
  vortex: 'Abre um vórtice de raio {radius} px por {duration} s que puxa os inimigos para o centro e causa [D] a cada 0,5 s. Junta todos para os golpes em área.',
  silenceSeal: 'Sela a voz do alvo: causa [D] e o deixa [S:silenced] por {apply.dur} s (não usa especiais e perde a conjuração).',
  detonate: 'Consome as marcas e os efeitos negativos do alvo para causar [D], com +{detonate:%} de dano para cada efeito consumido (até 4).',
  flurry: 'Desfere {hits} golpes rápidos seguidos, cada um causando [D]; cada golpe pode ser crítico.',
  energyGift: 'Transfere {amount} de [K:energia:energia] ao aliado que está mais perto de usar uma especial, ótimo para montar combinações.',
  channelBreath: 'Solta o elemento num cone de {angle}° por {duration} s, causando [D] a cada {tick} s a todos os atingidos e deixando o [K:chao:chão] com o efeito do elemento. No Lança-chamas, o chão pega fogo e incendeia arbustos.',
  elementRain: 'Faz chover o elemento numa área de raio {radius} px: {count} impactos seguidos causam [D] a quem estiver embaixo e deixam o [K:chao:chão] com o efeito do elemento.',
  sporeCloud: 'Solta uma nuvem de esporos de raio {radius} por {duration} s: os inimigos dentro ficam [S:poisoned] (acumula) e com [S:grievous] (recebem {ST.grievous.heal:-%} menos cura).',
  confusion: 'Confunde o alvo por {apply.dur} s: [S:confused], ele anda sem rumo e golpeia quem estiver mais perto, até os próprios aliados.',
  vampBite: 'Mordida vampírica que causa [D], recupera {lifesteal:%} do dano causado como [K:cura:vida] e deixa o alvo [S:bleeding] por {apply.dur} s.',
  plague: 'Infecta o alvo com a [S:plague] por {plague.dur} s: ele perde {plague.pct:%} da vida por segundo. Quando a praga acaba ou o alvo cai, ela pula para o aliado dele mais perto (até {plague.jumps} vezes, a até {plague.range} px).',
  lifeGift: 'Dá {selfPct:%} da própria vida ao aliado mais ferido, que recebe uma [K:cura:cura] de alvo único e fica [S:regen] por 3 s.',
  healRain: 'Chuva curativa numa área de raio {radius} px por {duration} s: aliados dentro recuperam [K:cura:vida] a cada 0,5 s e se livram de [S:burning], [S:bleeding], [S:poisoned], [S:plague] e [S:grievous]. Também apaga o fogo do chão.',
  bloodPact: 'Sela um pacto com os aliados a até {radius} px: por {apply.dur} s eles ficam com [S:vampiric] e recuperam {ST.vampiric.steal:%} do dano que causarem.',
  stickyBomb: 'Gruda uma carga do elemento no alvo; após {delay} s ela explode, causando [D] a todos os inimigos a até {radius} px dele, empurrando-os e deixando o [K:chao:chão] com o efeito do elemento.',
  charge: 'Avança contra o alvo, causando [D] e arremessando-o. Se ele bater numa parede ou num obstáculo, fica [S:stunned] por {wallStun} s.',
  crushingLeap: 'Salta na área do alvo; a aterrissagem, num raio de {radius} px, causa [D], empurra e deixa os atingidos [S:stunned] por {apply.stun} s. Dá para sair do lugar a tempo.',
  tailSwipe: 'Gira a cauda e atinge todos a até {radius} px, causando [D] e jogando-os para longe: ótimo para tirar inimigos de cima dos aliados.',
  agileRetreat: 'Salta {dashDist} px para longe do inimigo e ganha um [K:escudo:escudo] pequeno por 4 s. Também serve de reação para escapar de um ataque anunciado.',
  stomp: 'Pisa forte no chão: causa [D] aos inimigos a até {radius} px e os deixa [S:slowed] por {apply.dur} s.',
  whirl: 'Gira por {duration} s, atingindo tudo a até {radius} px a cada {tick} s ([D] por acerto) e puxando os inimigos para perto.',
  fortify: 'Finca raízes no chão: fica [S:fortified] por {apply.dur} s (recebe {ST.fortified.taken:-%} menos dano e não pode ser empurrado) e recupera {apply.healPct:%} da vida.',
  elementalTrail: 'Por {duration} s, corre mais rápido e deixa um rastro do elemento que causa [D] a cada 0,5 s e marca os inimigos que passam por ele.',
  ambush: 'Some por {duration} s: fica [S:stealth] (não pode ser alvo e os inimigos perdem a mira), e o próximo ataque é crítico com +50% de dano.',
  dive: 'Mergulha no chão (intocável por {duration} s) e emerge sob o alvo, causando [D] num raio de {radius} px e deixando os atingidos [S:stunned] por {apply.stun} s.',
  swoop: 'Voa através do alvo e volta, causando [D] e empurrando-o; fica intocável durante o voo.',
  grabThrow: 'Agarra o alvo e o arremessa, causando [D]. A distância depende da [K:forca:Força] deste monstro e do peso do alvo; se o alvo bater num obstáculo, sofre dano extra e fica atordoado.',
  shadowStep: 'Teleporta-se para as costas do alvo e ataca, causando [D]; o golpe não pode ser esquivado.',
  guardAlly: 'Liga-se ao aliado em mais perigo por {duration} s e recebe {share:%} do dano que ele sofreria.',
  stoneWall: 'Ergue uma muralha de pedra entre a equipe e os inimigos por {duration} s: ela bloqueia projéteis e a passagem.',
  counterStance: 'Por {duration} s, esquiva todo golpe corpo a corpo e revida na hora com um golpe que causa [D] e deixa o atacante [S:stunned] por 0,4 s.',
  rejuvenate: 'Cura em vários alvos: os {count} aliados mais feridos ficam [S:regen] e [K:cura:recuperam vida] ao longo de {duration} s (cada um, cerca de 75% de uma cura de alvo único).',
  hook: 'Lança um gancho em linha reta; o primeiro inimigo atingido sofre [D], é puxado até este monstro e fica [S:rooted] por {apply.dur} s. Ótimo para tirar curandeiros e atiradores de trás.',
  rootSnare: 'Raízes brotam na área do alvo (raio de {radius} px) após {delay} s: os inimigos ali sofrem [D] e ficam [S:rooted] por {apply.dur} s.',
  trap: 'Esconde uma armadilha no caminho do alvo por até {duration} s: o primeiro inimigo que pisar nela sofre [D] e fica [S:rooted] por {apply.dur} s.',
  reflexes: 'Fica com [S:evasive] por {apply.dur} s: +{ST.evasive.dodge:%} de esquiva, e esquiva todos os ataques anunciados.',
  smokeScreen: 'Solta uma nuvem de fumaça de raio {radius} px por {duration} s: aliados dentro esquivam 40% dos ataques à distância e não podem ser mirados de longe.',
  phantomStep: 'Reação: quando um ataque anunciado vem na sua direção, some e reaparece a {dashDist} px dali, intangível por {duration} s.',
  mirror: 'Fica com [S:reflecting] por {apply.dur} s: projéteis que o atingiriam voltam para quem os lançou.',
  quake: 'Faz o chão tremer: causa [D] aos inimigos a até {radius} px, deixa-os [S:slowed] por {apply.dur} s e arremessa neles até {props} pedras e caixotes que estiverem a até {propRange} px.',
  rockfall: 'Derruba pedras numa área de raio {radius} px; após {delay} s, quem estiver embaixo sofre [D] e fica [S:stunned] por {apply.stun} s. Ficam {rocks} pedras no chão por {rocksDur} s: bloqueiam passagem e projéteis e podem ser arremessadas.',
  wave: 'Uma onda do elemento avança em linha reta: causa [D] e empurra todos no caminho (quebra em obstáculos) e deixa o [K:chao:chão] com o efeito do elemento por onde passa.',
  caltrops: 'Espalha estrepes numa área de raio {radius} px por {duration} s: os inimigos que passam por ela ficam [S:slowed] e [S:bleeding].',
  web: 'Lança uma teia na área do alvo: quem estiver nela sofre [D] e fica [S:rooted] por {apply.dur} s; a teia fica no chão por {webZone.dur} s deixando [S:slowed] quem passa.',
  garden: 'Faz brotar {count} abóboras perto dos aliados mais feridos (duram {duration} s): quem da própria equipe comer recupera 25% da vida.',
  totem: 'Ergue um totem do elemento por {duration} s que dispara sozinho no inimigo mais perto (até {reach} px) a cada {every} s, causando [D]. O totem é um obstáculo e pode ser destruído.',
  swap: 'Troca de lugar com o aliado em perigo: ele some por um instante e ganha um [K:escudo:escudo] por 3 s, e este monstro provoca os inimigos dali por {duration} s.',
  reap: 'Golpe giratório que causa [D] a todos a até {radius} px, recupera {lifesteal:%} do dano causado como [K:cura:vida] e deixa os atingidos com [S:grievous] por {apply.dur} s.',
  cocoon: 'Envolve o aliado em mais perigo (ou a si mesmo) num [S:cocooned] por {duration} s: ele não recebe dano nem age e, ao sair, recebe uma [K:cura:cura].',

  // ---------------- v0.18: funções das raças ----------------
  jellySting: 'Ferroada leve que causa [D] e aplica uma dose de [S:toxin] a cada acerto. Cada dose causa um dano fixo por segundo (não escala com [K:forca:Força] nem com [K:elemento:Elemento]); cada dose nova renova todas, até {ST.toxin.max}, por {ST.toxin.dur} s. No crítico, aplica mais uma dose.',
  urchinVolley: 'Dispara {count} espinhos em leque; cada um causa [D] e aplica uma dose de [S:toxin] (dano fixo por dose, até {ST.toxin.max} doses renovadas a cada acerto).',
  inkSpray: 'Esguicha tinta num cone de {range} px: os inimigos atingidos ficam [S:blinded] por {apply.dur} s (erram {ST.blinded.miss:%} dos ataques básicos e golpes corpo a corpo) e [S:slowed] por {apply.dur2} s.',
  currentHymn: 'Canta para a equipe: os aliados a até {radius} px ficam [S:enraged] por {apply.dur} s (+{ST.enraged.dmg:+%} de dano, +{ST.enraged.atk:+%} de velocidade de ataque e +{ST.enraged.move:+%} de movimento).',
  toxinGlands: 'O ataque básico também aplica {mods.toxinBasic} dose de [S:toxin] a cada acerto, e as doses que este monstro aplica duram {mods.toxinDur:+%} a mais (fica mais fácil não deixar cair).',
  featherDart: 'Atira uma pena afiada que causa [D] ao primeiro inimigo no caminho, com +{critAdd:%} de chance de [K:critico:crítico] e críticos +{critDmg:%} mais fortes.',
  featherStorm: 'Dispara {count} penas em leque; cada uma causa [D], com +{critAdd:%} de chance de [K:critico:crítico] e críticos +{critDmg:%} mais fortes.',
  tailwind: 'Uma corrente de vento empurra a equipe: os aliados a até {radius} px ficam [S:hasted] (+{ST.hasted.atk:+%} de velocidade de ataque e +{ST.hasted.move:+%} de movimento) e [S:energized] (+{ST.energized.regen:+%} de [K:energia:energia] por segundo) por {apply.dur} s.',
  dawnSong: 'Canto que desperta a equipe: os aliados a até {radius} px ficam [S:energized] por {apply.dur} s (+{ST.energized.regen:+%} de [K:energia:energia] por segundo) e se livram de [S:slowed] e [S:tired].',
  airCurrents: 'O monstro e os aliados a até 110 px dele atacam e se movem +{mods.auraSpeed:%} mais rápido (vale a maior aura, não somam).',
  venomFang: 'Morde o alvo, causando [D], e injeta {apply.poison} doses de [S:poisoned]: cada dose tira {ST.poisoned.pct:%} da vida ATUAL por segundo, até {ST.poisoned.max} doses ({ST.poisoned.cap:%} por segundo; em chefes, até {ST.poisoned.bossCap:%}). No crítico, injeta mais {crit.poison} doses.',
  poisonSpit: 'Cospe veneno à distância, causando [D] e aplicando uma dose de [S:poisoned] a cada acerto (cada dose tira {ST.poisoned.pct:%} da vida ATUAL por segundo).',
  venomCloud: 'Uma nuvem venenosa cai na área do alvo (raio de {radius} px) após {delay} s: os inimigos ali sofrem [D] e recebem {apply.poison} doses de [S:poisoned].',
  scaleArmor: 'Endurece as escamas: ganha um [K:escudo:escudo] em si mesmo por {apply.shieldDur} s e fica [S:fortified] por {apply.dur} s (recebe {ST.fortified.taken:-%} menos dano e não pode ser empurrado).',
  reactiveScales: 'Ao levar um golpe, as escamas reagem: ganha um [K:escudo:escudo] de {mods.hitShield:%} da vida por 4 s (no máximo a cada {mods.hitShieldCd} s).',
  silencingHowl: 'Uivo que corta o ar: os inimigos a até {radius} px ficam [S:silenced] por {apply.dur} s (sem especiais), e quem estava conjurando é interrompido.',
  quickClaws: 'Arranha o alvo muitas vezes por segundo, causando [D] a cada golpe e atacando {atkSpdMult:+%} mais rápido que o normal. Golpes fracos e rápidos sentem mais a [K:defesa:redução de dano fixa] dos tanques.',
  precisePounce: 'Salta para as costas do alvo e ataca, causando [D] que não pode ser esquivado, com +{critAdd:%} de chance de [K:critico:crítico] e críticos +{critDmg:%} mais fortes.',
  huntRhythm: 'Acelera o próprio ritmo: fica [S:hasted] por {apply.dur} s (+{ST.hasted.atk:+%} de velocidade de ataque e +{ST.hasted.move:+%} de movimento).',
  lethalInstinct: '+{mods.critAdd:%} de chance de [K:critico:crítico], e os críticos deste monstro causam +{mods.critDmg:%} a mais.',
  wither: 'Lança uma maldição que faz o alvo ficar [S:withering] por {apply.dur} s: ele perde de {ST.withering.start:%} a {ST.withering.end:%} da vida por segundo, cada vez mais depressa até o fim.',
  soulHarvest: 'Colhe a alma do alvo com um raio que causa [D]: tudo o que ainda faltava dos danos ao longo do tempo nele ([S:bleeding], [S:poisoned], [S:toxin], [S:burning], [S:plague], [S:withering]) cai de uma vez, {consumeDots:+%} mais forte, e esses efeitos acabam.',
  direPresence: 'Os danos ao longo do tempo que este monstro aplica causam {mods.dotMult:+%} a mais.',
  chillTouch: 'Toque frio que causa [D]. A cada {hit.every} acertos, o alvo fica [S:slowed] por {hit.dur} s; no crítico, fica [S:feared] por {crit.dur} s (foge deste monstro).',
  corrosiveBite: 'Mordida ácida que causa [D] ignorando toda a [K:defesa:Defesa] do alvo e o deixa com [S:armorBreak] por {apply.dur} s.',
  piercingStinger: 'Ferroada que causa [D] ignorando {armorPen:%} da [K:defesa:Defesa] do alvo: feita para furar tanques.',
  chitinPlates: 'Placas duras tiram {mods.flatReduce} de cada golpe recebido no nível 1 (cresce com o nível, como a vida; nunca mais que 75% do golpe) e dão +{mods.defAdd:%} de [K:defesa:Defesa]. Quem bate muitas vezes e fraco sofre mais.',
  erosion: 'Desgasta a área do alvo (raio de {radius} px) após {delay} s: os inimigos ali ficam com [S:armorBreak] (defesas {ST.armorBreak.def:-%} menores) por {apply.dur} s e [S:weakened] (causam {ST.weakened.dmg:-%} menos dano) por {apply.dur2} s.',

  // ---------------- v0.45: cada parte com 2 habilidades só dela ----------------
  // Peixe
  suckerFin: 'Gruda a ventosa da nadadeira no alvo, causando [D] e roubando {drain} de [K:energia:energia] dele a cada acerto (a energia vem para este monstro). No crítico, o alvo fica [S:tired] por {crit.dur} s.',
  numbingFin: 'Golpe de nadadeira que causa [D]. A cada {hit.every} acertos, o alvo fica [S:tired] por {hit.dur} s (recupera {ST.tired.mult:-%} menos [K:energia:energia]).',
  stingrayBarb: 'Ferroa com a farpa a até {range} px, causando [D]. A cada {hit.every} acertos, o alvo fica com [S:armorBreak] por {hit.dur} s (defesas {ST.armorBreak.def:-%} menores e +{ST.armorBreak.taken:+%} de dano recebido). No crítico, aplica uma dose de [S:toxin].',
  dazzleFin: 'As nadadeiras-véu brilham no golpe, a até {range} px, causando [D]. A cada {hit.every} acertos, o alvo fica [S:blinded] por {hit.dur} s (erra {ST.blinded.miss:%} dos ataques básicos e golpes corpo a corpo).',
  exposeCut: 'Corta as escamas do alvo, causando [D] (ataca {atkSpdMult:-%} mais devagar). A cada {hit.every} acertos, o alvo fica [S:exposed] por {hit.dur} s e recebe {ST.exposed.taken:+%} mais dano de todos.',
  // Ave
  swiftFeather: 'Dispara penas leves muito depressa ({atkSpdMult:+%} de velocidade de ataque), cada uma causando [D] ao primeiro inimigo no caminho. No [K:critico:crítico], a pena acerta duas vezes.',
  updraft: 'Bate as asas e levanta o vento, causando [D] e empurrando o alvo. A cada {hit.every} acertos, dá {hit.allyEnergy} de [K:energia:energia] ao aliado com menos energia.',
  razorFeather: 'Atira uma pena afiada que atravessa os inimigos, causando [D] a todos na linha.',
  windFeather: 'Atira uma pena levada pelo vento que causa [D]. A cada {hit.every} acertos, o aliado mais perto fica [S:hasted] por {hit.allyDur} s (+{ST.hasted.atk:+%} de velocidade de ataque e +{ST.hasted.move:+%} de movimento).',
  raptorTalons: 'Rasga com garras de ave de rapina, causando [D] com +{critAdd:%} de chance de [K:critico:crítico] e críticos +{critDmg:%} mais fortes; o crítico deixa o alvo [S:bleeding].',
  // Réptil
  venomClaw: 'Arranha com garras peçonhentas, causando [D]. A cada {hit.every} acertos, injeta {hit.poison} dose de [S:poisoned] (tira {ST.poisoned.pct:%} da vida ATUAL por segundo) e deixa o alvo [S:slowed] por {hit.dur} s.',
  armoredBlow: 'Golpe com o corpo couraçado que causa [D] e empurra o alvo. A cada {hit.every} acertos, o monstro fica [S:fortified] por {hit.selfDur} s (recebe {ST.fortified.taken:-%} menos dano e não pode ser empurrado).',
  spineRake: 'Rasga com os espinhos do braço, causando [D]. A cada {hit.every} acertos, o alvo fica com [S:grievous] por {hit.dur} s (recebe {ST.grievous.heal:-%} menos cura). O crítico faz o alvo Sangrar.',
  stickyTongue: 'Estica a língua grudenta a até {range} px, causando [D]. A cada {hit.every} acertos, o alvo fica [S:rooted] por {hit.dur} s; no crítico, é puxado para perto.',
  heavyPaw: 'Patadas lentas e pesadas ({atkSpdMult:-%} mais devagar) que causam [D] e jogam o alvo para longe. O crítico atordoa.',
  deathRoll: 'Morde o alvo e gira com ele, como um crocodilo: causa [D], o deixa [S:stunned] por {apply.stun} s e [S:bleeding] por {apply.dur} s.',
  // Canino
  thirstyClaw: 'Garra que causa [D] e recupera {lifesteal:%} do dano como [K:cura:vida]. Em alvo [S:bleeding], causa {bleedBonus:%} a mais e recupera mais 20% do dano.',
  throatStrike: 'Golpe certeiro na garganta que causa [D]. A cada {hit.every} acertos, o alvo fica [S:silenced] por {hit.dur} s (sem especiais; perde a conjuração).',
  pinDown: 'Prende o alvo com as patas largas, causando [D] (ataca {atkSpdMult:-%} mais devagar). A cada {hit.every} acertos, o alvo fica [S:rooted] por {hit.dur} s.',
  spurKick: 'Golpe com os esporões que causa [D] ignorando {armorPen:%} da [K:defesa:Defesa] do alvo. O crítico atordoa.',
  trip: 'Golpe nas pernas que causa [D] e empurra um pouco. A cada {hit.every} acertos, derruba o alvo: [S:slowed] por {hit.dur} s e [S:tired] por {hit.dur2} s.',
  rendClaws: 'Garras que dilaceram, causando [D] e recuperando {lifesteal:%} do dano como [K:cura:vida]. A cada {hit.every} acertos, o alvo fica com [S:grievous] por {hit.dur} s (recebe {ST.grievous.heal:-%} menos cura).',
  // Felino
  preciseSwipe: 'Patada certeira que causa [D], com +{critAdd:%} de chance de [K:critico:crítico] e críticos +{critDmg:%} mais fortes.',
  weakSpot: 'Procura o ponto fraco do alvo e causa [D], com +{critAdd:%} de chance de [K:critico:crítico]. O crítico deixa o alvo [S:exposed] por {crit.dur} s (recebe {ST.exposed.taken:+%} mais dano de todos).',
  twinClaws: 'Golpeia com as duas patas, {atkSpdMult:+%} mais rápido que o normal, causando [D] com +{critAdd:%} de chance de [K:critico:crítico]. No crítico, acerta duas vezes.',
  deepCut: 'Corte fundo que causa [D] (ataca {atkSpdMult:-%} mais devagar). Em alvo [S:bleeding], causa {bleedBonus:%} a mais e recupera 20% do dano como [K:cura:vida]; o crítico faz o alvo Sangrar.',
  rhythmClaws: 'Arranha em ritmo, {atkSpdMult:+%} mais rápido que o normal, causando [D]. A cada {hit.every} acertos, o monstro fica [S:hasted] por {hit.selfDur} s.',
  finishingSwipe: 'Patada feita para acabar a caçada: causa [D] e, em alvos com menos de {execute.below:%} da vida, {execute.bonus:%} a mais.',
  mesmerClaw: 'As garras místicas confundem o alvo: causa [D] com +{critAdd:%} de chance de [K:critico:crítico], e o crítico deixa o alvo [S:stunned] por {crit.stun} s.',
  saberThrust: 'Crava as presas de sabre no alvo, causando [D] que ignora {armorPen:%} da [K:defesa:Defesa], com +{critAdd:%} de chance de [K:critico:crítico] e críticos +{critDmg:%} mais fortes. O alvo fica [S:bleeding] por {apply.dur} s.',
  sprintStrike: 'Dispara até o alvo e golpeia, causando [D] e empurrando-o, com +{critAdd:%} de chance de [K:critico:crítico] e críticos +{critDmg:%} mais fortes; o crítico faz o alvo Sangrar.',
  acroLeap: 'Salta {dashDist} px para longe do inimigo, e o próximo ataque deste monstro é [K:critico:crítico] com +50% de dano. Também serve de reação para escapar de um ataque anunciado.',
  // Fantasma
  witherTouch: 'Toque frio que causa [D] ignorando {armorPen:%} da [K:defesa:Defesa Elemental]. A cada {hit.every} acertos, o alvo fica [S:withering] por {hit.dur} s (perde vida cada vez mais depressa).',
  shackles: 'Grilhões fantasmas que alcançam {range} px e causam [D]. A cada {hit.every} acertos, o alvo fica [S:rooted] por {hit.dur} s; o crítico o deixa [S:slowed].',
  shadowRake: 'Garras de sombra que causam [D] ignorando {armorPen:%} da [K:defesa:Defesa Elemental]. A cada {hit.every} acertos, o alvo fica [S:bleeding] por {hit.dur} s.',
  chillMist: 'Sopra uma névoa gélida à distância que causa [D] ao primeiro inimigo no caminho. A cada {hit.every} acertos, o alvo fica [S:slowed] por {hit.dur} s.',
  reaperTouch: 'Toque de mãos de osso que causa [D]; em alvos com menos de {execute.below:%} da vida, causa {execute.bonus:%} a mais.',
  wailBolt: 'Um lamento que voa até o alvo e causa [D]. A cada {hit.every} acertos, o alvo fica [S:feared] por {hit.dur} s (foge deste monstro sem agir).',
  dreadLaugh: 'Solta uma gargalhada de gelar o sangue: os inimigos a até {radius} px ficam [S:feared] por {apply.dur} s, fugindo sem conseguir agir.',
  // Deus
  thousandHands: 'Muitos braços golpeiam {atkSpdMult:+%} mais rápido que o normal, causando [D]. A cada {hit.every} acertos, [K:cura:cura] o aliado mais ferido em {hit.healAlly:%} do dano daquele golpe.',
  holyTouch: 'Golpe de luz que causa [D]. A cada {hit.every} acertos, o aliado mais ferido (ou ele mesmo) fica [S:regen] por {hit.allyDur} s, recuperando {hit.allyPct:%} da vida por segundo.',
  wardWing: 'Bate as asas sagradas, causando [D] e empurrando o alvo. A cada {hit.every} acertos, o aliado mais ferido (ou ele mesmo) ganha um [K:escudo:escudo] de {hit.allyShield:%} da vida por 3 s.',
  challengeStrike: 'Golpe que desafia o alvo, causando [D]. A cada {hit.every} acertos, o alvo fica [S:taunted] por {hit.dur} s e só ataca este monstro.',
  energyTouch: 'Toque que causa [D]. A cada {hit.every} acertos, dá {hit.allyEnergy} de [K:energia:energia] ao aliado com menos energia.',
  cleansingTouch: 'Toque que causa [D]. A cada {hit.every} acertos, tira {hit.cleanseAlly} efeito negativo do aliado (ou de si mesmo) que tem mais, começando pelo que ia durar mais.',
  graceHalo: 'O halo se abre sobre a equipe: todos os aliados feridos ficam [S:regen] e [K:cura:recuperam vida] ao longo de {duration} s (cada um, cerca de 45% de uma cura de alvo único).',
  // Aberração
  crusherClaw: 'Esmaga com a pinça, causando [D] que ignora {armorPen:%} da [K:defesa:Defesa] (ataca {atkSpdMult:-%} mais devagar). A cada {hit.every} acertos, o alvo fica com [S:armorBreak] por {hit.dur} s.',
  lopsidedBlow: 'O braço maior acerta com força, causando [D] que ignora {armorPen:%} da [K:defesa:Defesa] e empurrando o alvo; metade do dano respinga em quem estiver a até {hit.splash} px dele.',
  slimeSlap: 'Tapa de gosma que causa [D] ignorando {armorPen:%} da [K:defesa:Defesa]. A cada {hit.every} acertos, o alvo fica [S:slowed] por {hit.dur} s; o crítico o deixa [S:rooted].',
  corrodeClaw: 'Garras tortas cheias de ácido que causam [D] ignorando {armorPen:%} da [K:defesa:Defesa]. A cada {hit.every} acertos, o alvo fica com [S:grievous] por {hit.dur} s.',
  // Elemental
  erodeTouch: 'Golpe do elemento que causa [D] e desgasta o alvo: a cada {hit.every} acertos, ele fica com [S:armorBreak] por {hit.dur} s.',
  drainSpark: 'Disparo do elemento que causa [D] ao primeiro inimigo no caminho e rouba {drain} de [K:energia:energia] dele a cada acerto.',
  crystalShard: 'Estilhaço do elemento que atravessa os inimigos, causando [D] a todos na linha.',
  seismicFist: 'Socos lentos e pesados do elemento ({atkSpdMult:-%} mais devagar) que causam [D] e empurram o alvo. A cada {hit.every} acertos, o alvo fica [S:slowed] por {hit.dur} s.',
  sapLash: 'Tentáculo do elemento que alcança {range} px e causa [D]. A cada {hit.every} acertos, o alvo fica [S:weakened] por {hit.dur} s (causa {ST.weakened.dmg:-%} menos dano).',
  // Humanoide
  bolas: 'Arremessa a boleadeira, causando [D] ao primeiro inimigo no caminho. A cada {hit.every} acertos, ela enrola as pernas do alvo: [S:slowed] por {hit.dur} s; no crítico, [S:rooted].',
  warHammer: 'Marteladas lentas e pesadas ({atkSpdMult:-%} mais devagar) que causam [D] e jogam o alvo longe. A cada {hit.every} acertos, o alvo fica [S:stunned] por {hit.stun} s.',
  // Criatura Mítica
  dragonSpark: 'Disparo do elemento com o fogo de um dragão: causa [D] ao primeiro inimigo no caminho, com +{critAdd:%} de chance de [K:critico:crítico] e críticos +{critDmg:%} mais fortes.',
  prismFeather: 'Atira uma pena do elemento que causa [D] e ricocheteia no inimigo mais perto (a até {hit.ricochet} px), causando metade do dano.',
  royalTalon: 'Garras majestosas que causam [D] ignorando {armorPen:%} da [K:defesa:Defesa], com +{critAdd:%} de chance de [K:critico:crítico] e críticos +{critDmg:%} mais fortes.',
  hoofKick: 'Coice que causa [D] e joga o alvo longe. A cada {hit.every} acertos, o alvo fica [S:stunned] por {hit.stun} s.',
};

// cores das palavras-chave (as de status vêm de STATUS_DEFS)
const AB_KW = {
  fis: '#ff9f43', ele: '#7fd7ff', cura: '#6dff8b', escudo: '#9fe0ff', energia: '#f4d35e', forca: '#ff9f43',
  elemento: '#c8a2ff', defesa: '#d8c690', marca: '#7fd7ff', chao: '#d8b88a', esquiva: '#9fe0ff', critico: '#ffe066',
};

// número no formato brasileiro, até 2 casas (0,35 · 1,2 · 40)
function abNum(v) {
  const r = Math.round(v * 100) / 100;
  return String(r).replace('.', ',');
}
// valores da coluna (1 casa) e escalonamento (inteiro a partir de 10%)
const abNum1 = (v) => String(Math.round(v * 10) / 10).replace('.', ',');
const abPct = (v) => (v >= 10 ? String(Math.round(v)) : abNum1(v));
function abPath(ab, path) {
  let v = ab;
  if (path.startsWith('ST.')) { v = STATUS_TUNING; path = path.slice(3); }
  for (const k of path.split('.')) { if (v == null) return undefined; v = v[k]; }
  return v;
}
function abFmt(v, how) {
  if (typeof v !== 'number' || !isFinite(v)) return '?';
  if (how === '%') return abNum(v * 100) + '%';
  if (how === '+%') return abNum((v - 1) * 100) + '%';
  if (how === '-%') return abNum((1 - v) * 100) + '%';
  return abNum(v);
}

// texto da ficha: o próprio ou, na versão de uma raça (js/data/racial.js), o da base mais a diferença da raça
function abTextOf(id) {
  if (AB_TEXT[id]) return AB_TEXT[id];
  const ab = ABILITIES[id];
  if (ab && ab.base && AB_TEXT[ab.base]) return AB_TEXT[ab.base] + (ab.raceNote ? ' ' + ab.raceNote : '');
  return null;
}
// Texto -> pedaços [{ t, c (cor), kw (é palavra-chave) }]
function abilityTextSegments(ab, element) {
  const src = abTextOf(ab.id) || ab.desc || '';
  const out = [];
  const push = (t, c) => { if (t) out.push(c ? { t, c, kw: true } : { t }); };
  const re = /\[D\]|\[S:([a-zA-Z]+)\]|\[K:([a-z]+):([^\]]+)\]|\{([a-zA-Z0-9.]+)(?::([+-]?%))?\}/g;
  let last = 0, m;
  while ((m = re.exec(src))) {
    push(src.slice(last, m.index));
    if (m[0] === '[D]') {
      const el = ab.dmg === 'elemental';
      push(el ? 'dano elemental' : 'dano físico', el ? (element && ELEMENTS[element] ? ELEMENTS[element].color : AB_KW.ele) : AB_KW.fis);
    } else if (m[1]) {
      const st = STATUS_DEFS[m[1]];
      push(st ? st.name : m[1], st ? st.color : null);
    } else if (m[2]) push(m[3], AB_KW[m[2]] || null);
    else push(abFmt(abPath(ab, m[4]), m[5]));
    last = re.lastIndex;
  }
  push(src.slice(last));
  return out;
}

// Referência das distâncias de empurrão e arremesso nas fichas: quem empurra com Força 15, alvo de 50 kg
const AB_REF = { str: 15, weight: 50 };
const abPx = (v) => abNum(Math.round(v)) + ' px';

// Alcance e área de cada tipo de habilidade, medidos como o motor mede (js/battle.js):
//  - "da borda do corpo": conta a partir da borda do corpo de quem usa (o corpo tem 8,5 + 5 × tamanho px de
//    raio), então um monstro maior alcança mais longe do centro (edge: a ficha mostra quanto, com o tamanho);
//  - tiros: o alcance é a distância para mirar; o tiro voa 30 px além.
// Devolve { range, area, rangeEdge, areaEdge, rangeShot, rows: [[rótulo, valor]] }
function abGeo(ab) {
  const g = { range: null, area: null, rangeEdge: false, areaEdge: false, rangeShot: false, rows: [] };
  const R = ab.range, r = ab.radius;
  const edge = (v) => abPx(v) + ' da borda do corpo';
  const shot = (what) => { g.range = abPx(R) + ' (' + what + ' vai até ' + abPx(R + 30) + ')'; g.rangeShot = true; };
  const self = (t) => { g.range = t || 'em si'; };
  switch (ab.kind) {
    case 'melee': g.range = edge(R || 12) + ' (corpo a corpo)'; g.rangeEdge = true; g.area = '1 alvo'; break;
    case 'flurry':
      g.range = edge(R || 14) + ' (corpo a corpo)'; g.rangeEdge = true;
      g.area = '1 alvo, ' + (ab.hits || 5) + ' golpes seguidos (1 a cada ' + abNum(ab.interval || 0.12) + ' s); corre atrás do alvo por até 1,4 s';
      break;
    case 'grab': g.range = edge(R || 16) + ' (corpo a corpo)'; g.rangeEdge = true; g.area = '1 alvo, arremessado para longe'; break;
    case 'projectile':
      shot('o tiro');
      g.area = ab.pierce ? 'atravessa: acerta todos os inimigos no caminho' : ab.homing ? '1 alvo (o tiro persegue o alvo)' : 'o primeiro inimigo no caminho (obstáculos bloqueiam)';
      g.rows.push(['VELOCIDADE DO TIRO', abNum(ab.speed || 240) + ' px/s']);
      break;
    case 'multiProjectile':
      shot('cada tiro');
      g.area = (ab.count || 3) + ' tiros em leque de ' + abNum((ab.spread || 12) * ((ab.count || 3) - 1)) + '° (cada um para no primeiro inimigo)';
      g.rows.push(['VELOCIDADE DOS TIROS', abNum(ab.speed || 240) + ' px/s']);
      break;
    case 'hook':
      shot('o gancho');
      g.area = 'o primeiro inimigo no caminho, puxado até encostar em si';
      g.rows.push(['VELOCIDADE DO GANCHO', abNum(ab.speed || 240) + ' px/s']);
      break;
    case 'wave':
      shot('a onda');
      g.area = 'faixa de ' + abPx((ab.width || 14) * 2) + ' de largura que atravessa todos os inimigos no caminho';
      g.rows.push(['VELOCIDADE DA ONDA', abNum(ab.speed || 200) + ' px/s']);
      break;
    case 'telekinesis':
      g.range = abPx(R);
      g.area = '1 alvo: arremessa o objeto mais perto de si (a até 170 px), que voa até 260 px; sem objeto, lança um orbe psíquico (até 200 px)';
      g.rows.push(['VELOCIDADE DO OBJETO', abNum(ab.speed || 230) + ' px/s']);
      break;
    case 'cone': case 'channel':
      g.range = edge(R); g.rangeEdge = true;
      g.area = 'cone de ' + abNum(ab.angle || 50) + '° à frente' + (ab.kind === 'channel' ? ', que gira atrás do alvo' : '');
      break;
    case 'aoeSelf': self(); g.area = 'raio de ' + edge(r); g.areaEdge = true; break;
    case 'spin': self('em si (anda até o alvo enquanto gira)'); g.area = 'raio de ' + edge(r); g.areaEdge = true; break;
    case 'quake':
      self(); g.area = 'raio de ' + edge(r); g.areaEdge = true;
      g.rows.push(['OBJETOS ARREMESSADOS', 'até ' + (ab.props || 3) + ', a até ' + abPx(ab.propRange || 110) + ' de si']);
      break;
    case 'taunt': self(); g.area = 'inimigos a até ' + abPx(r || 90) + ' (de borda a borda)'; break;
    case 'buffAllies': case 'healAoe': case 'purify': case 'shieldAoe': self(); g.area = 'aliados a até ' + abPx(r) + ' de si (de centro a centro), inclusive ele mesmo'; break;
    case 'smoke': self(); g.area = 'nuvem de ~' + abPx(r || 55) + ' de raio em volta de si'; break;
    case 'aoeTarget':
      g.range = abPx(R); g.area = 'círculo de ' + abPx(r) + ' de raio no alvo (acerta quem encostar nele)';
      g.rows.push(['CAI DEPOIS DE', abNum(ab.delay || 1) + ' s']);
      break;
    case 'rain':
      g.range = abPx(R || 60);
      g.area = (ab.count || 5) + ' impactos de ' + abPx(ab.impact || 20) + ' de raio espalhados num círculo de ' + abPx(r || 55) + ' (o 1º cai no alvo)';
      g.rows.push(['IMPACTOS', 'o 1º depois de ' + abNum(ab.delay || 0.6) + ' s, os outros a cada ' + abNum(ab.interval || 0.22) + ' s']);
      break;
    case 'bomb':
      g.range = abPx(R || 60); g.area = 'explode num círculo de ' + abPx(r || 44) + ' em volta do alvo (a carga anda com ele)';
      g.rows.push(['EXPLODE DEPOIS DE', abNum(ab.delay || 2) + ' s']);
      break;
    case 'zone': case 'spores': case 'caltrops': case 'healRain': case 'sanctuary':
      g.range = abPx(R || 60); g.area = 'mancha de ~' + abPx(r || 44) + ' de raio no alvo';
      break;
    case 'vortex':
      g.range = abPx(R || 60); g.area = 'círculo de ' + abPx(r || 70) + ' de raio no alvo';
      g.rows.push(['PUXÃO', 'para o centro, a até ' + abNum(ab.pull || 85) + ' px/s (60% disso na borda); chefes 20%, escorregadios 50%']);
      break;
    case 'trap': g.range = abPx(R || 60) + ' (no caminho do alvo)'; g.area = 'armadilha de ' + abPx(r || 14) + ' de raio (dispara no 1º inimigo que pisar)'; break;
    case 'beam': case 'gaze': g.range = abPx(R || 60); g.area = '1 alvo (direto, sem projétil: não dá para bloquear)'; break;
    case 'chain': g.range = abPx(R || 60); g.area = '1 alvo, depois salta para o inimigo mais perto a até ' + abPx(ab.jumpRange || 90); break;
    case 'heal': case 'revive': case 'shieldAlly': case 'guard': case 'energyGift': case 'lifeGift': case 'cocoon':
      g.range = abPx(R || 60); g.area = '1 aliado'; break;
    case 'swap': g.range = abPx(R || 60); g.area = '1 aliado; no lugar novo, provoca os inimigos a até ' + abPx(r || 60) + ' (de borda a borda)'; break;
    case 'wall': g.range = 'entre a equipe e o alvo (a até 70 px do centro da equipe)'; g.area = 'muralha de 3 blocos (~58 px de largura)'; break;
    case 'totem': g.range = abPx(R || 60) + ' (o totem fica a 65% do caminho até o alvo)'; g.area = 'o inimigo mais perto do totem, a até ' + abPx(ab.reach || 70); break;
    case 'garden': self('perto dos aliados mais feridos (20 px atrás deles)'); g.area = (ab.count || 2) + ' abóboras'; break;
    case 'dash':
      g.range = abPx(R || 60); g.area = '1 alvo: corre até ele a 3,2× o movimento (pelo menos 170 px/s) por até 0,6 s';
      break;
    case 'leap': g.range = abPx(R || 60); g.area = 'círculo de ' + abPx(r) + ' de raio onde cai (0,6 s no ar; acerta quem encostar)'; break;
    case 'dive': g.range = abPx(R || 60); g.area = 'círculo de ' + abPx(r) + ' de raio onde emerge (mais meio corpo)'; break;
    case 'swoop': g.range = abPx(R || 60); g.area = '1 alvo: voa até ele a 3,5× o movimento (pelo menos 210 px/s) e volta'; break;
    case 'blink': g.range = abPx(R || 60); g.area = '1 alvo: aparece colado nele e golpeia'; break;
    case 'clones': self(); g.area = '2 ilusões, a 28 px de cada lado'; break;
    case 'trail': self(); g.area = 'rastro: poças de ' + abPx(11) + ' de raio a cada 0,28 s, que duram 2,5 s'; break;
    case 'counter': self(); g.area = 'revida quem o golpear corpo a corpo'; break;
    case 'phase': case 'retreat': self('em si (reação a ataques anunciados)'); g.area = 'só ele'; break;
    default: self(); g.area = 'só ele';
  }
  return g;
}
const AB_STAT_NAME = { str: 'Força', elem: 'Elemento' };
// passivas: rótulo e formato de cada modificador numérico (os que são só "sim" ficam no texto)
const AB_MOD_ROWS = {
  defAdd: ['DEFESA', '+%'], edefAdd: ['DEFESA ELEMENTAL', '+%'], markResist: ['MARCAS NELE', '-dur'], regenPct: ['REGENERAÇÃO', '%/s'],
  evadeProj: ['DESVIO DE PROJÉTEIS', '%'], lowHpAtkSpd: ['VEL. DE ATAQUE (ABAIXO DE 50%)', '+%'], lowHpDmg: ['DANO (ABAIXO DE 50%)', '+%'],
  hpMult: ['VIDA', 'x+%'], weightMult: ['PESO', 'x±%'], thorns: ['DANO DEVOLVIDO', '%'], elemMult: ['ELEMENTO', 'x+%'],
  statusDurMult: ['DURAÇÃO DAS MARCAS', 'x+%'], regenMult: ['ENERGIA POR SEGUNDO', 'x+%'], reactionEnergy: ['ENERGIA POR REAÇÃO', 'n'],
  lowHpCrit: ['CRÍTICO (ALVO ABAIXO DE 50%)', '+%'], chaseMove: ['PERSEGUIÇÃO', '+%'], ignorePhys: ['GOLPE FÍSICO ATRAVESSA', '%'],
  allyKoDmg: ['DANO POR ALIADO CAÍDO', '+%'], allyKoDef: ['DANO RECEBIDO POR ALIADO CAÍDO', '-%'], moveMult: ['MOVIMENTO', 'x+%'],
  evadeAdd: ['ESQUIVA DE ATAQUES BÁSICOS', '+%'], dodgeAdd: ['ESQUIVA DE ATAQUES ANUNCIADOS', '%'], reactionResist: ['DANO DE REAÇÕES', '-%'],
  auraEnergy: ['ENERGIA DOS ALIADOS (A ATÉ 95 PX)', '+n/s'], auraHeal: ['CURA RECEBIDA PELOS ALIADOS (A ATÉ 95 PX)', '+%'], unstable: ['ATRIBUTO SORTEADO', '+%'],
  critAdd: ['CRÍTICO', '+%'], rangeMult: ['ALCANCE À DISTÂNCIA', 'x+%'], atkSpdMult: ['VEL. DE ATAQUE', 'x+%'], ccReduce: ['CONTROLES NELE', '-dur'],
  guard: ['DANO DOS ALIADOS QUE RECEBE (A ATÉ 55 PX)', '%'], guardDef: ['DEFESA (COM ALIADO A ATÉ 90 PX)', '+%'], tauntPulse: ['PROVOCA A CADA', 's'],
  healAura: ['CURA DOS ALIADOS (A ATÉ 80 PX)', '%/s'], healPower: ['FORÇA DAS CURAS E ESCUDOS', '+%'], koHeal: ['VIDA AO NOCAUTEAR', '%'],
  koEnergy: ['ENERGIA AO NOCAUTEAR', 'n'], execute: ['DANO EM ALVOS ABAIXO DE 35%', '+%'], farDmg: ['DANO A MAIS DE 90 PX', '+%'],
  ccMult: ['DURAÇÃO DOS CONTROLES', 'x+%'], drainHit: ['ENERGIA ROUBADA POR ACERTO', 'n'], lifesteal: ['ROUBO DE VIDA', '%'],
  rescueHeal: ['CURA DE RESGATE', '%'], rescueCd: ['RECARGA DO RESGATE', 's'], packDmg: ['DANO POR ALIADO A ATÉ 80 PX', '+%'], terrain: ['DANO NO PRÓPRIO CHÃO', '+%'],
};
function abModVal(v, how) {
  const nu = (n, u, p) => ({ p: p || '', n, u: u || '' });
  switch (how) {
    case '+%': return nu(abNum(v * 100), '%', '+');
    case '-%': return nu(abNum(v * 100), '%', '-');
    case '-dur': return nu(abNum(v * 100), '% menos tempo');
    case '%': return nu(abNum(v * 100), '%');
    case '%/s': return nu(abNum(v * 100), '% da vida por s');
    case 'x+%': return nu(abNum((v - 1) * 100), '%', '+');
    case 'x±%': return nu(abNum(Math.abs(v - 1) * 100), '%', v >= 1 ? '+' : '-');
    case '+n/s': return nu(abNum(v), ' por s', '+');
    case 's': return nu(abNum(v), ' s');
    default: return nu(abNum(v));
  }
}

// Cabeçalho e valores de UMA versão da habilidade (já com a estrela da parte aplicada).
// As linhas com escalonamento guardam o poder (a ficha calcula base e % do atributo); as outras, o texto pronto.
function abSheet(ab, element) {
  const head = [], rows = [];
  const row = (k, v, extra) => rows.push(Object.assign({ k, v }, extra || {}));
  // número + unidade: { p: texto antes, n: número, u: unidade } (só o número muda de uma estrela para outra)
  const nu = (n, u, p) => ({ p: p || '', n, u: u || '' });
  const s = (v) => nu(abNum(v), ' s');
  const pc = (v, u) => nu(abNum(v * 100), '%' + (u || ''));
  let geo = null;
  // ---- cabeçalho ----
  if (ab.slot === 'passive') head.push({ k: 'PASSIVA', v: 'sempre ativa' });
  else {
    head.push({ k: 'ENERGIA', v: nu(abNum1(ab.cost)) });
    // o ataque básico não tem conjuração: sai a cada 1 ÷ velocidade de ataque; as especiais conjuram antes
    if (ab.slot === 'basic') head.push({ k: 'RITMO', v: '1 golpe a cada 1 ÷ vel. de ataque', geo: 'atk' });
    else head.push({ k: 'CONJURAÇÃO', v: ab.cast > 0 ? s(ab.cast) : 'instantânea', geo: ab.cast > 0 ? 'cast' : null });
    if (ab.atkSpdMult && ab.slot === 'basic') head.push({ k: 'VEL. DE ATAQUE', v: (ab.atkSpdMult >= 1 ? '+' : '-') + abNum(Math.abs(ab.atkSpdMult - 1) * 100) + '%' });
    geo = abGeo(ab);
    head.push({ k: 'ALCANCE', v: geo.range, geo: geo.rangeEdge ? 'edge' : geo.rangeShot ? 'shot' : null, wide: true });
    head.push({ k: 'ÁREA', v: geo.area, geo: geo.areaEdge ? 'areaEdge' : null, wide: true });
    if (ab.duration) head.push({ k: 'DURAÇÃO', v: s(ab.duration) });
  }
  // ---- dano, cura e escudo (com escalonamento) ----
  const stat = ab.dmg === 'elemental' || ab.scale === 'elem' ? 'elem' : 'str';
  const scaled = (label, power, statKey, extra) => row(label, null, Object.assign({ power, stat: statKey }, extra || {}));
  if (ab.dmg && ab.power > 0) {
    const tipo = ab.dmg === 'elemental' ? 'DANO ELEMENTAL' : 'DANO FÍSICO';
    const per = { flurry: ' POR GOLPE', spin: ' POR ACERTO', channel: ' POR TOQUE', zone: ' A CADA 0,5 S', trail: ' A CADA 0,5 S', vortex: ' A CADA 0,5 S', rain: ' POR IMPACTO', multiProjectile: ' POR ESPINHO', totem: ' POR DISPARO', chain: ' NO 1º ALVO', counter: ' DO REVIDE' }[ab.kind] || '';
    scaled(tipo + per, ab.power, stat, { c: ab.dmg === 'elemental' ? (element && ELEMENTS[element] ? ELEMENTS[element].color : AB_KW.ele) : AB_KW.fis });
  }
  if ((ab.kind === 'heal' || ab.kind === 'lifeGift') && ab.power > 0) scaled('CURA (ALVO ÚNICO)', ab.power, 'elem', { c: AB_KW.cura });
  if ((ab.kind === 'healAoe' || ab.kind === 'purify') && ab.power > 0) scaled('CURA EM CADA ALIADO', ab.power, 'elem', { c: AB_KW.cura });
  if (ab.kind === 'hot' && ab.power > 0) scaled('CURA EM CADA UM (AO LONGO DO TEMPO)', ab.power, 'elem', { c: AB_KW.cura });
  if (ab.kind === 'cocoon' && ab.power > 0) scaled('CURA AO SAIR', ab.power, 'elem', { c: AB_KW.cura });
  if (ab.tickHeal) scaled('CURA A CADA 0,5 S', ab.tickHeal, 'elem', { c: AB_KW.cura });
  if (ab.kind === 'revive') {
    row('REVIVE COM', nu('35', '% da vida'), { c: AB_KW.cura }); scaled('CURA (SEM NOCAUTEADOS)', ab.power, 'elem', { c: AB_KW.cura });
    if (ab.shield) scaled('ESCUDO (SEM NOCAUTEADOS)', ab.shield, 'elem', { c: AB_KW.escudo }); else row('ESCUDO (SEM NOCAUTEADOS)', nu('12', '% da vida'), { c: AB_KW.escudo });
  } else if (ab.shield) scaled(ab.kind === 'shieldAoe' ? 'ESCUDO EM CADA ALIADO' : ab.kind === 'shieldAlly' ? 'ESCUDO (ALVO ÚNICO)' : 'ESCUDO', ab.shield, 'elem', { c: AB_KW.escudo });
  if (ab.emergency) row('CURA ABAIXO DE 30% DA VIDA', nu(abNum((ab.emergency - 1) * 100), '%', '+'), { c: AB_KW.cura });
  if (ab.shieldPct) row('ESCUDO', pc(ab.shieldPct, ' da vida'), { c: AB_KW.escudo });
  if (ab.healPct) row(ab.kind === 'hot' ? 'CURA (AO LONGO DO TEMPO)' : ab.kind === 'cocoon' ? 'CURA AO SAIR' : 'CURA', pc(ab.healPct, ' da vida'), { c: AB_KW.cura });
  if (ab.selfPct) row('CUSTO EM VIDA', pc(ab.selfPct, ' da própria vida'));
  if (ab.lifesteal) row('ROUBO DE VIDA', pc(ab.lifesteal, ' do dano'), { c: AB_KW.cura });
  // ---- efeitos ----
  const stName = (id) => (STATUS_DEFS[id] ? STATUS_DEFS[id].name.toUpperCase() : id);
  const stColor = (id) => (STATUS_DEFS[id] ? STATUS_DEFS[id].color : null);
  const ap = ab.apply;
  if (ap) {
    if (ap.stun) row('ATORDOAMENTO', s(ap.stun), { c: stColor('stunned') });
    if (ap.status) row(stName(ap.status), s(ap.dur), { c: stColor(ap.status) });
    if (ap.status2) row(stName(ap.status2), s(ap.dur2), { c: stColor(ap.status2) });
    if (ap.healPct) row('CURA', pc(ap.healPct, ' da vida'), { c: AB_KW.cura });
  }
  const hit = ab.hit;
  if (hit) {
    const cada = hit.every ? ' (A CADA ' + hit.every + ' ACERTOS)' : hit.chance ? ' (' + abNum(hit.chance * 100) + '% DE CHANCE)' : '';
    if (hit.status) row(stName(hit.status) + cada, s(hit.dur), { c: stColor(hit.status) });
    if (hit.status2) row(stName(hit.status2) + cada, s(hit.dur2), { c: stColor(hit.status2) });
    if (hit.stun) row('ATORDOAMENTO' + cada, s(hit.stun), { c: stColor('stunned') });
    if (hit.poison) row('VENENO', nu(String(hit.poison), ' dose por acerto (até 5)'), { c: stColor('poisoned') });
    if (hit.pull) row('PUXÃO' + cada, abPx(pullDistance(hit.pull)) + ' na direção de quem usa', { note: 'Não depende de peso nem de Força; não puxa chefes nem quem é escorregadio.' });
    if (hit.ricochet) row('RICOCHETE', '50% do dano, a até ' + abNum(hit.ricochet) + ' px');
    if (hit.splash) row('RESPINGO', '50% do dano, a até ' + abNum(hit.splash) + ' px');
    if (hit.healAlly) row('CURA NO ALIADO MAIS FERIDO' + cada, pc(hit.healAlly, ' do dano'), { c: AB_KW.cura });
    if (hit.shieldPct) row('ESCUDO POR ACERTO', pc(hit.shieldPct, ' da vida (até 15%)'), { c: AB_KW.escudo });
    // (v0.45) efeitos em quem bate e nos aliados
    if (hit.selfStatus) row(stName(hit.selfStatus) + ' EM SI' + cada, s(hit.selfDur), { c: stColor(hit.selfStatus) });
    if (hit.allyStatus) row(stName(hit.allyStatus) + (hit.allyStatus === 'regen' ? ' NO ALIADO MAIS FERIDO' : ' NO ALIADO MAIS PERTO') + cada, s(hit.allyDur), { c: stColor(hit.allyStatus) });
    if (hit.allyPct) row('CURA DO ALIADO (REGENERANDO)', pc(hit.allyPct, ' da vida por s'), { c: AB_KW.cura });
    if (hit.allyShield) row('ESCUDO NO ALIADO MAIS FERIDO' + cada, pc(hit.allyShield, ' da vida dele, por 3 s'), { c: AB_KW.escudo });
    if (hit.allyEnergy) row('ENERGIA PARA O ALIADO COM MENOS' + cada, nu(abNum(hit.allyEnergy)), { c: AB_KW.energia });
    if (hit.cleanseAlly) row('EFEITOS NEGATIVOS TIRADOS' + cada, nu(String(hit.cleanseAlly), ' do aliado com mais'));
  }
  if (ab.nextCrit) row('PRÓXIMO ATAQUE', 'crítico com +50% de dano', { c: AB_KW.critico });
  if (ab.elemFx) {
    const E = ab.elemFx, parts = [];
    if (E.water) parts.push('Água: empurra ' + abPx(knockDistance(E.water.knock, AB_REF.str, AB_REF.weight)) + (ab.kind === 'channel' ? ' por pulso' : ''));
    if (E.electric) parts.push('Eletricidade: atordoa ' + abNum(E.electric.stun) + ' s');
    if (E.fire) parts.push('Fogo: queima ' + abNum(E.fire.burn) + ' s');
    if (E.earth) parts.push(E.earth.stun ? 'Terra: atordoa ' + abNum(E.earth.stun) + ' s' : 'Terra: Lento ' + abNum(E.earth.dur) + ' s');
    row('EFEITO POR ELEMENTO', parts.join(' · '));
  }
  if (ab.knock) row('EMPURRÃO', abPx(knockDistance(ab.knock, AB_REF.str, AB_REF.weight)) + ' num alvo de ' + AB_REF.weight + ' kg (com Força ' + AB_REF.str + ')', {
    knock: ab.knock,
    note: 'Escala com a Força de quem empurra (× √(Força ÷ 15)) e com o peso do alvo (× √(50 ÷ peso)), até ' + abPx(knockDistance(1e9, 1, 1)) +
      '. O tamanho pesa pelo peso (peso da raça × tamanho²). Bater em parede ou obstáculo ainda rápido: 4% da vida de dano e 0,3 s atordoado.',
  });
  if (ab.kind === 'grab') row('ARREMESSO', abPx(throwDistance(AB_REF.str, AB_REF.weight)) + ' num alvo de ' + AB_REF.weight + ' kg (com Força ' + AB_REF.str + ')', {
    throw: true,
    note: 'Escala com a Força (× √(Força ÷ 15)) e com o peso do alvo (× √(50 ÷ peso)), até ' + abPx(THROW.max) + '; abaixo de ' + abPx(THROW.min) +
      ' não arremessa (pesado demais: metade do dano). Batendo em obstáculo ou parede: +60% do dano e 0,6 s atordoado.',
  });
  if (ab.armorPen) row('IGNORA DEFESA', abNum(ab.armorPen * 100) + '%', { c: AB_KW.defesa });
  if (ab.bleedBonus) row('EM ALVO SANGRANDO', '+' + abNum(ab.bleedBonus * 100) + '% de dano e cura 20% do dano', { c: stColor('bleeding') });
  if (ab.execute) row('ABAIXO DE ' + abNum(ab.execute.below * 100) + '% DA VIDA', '+' + abNum(ab.execute.bonus * 100) + '% de dano');
  if (ab.farBonus) row('A MAIS DE ' + abNum(ab.farBonus.dist) + ' PX', '+' + abNum(ab.farBonus.bonus * 100) + '% de dano');
  if (ab.markMult) row('MARCA ELEMENTAL', 'dura +' + abNum((ab.markMult - 1) * 100) + '%', { c: AB_KW.marca });
  if (ab.drain) row('ENERGIA ROUBADA', abNum(ab.drain), { c: AB_KW.energia });
  if (ab.amount) row('ENERGIA DADA', abNum(ab.amount), { c: AB_KW.energia });
  if (ab.detonate) row('POR EFEITO CONSUMIDO', '+' + abNum(ab.detonate * 100) + '% de dano (até 4)');
  if (ab.plague) { row('PRAGA POR SEGUNDO', pc(ab.plague.pct, ' da vida'), { c: stColor('plague') }); row('DURAÇÃO DA PRAGA', s(ab.plague.dur), { c: stColor('plague') }); row('SALTOS DA PRAGA', ab.plague.jumps + ' (a até ' + abNum(ab.plague.range) + ' px)'); }
  if (ab.kind === 'chain') row('SALTOS', ab.jumps + ' (' + abNum(ab.falloff * 100) + '% do dano a cada salto, a até ' + abNum(ab.jumpRange) + ' px)');
  if (ab.count && ab.kind === 'hot') row('ALIADOS', String(ab.count));
  if (ab.count && ab.kind === 'garden') row('ABÓBORAS', ab.count + ' (25% da vida cada)', { c: AB_KW.cura });
  if (ab.share) row('DANO DESVIADO PARA SI', abNum(ab.share * 100) + '%');
  if (ab.wallStun) row('ATORDOA AO BATER', s(ab.wallStun), { c: stColor('stunned') });
  if (ab.tick) row('A CADA', s(ab.tick));
  if (ab.every && ab.kind === 'totem') row('DISPARO', 'a cada ' + abNum(ab.every) + ' s');
  if (ab.ground) row('CHÃO COM EFEITO', nu(abNum(ab.ground.dur), ' s', 'raio ' + abNum(ab.ground.r) + ' px por '), { c: AB_KW.chao });
  if (ab.webZone) row('TEIA NO CHÃO', nu(abNum(ab.webZone.dur), ' s', 'raio ' + abNum(ab.webZone.r) + ' px por '));
  if (ab.rocks) row('PEDRAS NO CHÃO', nu(abNum(ab.rocksDur), ' s', ab.rocks + ' por '));
  if (ab.dashDist) row('DISTÂNCIA', abPx(ab.dashDist) + (ab.kind === 'retreat' ? ' para longe do inimigo, em 0,3 s' : ', some e reaparece fora do ataque'));
  if (geo) for (const [k, v] of geo.rows) row(k, v);
  if (ab.mods) for (const k in AB_MOD_ROWS) if (typeof ab.mods[k] === 'number') row(AB_MOD_ROWS[k][0], abModVal(ab.mods[k], AB_MOD_ROWS[k][1]));
  return { head, rows };
}

// Ficha completa: a habilidade em cada estrela da parte (1★ a 5★). O que muda com a estrela vira uma lista
// "1★ / 2★ / 3★ / 4★ / 5★" (a UI destaca a atual). opts: { element, lv (estrela atual da parte), stats }
// stats (do monstro, para os valores "neste monstro"): { str, elem, castSpd, atkSpd (sem o do ataque básico),
// size, rangeMult }
function abilityDetail(abIn, opts = {}) {
  const base = (abIn && ABILITIES[abIn.id]) || abIn;
  const lv = Math.max(1, Math.min(opts.lv != null ? opts.lv : (abIn && abIn.lv) || 1, PART_LV_MAX));
  const lvAb = (l) => (base.slot === 'passive' ? leveledPassive(base, l) : leveledAbility(base, l));
  const sheets = [];
  for (let l = 1; l <= PART_LV_MAX; l++) sheets.push(abSheet(lvAb(l), opts.element));
  // a estrela não cria nem tira linhas, só muda números: junta linha a linha
  const str = (v) => (v && typeof v === 'object' ? v.p + v.n + v.u : v);
  const zip = (pick) => {
    const vs = sheets.map(pick);
    if (vs.every((v) => str(v) === str(vs[0]))) return { v: str(vs[0]) };
    const f = vs[0];
    if (f && typeof f === 'object' && vs.every((v) => v && typeof v === 'object' && v.p === f.p && v.u === f.u)) return { pre: f.p || null, vals: vs.map((v) => v.n), unit: f.u || null };
    return { vals: vs.map(str) };
  };
  const st = opts.stats || null;
  // valores deste monstro: conjuração com a velocidade de conjuração, ritmo do básico, alcance e área com o
  // tamanho do corpo (medidos da borda), tiro com o alcance da passiva
  const nowOf = (h) => {
    if (!st || !h.geo) return null;
    switch (h.geo) {
      case 'cast': return st.castSpd != null ? abNum(base.cast * (1 - clamp(st.castSpd, 0, 0.6))) + ' s neste monstro' : null;
      case 'atk': return st.atkSpd ? '1 golpe a cada ' + abNum(1 / (st.atkSpd * (base.atkSpdMult || 1))) + ' s neste monstro' : null;
      case 'edge': return st.size != null ? abPx(base.range + bodyRadius(st.size)) + ' do centro neste monstro, de corpo com ' + abPx(bodyRadius(st.size)) + ' de raio' : null;
      case 'areaEdge': return st.size != null ? 'raio de ' + abPx(base.radius + bodyRadius(st.size)) + ' do centro neste monstro' : null;
      case 'shot': return st.rangeMult && st.rangeMult !== 1 ? abPx(base.range * st.rangeMult) + ' neste monstro (passiva)' : null;
    }
    return null;
  };
  const head = sheets[0].head.map((h, i) => Object.assign({ k: h.k }, h.wide ? { wide: true } : null, zip((sh) => sh.head[i].v), nowOf(h) ? { now: nowOf(h) } : null));
  const rows = sheets[0].rows.map((r, i) => {
    const out = { k: r.k, c: r.c || null };
    if (r.note) out.note = r.note;
    if (r.power == null) {
      // empurrão e arremesso com a Força deste monstro (alvo de 50 kg e de 120 kg)
      if (st && st.str != null && (r.knock || r.throw)) {
        const d = (w) => abPx(r.knock ? knockDistance(r.knock, st.str, w) : throwDistance(st.str, w));
        out.nowText = '≈ ' + d(AB_REF.weight) + ' com a Força deste monstro (' + abNum1(st.str) + ') num alvo de ' + AB_REF.weight + ' kg; ' + d(120) + ' num de 120 kg; ' + d(20) + ' num de 20 kg';
      }
      return Object.assign(out, zip((sh) => sh.rows[i].v));
    }
    const b = zip((sh) => abNum1(sh.rows[i].power * 0.5)), sc = zip((sh) => abPct(sh.rows[i].power / 30 * 100));
    out.vals = b.vals || [b.v];
    out.scale = { vals: sc.vals || [sc.v], stat: AB_STAT_NAME[r.stat] };
    if (opts.stats && opts.stats[r.stat] != null) {
      out.now = abNum1(sheets[lv - 1].rows[i].power * (0.5 + opts.stats[r.stat] / 30));
      out.nowStat = abNum1(opts.stats[r.stat]);
    }
    return out;
  });
  const crit = base.slot !== 'passive' && typeof critText === 'function' ? critText(base) : '';
  const heals = base.kind === 'heal' || base.kind === 'healAoe' || base.kind === 'purify' || base.kind === 'revive';
  return {
    name: abilityName(base, opts.element), slot: base.slot, lv, head, rows,
    text: abilityTextSegments(lvAb(lv), opts.element),
    crit: crit ? (base.dmg && base.power > 0 ? '+25% de dano e ' : '') + crit + '.' : null,
    elemNote: base.dmg === 'elemental' || (base.dmg && base.power > 0 && base.scale === 'elem'),
    // com o que a habilidade escala: Força, Elemento ou nenhum dos dois (debuffs, buffs, esquivas: crescem com as estrelas)
    scaling: base.slot === 'passive' ? null : base.dmg && base.power > 0 ? AB_STAT_NAME[base.dmg === 'elemental' || base.scale === 'elem' ? 'elem' : 'str'] : heals ? 'Elemento' : 'nenhum',
  };
}

// Ficha da parte especial: o elemento e o que cada estrela dá (marcas e reações)
function elementPartDetail(mon) {
  const lv = partLv(mon, 'special');
  const vals = (fn) => { const a = []; for (let l = 1; l <= PART_LV_MAX; l++) a.push(fn(l - 1)); return a; };
  return {
    lv, element: mon.element,
    rows: [
      { k: 'DURAÇÃO DAS MARCAS QUE APLICA', pre: '+', vals: vals((s) => abNum(PART_LV.mark * s * 100)), unit: '%', c: AB_KW.marca },
      { k: 'EFEITOS DAS REAÇÕES QUE CAUSA', pre: '+', vals: vals((s) => abNum(PART_LV.reaction * s * 100)), unit: '%', c: AB_KW.marca },
    ],
  };
}
