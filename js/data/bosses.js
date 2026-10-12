'use strict';
// =============================================================
// Chefes únicos: cada chefe é uma criatura inteira, feita à mão, sem a biologia de partes dos monstros
// comuns (um dragão é um dragão inteiro, uma serpente marinha é uma serpente inteira). Aqui ficam os dados
// que valem nos dois lados (servidor e aparelho):
//  - porte: tamanho na luta de chefe e quando docilizado (bem menor, perto do tamanho dos monstros da
//    equipe, só que grande). Todos os chefes da história lutam no porte ENORME (decisão de design: nada
//    de chefe pequeno); pequeno e médio ficam no quadro para conteúdo futuro;
//  - nomes das "partes", só para as telas (a criatura não troca partes: nada de mutação nem troca de
//    habilidade no Laboratório; as estrelas das partes continuam valendo);
//  - o kit de habilidades: cada habilidade é própria do chefe (derivada de uma habilidade base, com nome,
//    texto e números próprios). Na luta de chefe vale a versão de chefe (bossVer: áreas maiores, efeitos
//    mais longos); docilizado, a versão equilibrada (os números da própria habilidade).
// O visual fica em js/models/bosses.js (Models.register('boss:<modelo>')); comportamentos, vida e dano da
// luta ficam em conteudo/bosses.json.
// =============================================================

const BOSS_PORTES = {
  pequeno: { name: 'Pequeno', size: 1.5, tamed: 1.25 },
  medio: { name: 'Médio', size: 2.1, tamed: 1.35 },
  enorme: { name: 'Enorme', size: 2.8, tamed: 1.5 },
};

