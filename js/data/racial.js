'use strict';
// =============================================================
// Habilidades de cada raça (v0.17): nenhuma habilidade é igual entre
// raças. Toda habilidade que aparece nos leques de duas ou mais raças
// vira uma versão própria em cada uma (id "base_raça", ex.: charge_canine),
// com o nome da raça (Investida Lupina) e a biologia dela: muda números,
// o jeito de escalar ou um detalhe. As que ficam numa raça só continuam
// como estão. Os leques das partes (FAMILIES) passam a apontar para as
// versões; monstro salvo com a base é ajustado por fitPools (js/monster.js).
//
// A versão guarda base (id da base), race (raça) e raceNote (a diferença,
// em texto, montada a partir dos próprios números): a ficha usa o texto da
// base mais a nota (abTextOf em js/data/abtext.js). Função da build,
// funções-chave e esquiva são as da base.
// =============================================================

// adjetivo de cada raça: [masculino, feminino, masc. plural, fem. plural] e a frase da nota
const RACE_STYLE = {
  fish:       { adj: ['Abissal', 'Abissal', 'Abissais', 'Abissais'], of: 'dos Peixes' },
  bird:       { adj: ['Alado', 'Alada', 'Alados', 'Aladas'], of: 'das Aves' },
  reptile:    { adj: ['Ancestral', 'Ancestral', 'Ancestrais', 'Ancestrais'], of: 'dos Répteis' },
  canine:     { adj: ['Lupino', 'Lupina', 'Lupinos', 'Lupinas'], of: 'dos Caninos' },
  feline:     { adj: ['Felino', 'Felina', 'Felinos', 'Felinas'], of: 'dos Felinos' },
  ghost:      { adj: ['Espectral', 'Espectral', 'Espectrais', 'Espectrais'], of: 'dos Fantasmas' },
  aberration: { adj: ['Aberrante', 'Aberrante', 'Aberrantes', 'Aberrantes'], of: 'das Aberrações' },
  elemental:  { adj: ['Primordial', 'Primordial', 'Primordiais', 'Primordiais'], of: 'dos Elementais' },
  humanoid:   { adj: ['Tribal', 'Tribal', 'Tribais', 'Tribais'], of: 'dos Humanoides' },
  mythic:     { adj: ['Lendário', 'Lendária', 'Lendários', 'Lendárias'], of: 'das Criaturas Míticas' },
  god:        { adj: ['Divino', 'Divina', 'Divinos', 'Divinas'], of: 'dos Deuses' },
};

// nomes que são verbos viram substantivos antes de receber o adjetivo
const RACE_NOUN = {
  'Afinidade com o Terreno': 'Afinidade Terrena', 'Golpe de Misericórdia': 'Misericórdia',
  'Provocar': 'Provocação', 'Renovar': 'Renovação', 'Enraizar': 'Enraizamento', 'Ceifar': 'Ceifada', 'Detonar': 'Detonação',
  'Agarrar e Arremessar': 'Arremesso', 'Transferir Energia': 'Elo de Energia', 'Marcar Presa': 'Marca da Presa',
  'Confundir': 'Confusão', 'Proteger': 'Proteção',
};
// gênero e número do nome (o adjetivo concorda com o núcleo): f = feminino, mp/fp = plural; o resto é masculino
const RACE_GENDER = (() => {
  const g = {};
  const f = ['Agilidade', 'Afinidade com o Terreno', 'Regeneração', 'Aura Curativa', 'Mordida Feroz', 'Luz Curativa', 'Canção Serena', 'Tempestade',
    'Chuva Curativa', 'Lâmina', 'Investida', 'Onda', 'Rabada', 'Cortina de Fumaça', 'Presença Imponente', 'Estrutura Leve', 'Marca Explosiva', 'Pedrada',
    'Couraça', 'Pele Escorregadia', 'Mordida Vampírica', 'Barreira', 'Nuvem de Esporos', 'Redoma', 'Praga', 'Garra', 'Ferroada', 'Troca de Lugar',
    'Armadilha', 'Emboscada', 'Aura Elemental', 'Rajada de Golpes', 'Maldição', 'Chuva Elemental', 'Telecinese', 'Corrente Espectral', 'Rajada Dispersa',
    'Adaptação', 'Bênção', 'Queda Elemental', 'Doação de Vida', 'Descarga em Cadeia', 'Muralha', 'Mutação Instável', 'Chuva de Espinhos', 'Chicotada',
    'Cabeçada', 'Rajada de Asas', 'Vontade de Ferro', 'Sede de Sangue', 'Duplicata', 'Poça Torrencial', 'Tempestade de Areia', 'Onda de Choque',
    'Onda de Calor', 'Onda de Terra', 'Bolha Explosiva', 'Carga Estática', 'Brasa Explosiva', 'Semente Explosiva', 'Chuva Torrencial',
    'Tempestade de Raios', 'Chuva de Meteoros', 'Chuva de Pedras', "Tromba d'Água", 'Onda em Cadeia', 'Chama em Cadeia', 'Provocação', 'Renovação',
    'Ceifada', 'Detonação', 'Marca da Presa', 'Confusão', 'Proteção', 'Afinidade Terrena', 'Misericórdia'];
  for (const n of f) g[n] = 1;
  for (const n of ['Olhos Afiados', 'Estrepes', 'Reflexos', 'Estilhaços em Cadeia']) g[n] = 2;
  for (const n of ['Pegadas Elementais', 'Raízes', 'Bolhas Estouradas', 'Faíscas Dispersas', 'Brasas Dispersas']) g[n] = 3;
  return g;
})();
function raceName(name, fam) {
  const n = RACE_NOUN[name] || name;
  const adj = RACE_STYLE[fam].adj;
  // o nome já tem o jeito da raça (Corrente Espectral no Fantasma): fica como está
  if (adj.some((a) => n.includes(a))) return n;
  return n + ' ' + adj[RACE_GENDER[n] || 0];
}

