'use strict';
// =============================================================
// Personagem do jogador: opções de aparência (servidor e aparelho).
// O servidor só aceita valores destas listas; o aparelho monta o
// modelo 3D a partir delas (js/avatar.js). Para criar opções novas,
// acrescente aqui e ensine o js/avatar.js a desenhá-las.
// =============================================================

const AVATAR_OPTIONS = {
  // tom de pele [matiz, saturação, luz]
  skin: [[28, 0.55, 0.78], [26, 0.5, 0.68], [24, 0.45, 0.58], [22, 0.42, 0.48], [20, 0.45, 0.38], [18, 0.4, 0.3]],
  // estilos de cabelo (opções novas entram sempre no FIM das listas: os índices salvos não podem mudar)
  hair: ['curto', 'espetado', 'longo', 'rabo', 'coque', 'careca', 'franja', 'cacheado', 'chiquinhas'],
  hairColor: [[220, 0.25, 0.14], [25, 0.45, 0.22], [30, 0.5, 0.36], [40, 0.25, 0.72], [12, 0.62, 0.38], [0, 0, 0.82], [200, 0.55, 0.5], [320, 0.45, 0.55]],
  // acessório de cabeça (chapéus, óculos...) e a cor dele
  // (as 5 últimas só vêm de skins: AVATAR_SKIN_OPTS; 'pescador' é do Festival da Pesca, v0.31)
  hat: ['nenhum', 'bone', 'gorro', 'faixa', 'chapeu', 'touca', 'oculos', 'elmo', 'laco', 'capacete', 'palha', 'capuz', 'coroa', 'pescador'],
  hatColor: [[0, 0, 0.93], [4, 0.62, 0.45], [210, 0.6, 0.45], [140, 0.45, 0.4], [45, 0.7, 0.5], [0, 0, 0.18], [280, 0.4, 0.45], [25, 0.45, 0.35]],
  // roupa: estilo e cores
  // (as 5 últimas só vêm de skins: do Alfaiate, 'colete' do Festival da Pesca e 'apoiador' do Pacote do Apoiador, v0.46)
  outfit: ['camiseta', 'jaqueta', 'vestido', 'tunica', 'jaleco', 'avental', 'armadura', 'manto', 'macacao', 'gibao', 'nobre', 'colete', 'apoiador'],
  color: [[4, 0.62, 0.45], [210, 0.6, 0.45], [140, 0.45, 0.4], [45, 0.7, 0.5], [280, 0.4, 0.45], [180, 0.5, 0.4], [20, 0.55, 0.35], [0, 0, 0.9], [0, 0, 0.2], [330, 0.55, 0.55]],
  color2: [[220, 0.25, 0.22], [30, 0.35, 0.3], [0, 0, 0.85], [210, 0.4, 0.35], [120, 0.25, 0.25], [0, 0, 0.12]],
  eyes: [[230, 0.2, 0.1], [200, 0.6, 0.35], [120, 0.45, 0.3], [30, 0.6, 0.25]],
};
const AVATAR_LABELS = {
  skin: 'Pele', hair: 'Cabelo', hairColor: 'Cor do cabelo', hat: 'Acessório', hatColor: 'Cor do acessório', outfit: 'Roupa', color: 'Cor da roupa', color2: 'Cor da calça', eyes: 'Olhos',
};
const AVATAR_KEYS = Object.keys(AVATAR_OPTIONS);
const AVATAR_NAMES = {
  hair: ['Curto', 'Espetado', 'Longo', 'Rabo de cavalo', 'Coque', 'Careca', 'Franja', 'Cacheado', 'Maria-chiquinha'],
  hat: ['Nenhum', 'Boné', 'Gorro', 'Faixa', 'Chapéu de aba', 'Touca', 'Óculos', 'Elmo', 'Laço', 'Capacete com lanterna', 'Chapéu de palha', 'Capuz', 'Coroa', 'Chapéu de pescador'],
  outfit: ['Camiseta', 'Jaqueta com mochila', 'Vestido', 'Túnica', 'Jaleco', 'Avental', 'Armadura', 'Manto', 'Macacão', 'Gibão de couro', 'Traje nobre', 'Colete de pescador', 'Traje de Apoiador'],
};

// opções que só vêm de skins (Alfaiate e eventos): não aparecem na criação do personagem
const AVATAR_SKIN_OPTS = { outfit: ['macacao', 'gibao', 'nobre', 'colete', 'apoiador'], hat: ['capacete', 'palha', 'capuz', 'coroa', 'pescador'] };
const skinOnly = (k, v) => !!AVATAR_SKIN_OPTS[k] && AVATAR_SKIN_OPTS[k].includes(AVATAR_OPTIONS[k][v]);
// quantas opções de cada campo o jogador escolhe (as de skin ficam no fim das listas)
const avatarChoices = (k) => AVATAR_OPTIONS[k].length - (AVATAR_SKIN_OPTS[k] ? AVATAR_SKIN_OPTS[k].length : 0);
// aparência válida? (todos os campos, índices inteiros dentro das listas; skin: aceita as opções de skin)
function validLook(look, skin) {
  if (!look || typeof look !== 'object' || Array.isArray(look)) return false;
  for (const k of AVATAR_KEYS) {
    const v = look[k];
    if (!Number.isInteger(v) || v < 0 || v >= AVATAR_OPTIONS[k].length) return false;
    if (!skin && skinOnly(k, v)) return false;
  }
  return Object.keys(look).length === AVATAR_KEYS.length;
}
// aparência sorteada a partir de uma semente (NPCs sem aparência definida)
function lookFromSeed(seed) {
  const rng = makeRng(seed >>> 0);
  const out = {};
  for (const k of AVATAR_KEYS) out[k] = rng.int(0, avatarChoices(k) - 1);
  return out;
}
const DEFAULT_LOOK = { skin: 1, hair: 0, hairColor: 0, hat: 1, hatColor: 0, outfit: 0, color: 0, color2: 0, eyes: 0 };