// habilidades dos chefes: [id, base, { name, ...números próprios, bossVer: {...} }, texto (opcional; sem texto, o da base)]
const BOSS_ABILITY_DEFS = [
  // Rei do Bosque: lobo ancestral coberto de musgo, com uma coroa de galhos
  ['kingMossClaw', 'claw', { name: 'Garras Musgosas', power: 9, hit: { every: 3, status: 'bleeding', dur: 2.5 }, bossVer: { range: 20 } }],
  ['kingMossHide', 'thickHide', { name: 'Pelagem de Musgo', mods: { edefAdd: 0.12, markResist: 0.5, regenPct: 0.004 }, desc: '' },
    'Pelagem grossa coberta de musgo vivo: +{mods.edefAdd:%} de [K:defesa:Defesa Elemental], as [K:marca:marcas] elementais duram metade nele e recupera {mods.regenPct:%} da vida por segundo.'],
  ['kingHowl', 'roar', { name: 'Uivo do Rei', bossVer: { radius: 110, knock: 70, apply: { status: 'weakened', dur: 5 } } }],
  ['kingPounce', 'charge', { name: 'Bote Selvagem', bossVer: { range: 220, power: 32 } }],
  // Dama das Águas: serpente marinha de véus e barbatanas, com uma pérola na fronte
  ['ladyTideLash', 'whip', { name: 'Açoite da Maré', keys: ['magia'], dmg: 'elemental', power: 7, hit: { every: 3, pull: 26 }, bossVer: { range: 48 } }],
  ['ladyPearlScales', 'regeneration', { name: 'Escamas Perolíferas', mods: { regenPct: 0.012, edefAdd: 0.06 }, desc: '' },
    'Escamas de madrepérola: recupera {mods.regenPct:%} da vida por segundo (menos enquanto Sangra, Queima ou está Envenenada) e tem +{mods.edefAdd:%} de [K:defesa:Defesa Elemental].'],
  ['ladyAbyssJet', 'jet', { name: 'Jato Abissal', names: null, bossVer: { range: 240, knock: 70 } }],
  ['ladyTidalWave', 'wave', { name: 'Maremoto', names: null, bossVer: { width: 24, range: 260, knock: 120 } }],
  // Rainha do Lodo: um mar de lama viva com uma coroa de ossos e juncos
  ['queenSludge', 'acidSpit', { name: 'Cuspe de Lodo', names: null, bossVer: { range: 150 } }],
  ['queenToxicBody', 'toxicBody', { name: 'Corpo de Lodo', mods: { toxic: 1, defAdd: 0.06 }, desc: '' },
    'Corpo de lama tóxica: quem o golpeia corpo a corpo leva uma dose de [S:poisoned] e ele tem +{mods.defAdd:%} de [K:defesa:Defesa].'],
  ['queenSporeCloud', 'sporeCloud', { name: 'Miasma Real', bossVer: { radius: 70, duration: 7 } }],
  ['queenMireVortex', 'vortex', { name: 'Redemoinho de Lama', names: null, bossVer: { radius: 95, duration: 3 } }],
  // Colosso de Pedra: gigante de rocha e musgo com um cristal pulsando no peito
  ['colossusFist', 'punch', { name: 'Punho de Rocha', power: 10, knock: 60, bossVer: { range: 18, knock: 90 } }],
  ['colossusShell', 'shell', { name: 'Couraça Viva', mods: { defAdd: 0.14, noArmorBreak: true }, desc: '' },
    'Pele de rocha maciça: +{mods.defAdd:%} de [K:defesa:Defesa]; docilizado, fica imune a [S:armorBreak] (na luta de chefe, não: é a resposta da carapaça).'],
  ['colossusQuake', 'quake', { name: 'Terremoto', bossVer: { radius: 100, knock: 50 } }],
  ['colossusLeap', 'crushingLeap', { name: 'Queda do Colosso', bossVer: { radius: 50, knock: 100 } }],
  // Fúria dos Céus: pássaro-trovão de asas enormes com penas que soltam faíscas
  ['furyPeck', 'peck', { name: 'Bicada Trovejante', keys: ['magia'], dmg: 'elemental', power: 5, bossVer: { range: 18 } }],
  ['furyStaticPlumes', 'conduit', { name: 'Plumas Estáticas', mods: { regenMult: 1.25, reactionEnergy: 15, evadeProj: 0.15 }, desc: '' },
    'Penas carregadas de estática: +{mods.regenMult:+%} de [K:energia:energia] por segundo, +{mods.reactionEnergy} de energia a cada reação que causar e {mods.evadeProj:%} de chance de desviar de projéteis.'],
  ['furyThunderChain', 'chainBolt', { name: 'Rajada de Raios', names: null, bossVer: { jumps: 5, jumpRange: 130 } }],
  ['furyStormDive', 'swoop', { name: 'Mergulho Tempestuoso', bossVer: { range: 200, knock: 90 } }],
  // Senhor das Brasas: salamandra colossal com rachaduras de magma e espinhos em chamas
  ['emberBite', 'claw', { name: 'Mordida Incandescente', keys: ['magia'], dmg: 'elemental', power: 7, hit: undefined, crit: { status: 'weakened', dur: 2 }, elemFx: { fire: { burn: 2 } }, bossVer: { range: 20 } },
    'Morde com mandíbulas em brasa, causando [D] e deixando o alvo [S:burning] por {elemFx.fire.burn} s (mais 15% do dano por segundo).'],
  ['emberMagmaBlood', 'hotBlood', { name: 'Sangue de Magma', mods: { lowHpAtkSpd: 0.3, lowHpDmg: 0.15, thorns: 0.08 }, desc: '' },
    'Sangue de magma: abaixo de 50% da vida, +{mods.lowHpAtkSpd:%} de velocidade de ataque e +{mods.lowHpDmg:%} de dano; quem o golpeia corpo a corpo se queima com {mods.thorns:%} do dano.'],
  ['emberLavaBreath', 'breath', { name: 'Sopro de Lava', names: null, bossVer: { range: 110, angle: 80 } }],
  ['emberRain', 'elementRain', { name: 'Chuva de Brasas', names: null, bossVer: { radius: 90, count: 8 } }],
  // Rei Espectral: pequeno rei fantasma de coroa e lanterna, com correntes e manto em farrapos
  ['wraithTouch', 'vampTouch', { name: 'Toque Gélido', keys: ['magia'], dmg: 'elemental', power: 7, lifesteal: 0.3, bossVer: { range: 22 } }],
  ['wraithEthereal', 'ethereal', { name: 'Forma Espectral', mods: { ignorePhys: 0.25, evadeProj: 0.1 }, desc: '' },
    'Meio fora deste mundo: {mods.ignorePhys:%} de chance de golpes físicos atravessarem sem causar dano e {mods.evadeProj:%} de chance de desviar de projéteis.'],
  ['wraithLament', 'terror', { name: 'Lamento', bossVer: { range: 190 } }],
  ['wraithStep', 'shadowStep', { name: 'Passo Espectral', bossVer: { range: 230 } }],
  // Guardiã da Alvorada: guardiã alada de armadura dourada, com um halo de sol
  ['dawnSpear', 'whip', { name: 'Espada Solar', keys: ['magia'], dmg: 'elemental', power: 8, range: 30, hit: { every: 3, status: 'blinded', dur: 1.5 }, crit: { stun: 0.4 }, bossVer: { range: 44 } },
    'Estocada da lança solar a até {range} px, causando [D]. A cada {hit.every} acertos, o brilho deixa o alvo [S:blinded] por {hit.dur} s.'],
  ['dawnPresence', 'divinePresence', { name: 'Presença da Alvorada', mods: { auraEnergy: 2.5, auraHeal: 0.1, defAdd: 0.06 }, desc: '' },
    'Aliados a até 95 px ganham +{mods.auraEnergy} de [K:energia:energia] por segundo e recebem {mods.auraHeal:%} mais [K:cura:cura]; ela tem +{mods.defAdd:%} de [K:defesa:Defesa].'],
  ['dawnJudgement', 'meteor', { name: 'Julgamento', names: null, bossVer: { radius: 56, delay: 1.3 } }],
  ['dawnAegis', 'barrier', { name: 'Égide da Aurora', bossVer: { shield: 50, duration: 6 } }],
  // Hidra do Brejo: hidra de cinco cabeças em pescoços longos, coberta de lodo e juncos
  ['hydraBites', 'bladeArm', { name: 'Mordidas da Hidra', power: 10, atkSpdMult: 1, armorPen: 0.2, bossVer: { range: 24 } }],
  ['hydraRegrowth', 'regeneration', { name: 'Cabeças que Renascem', mods: { regenPct: 0.014 }, desc: '' },
    'Cada ferida fecha e cada cabeça cortada volta: recupera {mods.regenPct:%} da vida por segundo, menos enquanto Sangra, Queima ou está Envenenada.'],
  ['hydraBogBreath', 'channelBreath', { name: 'Bafo do Brejo', names: null, bossVer: { range: 100, angle: 70 } }],
  ['hydraLunge', 'hook', { name: 'Bote da Hidra', bossVer: { range: 230 } }],
  // Titã de Basalto: gigante de rocha vulcânica com veias de lava e placas de obsidiana
  ['titanFist', 'punch', { name: 'Punho de Basalto', keys: ['paralisia', 'magia'], dmg: 'elemental', power: 10, knock: 60, bossVer: { range: 18, knock: 90 } }],
  ['titanBasaltSkin', 'heavyBody', { name: 'Pele de Basalto', mods: { hpMult: 1.15, weightMult: 1.6, defAdd: 0.06 }, desc: '' },
    'Pele de basalto: +{mods.hpMult:+%} de vida máxima, +{mods.weightMult:+%} de peso (resiste a empurrões e arremessos) e +{mods.defAdd:%} de [K:defesa:Defesa].'],
  ['titanStomp', 'stomp', { name: 'Pisão Vulcânico', bossVer: { radius: 80 } }],
  ['titanEruption', 'meteor', { name: 'Erupção', names: null, bossVer: { radius: 60 } }],
  // Dragão da Tormenta: dragão de asas enormes, chifres de raio e tempestade ao longo da espinha
  ['stormClaw', 'claw', { name: 'Garra da Tormenta', keys: ['paralisia', 'magia'], dmg: 'elemental', power: 9, hit: { every: 4, stun: 0.3 }, crit: { stun: 0.5 }, bossVer: { range: 22 } },
    'Rasga o alvo com garras carregadas, causando [D]. A cada {hit.every} acertos, a descarga deixa o alvo [S:stunned] por {hit.stun} s.'],
  ['stormScales', 'elementalAura', { name: 'Escamas de Tempestade', mods: { elemMult: 1.15, statusDurMult: 1.5 }, desc: '' },
    'Escamas carregadas: +{mods.elemMult:+%} de [K:elemento:Elemento] e as [K:marca:marcas] que o dragão aplica duram {mods.statusDurMult:+%} a mais.'],
  ['stormBreath', 'breath', { name: 'Sopro Relâmpago', names: null, bossVer: { range: 120, angle: 80 } }],
  ['stormDive', 'crushingLeap', { name: 'Queda da Tormenta', bossVer: { radius: 55, range: 230 } }],
  // Arauto do Eclipse: pequeno arauto flutuante, mascarado, com um anel de eclipse às costas
  ['eclipseOrb', 'spectralOrb', { name: 'Orbe do Eclipse', names: null, bossVer: { range: 170, speed: 180 } }],
  ['eclipseVeil', 'ethereal', { name: 'Véu do Eclipse', mods: { ignorePhys: 0.2, edefAdd: 0.1 }, desc: '' },
    'Envolto na sombra do eclipse: {mods.ignorePhys:%} de chance de golpes físicos atravessarem sem causar dano e +{mods.edefAdd:%} de [K:defesa:Defesa Elemental].'],
  ['eclipseDarkness', 'blindingFlash', { name: 'Escuridão Total', bossVer: { radius: 120 } }],
  ['eclipseDevour', 'plague', { name: 'Sombra Devoradora', bossVer: { range: 200 } }],
  // (v0.32) Tigre da Nevasca: tigre-dentes-de-sabre colossal, com cristais de gelo nas costas e hálito de geada
  ['tigerFrostFangs', 'claw', { name: 'Presas de Gelo', keys: ['magia'], dmg: 'elemental', power: 8, hit: { every: 3, status: 'slowed', dur: 1.5 }, bossVer: { range: 22 } },
    'Morde com as presas de gelo, causando [D]. A cada {hit.every} acertos, o frio deixa o alvo [S:slowed] por {hit.dur} s.'],
  ['tigerArcticPelt', 'thickHide', { name: 'Pelagem Ártica', mods: { edefAdd: 0.1, defAdd: 0.06, markResist: 0.5 }, desc: '' },
    'Pelagem densa de neve e gelo: +{mods.defAdd:%} de [K:defesa:Defesa], +{mods.edefAdd:%} de [K:defesa:Defesa Elemental] e as [K:marca:marcas] elementais duram metade nele.'],
  ['tigerGlacialRoar', 'roar', { name: 'Rugido Glacial', bossVer: { radius: 110, knock: 70, apply: { status: 'slowed', dur: 3 } } }],
  ['tigerBlizzardPounce', 'precisePounce', { name: 'Bote da Nevasca', bossVer: { range: 230 } }],
  // Quimera Ômega: experimento de laboratório (leão, bode e serpente) remendado com tubos, tanques e uma coleira
  ['chimeraAcid', 'acidSpit', { name: 'Cuspe Corrosivo', names: null, bossVer: { range: 160 } }],
  ['chimeraMutagen', 'toxicBody', { name: 'Sangue Mutagênico', mods: { toxic: 1, moveMult: 1.1, defAdd: 0.04 }, desc: '' },
    'Sangue de laboratório: quem a golpeia corpo a corpo leva uma dose de [S:poisoned], ela anda {mods.moveMult:+%} mais rápido e tem +{mods.defAdd:%} de [K:defesa:Defesa].'],
  ['chimeraToxicCloud', 'venomCloud', { name: 'Nuvem Tóxica', bossVer: { radius: 70, range: 200 } }],
  ['chimeraEscape', 'agileRetreat', { name: 'Salto de Fuga', bossVer: { dashDist: 120 } }],
  // Tartaruga-Mundo: tartaruga colossal com uma montanha em brasa no casco, cristais e rios de lava
  ['turtleJaw', 'claw', { name: 'Mordida Tectônica', power: 11, atkSpdMult: 0.8, knock: 40, hit: undefined, bossVer: { range: 24, knock: 60 } },
    'Mordida lenta e pesadíssima, causando [D] e empurrando o alvo.'],
  ['turtleMountainShell', 'shell', { name: 'Casco-Montanha', mods: { defAdd: 0.16, hpMult: 1.1, flatReduce: 1.5 }, desc: '' },
    'Um casco com uma montanha em cima: +{mods.defAdd:%} de [K:defesa:Defesa], +{mods.hpMult:+%} de vida máxima e tira um valor fixo de cada golpe recebido.'],
  ['turtleTremor', 'quake', { name: 'Tremor do Núcleo', bossVer: { radius: 95, knock: 50 } }],
  ['turtleEruption', 'meteor', { name: 'Erupção do Casco', names: null, bossVer: { radius: 56 } }],
  // Baleia Celeste: baleia do céu com constelações na pele, barbatanas douradas e um halo
  ['whaleNote', 'spectralOrb', { name: 'Nota Celeste', names: null, bossVer: { range: 180, speed: 170 } }],
  ['whaleStarSkin', 'divinePresence', { name: 'Pele Estrelada', mods: { auraEnergy: 2.5, auraHeal: 0.15, edefAdd: 0.08 }, desc: '' },
    'Pele coberta de constelações: aliados a até 95 px ganham +{mods.auraEnergy} de [K:energia:energia] por segundo e recebem {mods.auraHeal:%} mais [K:cura:cura]; ela tem +{mods.edefAdd:%} de [K:defesa:Defesa Elemental].'],
  ['whaleTide', 'wave', { name: 'Maré Celeste', names: null, bossVer: { width: 26, range: 260, knock: 110 } }],
  ['whaleBlessing', 'healingLight', { name: 'Bênção das Estrelas', cost: 28, bossVer: { range: 260 } }],   // (v0.42: o custo de antes da Luz Curativa)
  // A Verdade: um olho gigante cercado de anéis que giram em direções diferentes, longe dele
  ['truthGlimpse', 'elementalBolt', { name: 'Lampejo da Verdade', names: null, bossVer: { range: 170 } }],
  ['truthRings', 'elementalAura', { name: 'Anéis da Verdade', mods: { elemMult: 1.15, statusDurMult: 1.3, edefAdd: 0.06 }, desc: '' },
    'Anéis que giram em volta do olho: +{mods.elemMult:+%} de [K:elemento:Elemento], as [K:marca:marcas] que aplica duram {mods.statusDurMult:+%} a mais e +{mods.edefAdd:%} de [K:defesa:Defesa Elemental].'],
  ['truthRevelation', 'blindingFlash', { name: 'Revelação', bossVer: { radius: 130 } }],
  ['truthShards', 'chainBolt', { name: 'Fragmentos da Verdade', names: null, bossVer: { jumps: 5, jumpRange: 140 } }],
];