// ---------- a biologia de cada raça ----------
// golpes que causam dano pelo acerto normal (os de zona, vórtice, rastro e totem ferem por pulsos: neles só os números mudam)
const RACE_PULSE_KINDS = ['zone', 'vortex', 'trail', 'totem'];
const raceDamage = (ab) => !!(ab.dmg && ab.power > 0);
const raceHits = (ab) => raceDamage(ab) && !RACE_PULSE_KINDS.includes(ab.kind);
const raceMagFields = (ab) => ['shield', 'tickHeal', 'amount'].filter((k) => typeof ab[k] === 'number' && ab[k] > 0)
  .concat(ab.power > 0 ? ['power'] : []);
// passivas: um bônus pequeno da raça, somado aos números da própria passiva
const RACE_PASSIVE = {
  fish:       { key: 'moveMult', v: 1.06, how: 'mult' },
  bird:       { key: 'rangeMult', v: 1.06, how: 'mult' },
  reptile:    { key: 'defAdd', v: 0.03, how: 'add' },
  canine:     { key: 'lifesteal', v: 0.03, how: 'add' },
  feline:     { key: 'critAdd', v: 0.03, how: 'add' },
  ghost:      { key: 'ignorePhys', v: 0.04, how: 'add' },
  aberration: { key: 'flatReduce', v: 0.5, how: 'add' },
  elemental:  { key: 'elemMult', v: 1.04, how: 'mult' },
  humanoid:   { key: 'regenMult', v: 1.05, how: 'mult' },
  mythic:     { key: 'hpMult', v: 1.04, how: 'mult' },
  god:        { key: 'healPower', v: 0.05, how: 'add' },
};