// modelo -> dados da criatura (nome, porte, nomes das partes e kit: arms = ataque básico, body = passiva,
// head = especial 1, legs = especial 2, como nas partes dos monstros comuns)
const BOSS_MODELS = {
  rei_do_bosque: { name: 'Rei do Bosque', porte: 'enorme', kit: ['kingMossClaw', 'kingMossHide', 'kingHowl', 'kingPounce'],
    parts: { head: 'Cabeça Coroada', arms: 'Garras Musgosas', legs: 'Patas do Bosque', body: 'Pelagem de Musgo', special: 'Coroa de Galhos' } },
  dama_das_aguas: { name: 'Dama das Águas', porte: 'enorme', kit: ['ladyTideLash', 'ladyPearlScales', 'ladyAbyssJet', 'ladyTidalWave'],
    parts: { head: 'Cabeça de Véus', arms: 'Barbatanas-Açoite', legs: 'Cauda Serpentina', body: 'Escamas Perolíferas', special: 'Pérola da Fronte' } },
  rainha_do_lodo: { name: 'Rainha do Lodo', porte: 'enorme', kit: ['queenSludge', 'queenToxicBody', 'queenSporeCloud', 'queenMireVortex'],
    parts: { head: 'Coroa de Ossos', arms: 'Tentáculos de Lama', legs: 'Base de Lodo', body: 'Corpo de Lodo', special: 'Olhos do Brejo' } },
  colosso_de_pedra: { name: 'Colosso de Pedra', porte: 'enorme', kit: ['colossusFist', 'colossusShell', 'colossusQuake', 'colossusLeap'],
    parts: { head: 'Cabeça de Rocha', arms: 'Punhos de Rocha', legs: 'Pernas de Pilar', body: 'Couraça Viva', special: 'Cristal do Peito' } },
  furia_dos_ceus: { name: 'Fúria dos Céus', porte: 'enorme', kit: ['furyPeck', 'furyStaticPlumes', 'furyThunderChain', 'furyStormDive'],
    parts: { head: 'Crista de Trovão', arms: 'Bico de Raio', legs: 'Garras de Tempestade', body: 'Plumas Estáticas', special: 'Asas da Tormenta' } },
  senhor_das_brasas: { name: 'Senhor das Brasas', porte: 'enorme', kit: ['emberBite', 'emberMagmaBlood', 'emberLavaBreath', 'emberRain'],
    parts: { head: 'Cabeça de Magma', arms: 'Mandíbulas Incandescentes', legs: 'Cauda de Brasas', body: 'Couro Rachado', special: 'Espinhos de Chamas' } },
  rei_espectral: { name: 'Rei Espectral', porte: 'enorme', kit: ['wraithTouch', 'wraithEthereal', 'wraithLament', 'wraithStep'],
    parts: { head: 'Coroa Espectral', arms: 'Mãos Gélidas', legs: 'Manto em Farrapos', body: 'Forma Espectral', special: 'Lanterna das Almas' } },
  guardia_da_alvorada: { name: 'Guardiã da Alvorada', porte: 'enorme', kit: ['dawnSpear', 'dawnPresence', 'dawnJudgement', 'dawnAegis'],
    parts: { head: 'Elmo Solar', arms: 'Espada Solar', legs: 'Asas de Aurora', body: 'Armadura Dourada', special: 'Halo da Alvorada' } },
  hidra_do_brejo: { name: 'Hidra do Brejo', porte: 'enorme', kit: ['hydraBites', 'hydraRegrowth', 'hydraBogBreath', 'hydraLunge'],
    parts: { head: 'Cinco Cabeças', arms: 'Presas da Hidra', legs: 'Cauda do Brejo', body: 'Corpo de Lodo', special: 'Coração do Brejo' } },
  tita_de_basalto: { name: 'Titã de Basalto', porte: 'enorme', kit: ['titanFist', 'titanBasaltSkin', 'titanStomp', 'titanEruption'],
    parts: { head: 'Cabeça Vulcânica', arms: 'Punhos de Basalto', legs: 'Pernas de Obsidiana', body: 'Pele de Basalto', special: 'Veias de Lava' } },
  dragao_da_tormenta: { name: 'Dragão da Tormenta', porte: 'enorme', kit: ['stormClaw', 'stormScales', 'stormBreath', 'stormDive'],
    parts: { head: 'Cabeça de Dragão', arms: 'Garras da Tormenta', legs: 'Asas de Tempestade', body: 'Escamas de Tempestade', special: 'Chifres de Raio' } },
  arauto_do_eclipse: { name: 'Arauto do Eclipse', porte: 'enorme', kit: ['eclipseOrb', 'eclipseVeil', 'eclipseDarkness', 'eclipseDevour'],
    parts: { head: 'Máscara do Eclipse', arms: 'Mãos de Sombra', legs: 'Manto do Vazio', body: 'Véu do Eclipse', special: 'Anel do Eclipse' } },
  // (v0.32)
  tigre_da_nevasca: { name: 'Tigre da Nevasca', porte: 'enorme', kit: ['tigerFrostFangs', 'tigerArcticPelt', 'tigerGlacialRoar', 'tigerBlizzardPounce'],
    parts: { head: 'Cabeça de Sabre', arms: 'Presas de Gelo', legs: 'Patas da Nevasca', body: 'Pelagem Ártica', special: 'Cristais das Costas' } },
  quimera_omega: { name: 'Quimera Ômega', porte: 'enorme', kit: ['chimeraAcid', 'chimeraMutagen', 'chimeraToxicCloud', 'chimeraEscape'],
    parts: { head: 'Três Cabeças', arms: 'Garras Remendadas', legs: 'Cauda-Serpente', body: 'Sangue Mutagênico', special: 'Tanques e Tubos' } },
  tartaruga_mundo: { name: 'Tartaruga-Mundo', porte: 'enorme', kit: ['turtleJaw', 'turtleMountainShell', 'turtleTremor', 'turtleEruption'],
    parts: { head: 'Cabeça Ancestral', arms: 'Mandíbula Tectônica', legs: 'Patas-Pilar', body: 'Casco-Montanha', special: 'Vulcão do Casco' } },
  baleia_celeste: { name: 'Baleia Celeste', porte: 'enorme', kit: ['whaleNote', 'whaleStarSkin', 'whaleTide', 'whaleBlessing'],
    parts: { head: 'Cabeça Estrelada', arms: 'Barbatanas Douradas', legs: 'Cauda de Cometa', body: 'Pele Estrelada', special: 'Halo Celeste' } },
  a_verdade: { name: 'A Verdade', porte: 'enorme', kit: ['truthGlimpse', 'truthRings', 'truthRevelation', 'truthShards'],
    parts: { head: 'O Olho', arms: 'Lampejo', legs: 'Anéis de Fora', body: 'Anéis da Verdade', special: 'Íris do Vazio' } },
};
const BOSS_MODEL_IDS = Object.keys(BOSS_MODELS);