function raceVariant(base, fam) {
  const ab = JSON.parse(JSON.stringify(base));
  const r2 = (v) => Math.round(v * 1000) / 1000;
  const mul = (k, x) => { if (typeof ab[k] === 'number' && ab[k] > 0) ab[k] = r2(ab[k] * x); };
  const mulIn = (obj, keys, x) => { if (!ab[obj]) return; for (const k of keys) if (typeof ab[obj][k] === 'number' && ab[obj][k] > 0) ab[obj][k] = r2(ab[obj][k] * x); };
  const durs = (x) => {
    mul('duration', x); mul('wallStun', x);
    mulIn('apply', ['dur', 'dur2', 'stun'], x); mulIn('hit', ['dur', 'dur2', 'stun'], x);
    mulIn('plague', ['dur'], x); mulIn('ground', ['dur'], x); mulIn('webZone', ['dur'], x);
  };
  const mag = (x) => { for (const k of raceMagFields(ab)) mul(k, x); };
  const hasDur = () => !!(ab.duration || (ab.apply && (ab.apply.dur || ab.apply.stun)) || (ab.hit && (ab.hit.dur || ab.hit.stun)) || ab.plague || ab.ground);
  const hasMag = () => raceMagFields(ab).length > 0;
  const basic = ab.slot === 'basic';
  if (ab.slot === 'passive') {
    const P = RACE_PASSIVE[fam];
    ab.mods = Object.assign({}, ab.mods);
    const cur = ab.mods[P.key];
    ab.mods[P.key] = r2(P.how === 'mult' ? (typeof cur === 'number' ? cur : 1) * P.v : (typeof cur === 'number' ? cur : 0) + P.v);
    return ab;
  }
  switch (fam) {
    case 'fish':   // conjuração e movimento altos, pouca Força e pouco Elemento
      if (basic) { ab.atkSpdMult = r2((ab.atkSpdMult || 1) * 1.12); mag(0.9); break; }
      if (ab.cast > 0.05) mul('cast', 0.65);
      mul('cost', 0.9);
      if (hasMag()) mag(0.9); else durs(0.9);
      break;
    case 'bird':   // do alto: alcance, deslocamento e tiros críticos (atirador crítico); de perto, golpes mais rápidos
      if (ab.range >= 60) { mul('range', 1.2); mul('speed', 1.15); if (raceHits(ab)) ab.critAdd = r2((ab.critAdd || 0) + 0.08); if (hasMag()) mag(0.93); else mul('cost', 1.05); }
      else if (ab.radius) { mul('radius', 1.12); if (hasMag()) mag(0.95); else mul('cost', 1.05); }
      else if (ab.dashDist) mul('dashDist', 1.2);
      else if (basic) { ab.atkSpdMult = r2((ab.atkSpdMult || 1) * 1.08); mag(0.95); }
      else if (ab.cast > 0.05) { mul('cast', 0.8); mul('cost', 1.05); }
      else durs(1.1);
      break;
    case 'reptile': // força e efeitos longos, devagar
      if (hasMag()) mag(1.12);
      durs(1.15);
      mul('knock', 1.2);
      if (basic) ab.atkSpdMult = r2((ab.atkSpdMult || 1) * 0.9);
      else if (ab.cast > 0.05) mul('cast', 1.3); else mul('cost', 1.1);
      break;
    case 'canine': // lutador que rouba vida; controles (atordoar, silenciar) mais longos
      if (raceHits(ab)) { ab.lifesteal = r2((ab.lifesteal || 0) + 0.12); mag(0.95); }
      else { mul('cost', 0.9); durs(1.12); }
      break;
    case 'feline': // assassino: mais chance de crítico e críticos mais fortes
      if (raceHits(ab)) { ab.critAdd = r2((ab.critAdd || 0) + 0.08); ab.critDmg = r2((ab.critDmg || 0) + 0.25); mag(0.95); }
      else if (ab.cast > 0.05) { mul('cast', 0.75); mul('cost', 0.95); } else mul('cost', 0.88);
      break;
    case 'ghost':  // o físico escala com o Elemento; o elemental atravessa parte da Defesa Elemental
      if (raceHits(ab) && ab.dmg === 'physical' && ab.scale !== 'elem') { ab.scale = 'elem'; mag(0.7); }
      else if (raceHits(ab)) { ab.armorPen = r2(Math.min(0.75, (ab.armorPen || 0) + 0.15)); mag(0.97); }
      else { durs(1.15); mul('cost', 1.08); }
      break;
    case 'aberration': // assassino de tanques: fura a Defesa
      if (raceHits(ab)) { ab.armorPen = r2(Math.min(1, (ab.armorPen || 0) + 0.4)); mag(0.95); }
      else { if (hasDur()) durs(1.2); if (hasMag()) mag(0.93); else mul('cost', 1.08); }
      break;
    case 'elemental': // o físico vira elemental (marca e reage); o elemental fica mais forte e marca por mais tempo
      if (raceHits(ab) && ab.dmg === 'physical') { ab.dmg = 'elemental'; delete ab.scale; mag(0.72); }
      else if (raceDamage(ab)) { mag(1.08); mul('cost', 1.08); ab.markMult = r2((ab.markMult || 1) * 1.25); }
      else if (hasMag()) { mag(1.08); mul('cost', 1.08); } else if (ab.cast > 0.05) { mul('cast', 0.85); mul('cost', 1.05); } else { durs(1.12); mul('cost', 1.08); }
      break;
    case 'humanoid': // técnica: gasta e demora menos, alcança uma área maior
      mul('cost', 0.92);
      if (ab.cast > 0.05) mul('cast', 0.9);
      mul('radius', 1.12);
      if (hasMag()) mag(0.97);
      break;
    case 'mythic': // porte lendário: mais forte e mais caro
      if (hasMag()) mag(1.15); else durs(1.15);
      mul('cost', 1.15);
      mul('radius', 1.08);
      break;
    case 'god':    // o golpe cura quem precisa; curas e escudos mais fortes
      if (raceHits(ab)) {
        if (!ab.hit) { ab.hit = { healAlly: 0.15 }; mag(0.95); } else { ab.lifesteal = r2((ab.lifesteal || 0) + 0.1); mag(0.95); }
      } else if (hasMag()) { mag(1.1); mul('cost', 1.1); } else { if (ab.range) mul('range', 1.1); durs(1.1); mul('cost', 1.05); }
      break;
  }
  return ab;
}