// Soberano (regional): a criatura é sempre a mesma, mas cada um nasce com as suas cores (mon.tint), iguais no mapa,
// no painel, na luta e depois de docilizado: v escolhe uma das variações de cores da criatura (a tela usa
// v % número de variações; a 0 é a original; 60 divide igual entre 2 a 6 variações) e h/s/l dão a cada um o seu
// toque (giro pequeno do matiz em graus, saturação e brilho) em todas as cores dela (js/models/bosses.js).
// Sorteado só no servidor (server/bosses.js). Boss Global: sem tom (fixo, igual para todos).
const BOSS_TINT = { looks: 60, hue: 14, sat: [0.88, 1.15], light: [0.92, 1.08] };
function rollBossTint(rng) {
  const T = BOSS_TINT, r2 = (v) => Math.round(v * 100) / 100;
  return {
    v: Math.floor(rng() * T.looks),
    h: Math.round((rng() * 2 - 1) * T.hue),
    s: r2(T.sat[0] + rng() * (T.sat[1] - T.sat[0])),
    l: r2(T.light[0] + rng() * (T.light[1] - T.light[0])),
  };
}
// tom guardado válido? (o servidor confere: faltando ou de outro formato, sorteia de novo a partir do id)
function bossTintOk(t) {
  const T = BOSS_TINT;
  return !!t && typeof t === 'object' && Number.isInteger(t.v) && t.v >= 0 && t.v < T.looks && Number.isInteger(t.h) && Math.abs(t.h) <= T.hue &&
    typeof t.s === 'number' && t.s >= T.sat[0] && t.s <= T.sat[1] && typeof t.l === 'number' && t.l >= T.light[0] && t.l <= T.light[1];
}