// a diferença para a base, em texto (a partir dos números)
function raceNoteOf(ab, base, fam) {
  const out = [];
  const pct = (a, b) => Math.round(Math.abs(a / b - 1) * 100);
  const cmp = (k, more, less) => {
    const a = ab[k], b = base[k];
    if (typeof a === 'number' && typeof b === 'number' && b > 0 && Math.abs(a / b - 1) > 0.004) out.push((a > b ? more : less).replace('#', pct(a, b)));
  };
  if (ab.slot === 'passive') {
    const P = RACE_PASSIVE[fam];
    const txt = {
      moveMult: '+#% de velocidade de movimento', rangeMult: '+#% de alcance à distância', defAdd: '+# de Defesa',
      chaseMove: '+#% de velocidade para perseguir alvos com menos de 50% da vida', critAdd: '+# de chance de crítico',
      ignorePhys: '+#% de chance de golpes físicos o atravessarem', lifesteal: 'recupera #% do dano que causa', elemMult: '+#% de Elemento',
      flatReduce: 'tira mais # de cada golpe recebido (no nível 1)',
      regenMult: '+#% de energia por segundo', hpMult: '+#% de vida', healPower: '+#% de força nas curas e escudos',
    }[P.key];
    const n = P.how === 'mult' ? Math.round((P.v - 1) * 100) : P.key === 'defAdd' || P.key === 'critAdd' ? Math.round(P.v * 100) + '%' : P.key === 'flatReduce' ? String(P.v).replace('.', ',') : Math.round(P.v * 100);
    out.push(txt.replace('#', n));
  } else {
    if (ab.dmg === 'elemental' && base.dmg === 'physical') out.push('vira dano elemental (marca o alvo, causa reações, escala com o Elemento)');
    if (ab.scale === 'elem' && base.scale !== 'elem' && ab.dmg === 'physical') out.push('o dano escala com o Elemento em vez da Força');
    if (ab.execute && !base.execute) out.push('+' + Math.round(ab.execute.bonus * 100) + '% de dano em alvos abaixo de ' + Math.round(ab.execute.below * 100) + '% da vida');
    if ((ab.armorPen || 0) > (base.armorPen || 0) + 1e-9) out.push('ignora mais ' + Math.round(((ab.armorPen || 0) - (base.armorPen || 0)) * 100) + '% da ' + (ab.dmg === 'elemental' ? 'Defesa Elemental' : 'Defesa'));
    if ((ab.lifesteal || 0) > (base.lifesteal || 0) + 1e-9) out.push('recupera ' + Math.round(((ab.lifesteal || 0) - (base.lifesteal || 0)) * 100) + '% do dano causado como vida');
    if ((ab.critAdd || 0) > (base.critAdd || 0) + 1e-9) out.push('+' + Math.round(((ab.critAdd || 0) - (base.critAdd || 0)) * 100) + '% de chance de crítico');
    if ((ab.critDmg || 0) > (base.critDmg || 0) + 1e-9) out.push('críticos ' + Math.round(((ab.critDmg || 0) - (base.critDmg || 0)) * 100) + '% mais fortes');
    if (ab.hit && ab.hit.healAlly && !(base.hit && base.hit.healAlly)) out.push('cada acerto cura o aliado mais ferido em ' + Math.round(ab.hit.healAlly * 100) + '% do dano');
    if ((ab.markMult || 1) > (base.markMult || 1) + 1e-9) out.push('marcas ' + pct(ab.markMult, base.markMult || 1) + '% mais longas');
    cmp('cast', 'conjuração #% mais lenta', 'conjuração #% mais rápida');
    cmp('atkSpdMult', 'ataque #% mais rápido', 'ataque #% mais lento');
    cmp('cost', 'energia #% maior', 'energia #% menor');
    const heal = !ab.dmg && ab.power > 0;
    cmp('power', heal ? 'cura #% mais forte' : 'poder #% maior', heal ? 'cura #% mais fraca' : 'poder #% menor');
    cmp('shield', 'escudo #% maior', 'escudo #% menor');
    cmp('tickHeal', 'cura #% mais forte', 'cura #% mais fraca');
    cmp('amount', 'energia dada #% maior', 'energia dada #% menor');
    cmp('range', 'alcance #% maior', 'alcance #% menor');
    cmp('radius', 'área #% maior', 'área #% menor');
    cmp('dashDist', 'distância #% maior', 'distância #% menor');
    cmp('speed', 'tiro #% mais rápido', 'tiro #% mais lento');
    cmp('knock', 'empurrão #% mais forte', 'empurrão #% mais fraco');
    const d = (o) => (o.duration || 0) + ((o.apply && (o.apply.dur || o.apply.stun)) || 0) + ((o.hit && (o.hit.dur || o.hit.stun)) || 0) + ((o.plague && o.plague.dur) || 0);
    if (d(base) > 0 && Math.abs(d(ab) / d(base) - 1) > 0.004) out.push('efeitos ' + pct(d(ab), d(base)) + '% mais ' + (d(ab) > d(base) ? 'longos' : 'curtos'));
  }
  if (!out.length) return '';
  const list = out.length > 1 ? out.slice(0, -1).join(', ') + ' e ' + out[out.length - 1] : out[0];
  return 'Biologia ' + RACE_STYLE[fam].of + ': ' + list + '.';
}