// cria as habilidades dos chefes a partir das bases (mesmo tipo, números e texto próprios) e as registra
// nas tabelas que toda habilidade precisa ter (função da build, texto da ficha, esquiva)
(function registerBossAbilities() {
  for (const [id, baseId, over, text] of BOSS_ABILITY_DEFS) {
    const base = ABILITIES[baseId];
    // (vfxBase: o visual na luta é o da habilidade de origem, js/skillfx.js)
    const ab = Object.assign({}, base, over, { id, boss: true, vfxBase: baseId });
    if (over.names === null || !over.names) delete ab.names;
    if (over.desc === '') delete ab.desc;
    delete ab.keys;
    ABILITIES[id] = ab;
    // funções-chave: as da base, a menos que a versão própria mude o que ela faz (over.keys)
    ABILITY_KEYS[id] = (over.keys || ABILITY_KEYS[baseId] || []).slice();
    BUILD_ROLE[id] = Object.assign({}, BUILD_ROLE[baseId]);
    AB_TEXT[id] = text || AB_TEXT[baseId];
    if (DODGE_ABILITIES.includes(baseId)) DODGE_ABILITIES.push(id);
  }
})();

// habilidade como o chefe a usa na luta de chefe (versão de chefe); fora dela, a própria habilidade
function bossVersion(ab) {
  if (!ab || !ab.bossVer) return ab;
  const out = Object.assign({}, ab, ab.bossVer);
  if (ab.bossVer.apply) out.apply = Object.assign({}, ab.apply || {}, ab.bossVer.apply);
  return out;
}
const bossModelOf = (mon) => (mon && mon.model && BOSS_MODELS[mon.model]) || null;