// cria as versões e troca os leques das partes
const RACE_VARIANTS = {};   // id da base -> { raça: id da versão }
(function registerRaceVariants() {
  const fams = {};
  for (const [fam, F] of Object.entries(FAMILIES)) {
    for (const slot of ['body', 'head', 'arms', 'legs']) for (const p of F.parts[slot] || []) for (const id of p.pool || []) (fams[id] = fams[id] || new Set()).add(fam);
  }
  for (const [id, set] of Object.entries(fams)) {
    if (set.size < 2 || !ABILITIES[id]) continue;
    const base = ABILITIES[id];
    RACE_VARIANTS[id] = {};
    for (const fam of set) {
      const vid = id + '_' + fam;
      const ab = raceVariant(base, fam);
      ab.id = vid; ab.base = id; ab.race = fam;
      ab.name = raceName(base.name, fam);
      if (base.names) { ab.names = {}; for (const el in base.names) ab.names[el] = raceName(base.names[el], fam); }
      ab.raceNote = raceNoteOf(ab, base, fam);
      if (ab.raceNote) ab.desc = (base.desc || '') + ' ' + ab.raceNote;
      ABILITIES[vid] = ab;
      if (ABILITY_KEYS[id]) ABILITY_KEYS[vid] = ABILITY_KEYS[id].slice();
      if (BUILD_ROLE[id]) BUILD_ROLE[vid] = Object.assign({}, BUILD_ROLE[id]);
      if (DODGE_ABILITIES.includes(id)) DODGE_ABILITIES.push(vid);
      RACE_VARIANTS[id][fam] = vid;
    }
  }
  for (const [fam, F] of Object.entries(FAMILIES)) {
    for (const slot of ['body', 'head', 'arms', 'legs']) for (const p of F.parts[slot] || []) {
      if (p.pool) p.pool = p.pool.map((id) => (RACE_VARIANTS[id] && RACE_VARIANTS[id][fam]) || id);
    }
  }
})();
// versão da raça de uma habilidade (a própria, se não tiver versão)
const raceAbility = (id, fam) => (RACE_VARIANTS[id] && RACE_VARIANTS[id][fam]) || id;
// id da habilidade base (a própria, se não for versão de raça)
// (versão que deixou de existir, ex.: a raça não tem mais a habilidade no leque: tira o sufixo da raça)
const abilityBaseId = (id) => {
  if (ABILITIES[id]) return ABILITIES[id].base || id;
  const i = typeof id === 'string' ? id.lastIndexOf('_') : -1;
  return i > 0 && FAMILIES[id.slice(i + 1)] && ABILITIES[id.slice(0, i)] ? id.slice(0, i) : id;
};
