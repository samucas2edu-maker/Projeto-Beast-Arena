'use strict';
// =============================================================
// Itens, loja e economia.
// Docilização: chance = docilidade do monstro x eficácia da poção
// ("cada monstro e cada poção tem uma porcentagem de chance").
// =============================================================

const POTIONS = {
  docile:  { name: 'Poção Dócil',    efficacy: 0.65, price: 40,  color: '#7dd3fc', desc: 'Poção básica de docilização (eficácia 65%).' },
  serene:  { name: 'Poção Serena',   efficacy: 0.85, price: 100, color: '#a78bfa', desc: 'Poção refinada (eficácia 85%).' },
  harmony: { name: 'Poção Harmonia', efficacy: 1.00, price: 250, color: '#fcd34d', desc: 'A melhor poção (eficácia 100%).' },
  // especiais: as únicas que docilizam um chefe, logo depois de vencê-lo (uma tentativa por vitória)
  sovereign: { name: 'Poção Soberana', efficacy: 1.00, price: 600, color: '#ff9d5c', boss: 'regional', desc: 'Única poção capaz de docilizar um Soberano (Boss Regional) logo depois de vencê-lo. Uma tentativa por vitória.' },
  celestial: { name: 'Poção Celeste', efficacy: 1.00, price: 2500, color: '#9ff0ff', boss: 'global', desc: 'Única poção capaz de docilizar um Boss Global logo depois de vencê-lo. Uma tentativa por vitória.' },
};
const POTION_IDS = ['docile', 'serene', 'harmony', 'sovereign', 'celestial'];
const WILD_POTION_IDS = POTION_IDS.filter((id) => !POTIONS[id].boss);   // as que servem para monstros selvagens

const ECONOMY = {
  startGold: 150,
  startPotions: { docile: 5, serene: 1, harmony: 0 },
  goldWildBase: 15, goldWildPerLevel: 5,
  goldTrainerBase: 40, goldTrainerPerLevel: 12,
  rematchGoldMult: 0.5,
  xpBase: 12, xpPerLevel: 7,
  xpTrainerMult: 1.3,
  xpKoMult: 0.5,          // participantes nocauteados recebem metade
  refightHpFrac: 0.15,    // documento: volta ao combate com 15% da vida do monstro
  mutationBaseCost: 80,
  mutationPerLevel: 8,
  mutationSpecialMult: 2, // trocar a parte especial muda o elemento: custa o dobro
};

function mutationCost(mon, slot) {
  const c = ECONOMY.mutationBaseCost + ECONOMY.mutationPerLevel * mon.level;
  return Math.round(slot === 'special' ? c * ECONOMY.mutationSpecialMult : c);
}

// =============================================================
// Bolsa: itens além das poções de docilização
//  consumable: usado fora da luta num monstro (heal = fração da vida; revive = volta do nocaute)
//  material:   cai dos monstros; vende no Vendedor e pode ser pedido em missões
//  token:      insígnias (bosses, eventos); vendem caro
// Itens de história (chaves, cartas...) ficam em conteudo/itens.json.
// =============================================================
const ITEMS = {
  tonic:       { name: 'Tônico', kind: 'consumable', price: 30, sell: 10, use: { heal: 0.5 }, color: '#7ee07e', desc: 'Recupera metade da vida de um monstro (não revive).' },
  elixir:      { name: 'Elixir', kind: 'consumable', price: 90, sell: 30, use: { heal: 1 }, color: '#5fd4c4', desc: 'Recupera toda a vida de um monstro (não revive).' },
  revive:      { name: 'Semente da Vida', kind: 'consumable', price: 150, sell: 50, use: { revive: 0.5 }, color: '#ffcc4d', desc: 'Revive um monstro nocauteado com metade da vida.' },
  scale:       { name: 'Escama', kind: 'material', sell: 8, color: '#6fb8d8', desc: 'Cai de peixes e répteis.' },
  feather:     { name: 'Pena', kind: 'material', sell: 8, color: '#e8e0c8', desc: 'Cai de aves.' },
  fur:         { name: 'Tufo de Pelo', kind: 'material', sell: 8, color: '#b08850', desc: 'Cai de caninos.' },
  claw:        { name: 'Garra', kind: 'material', sell: 9, color: '#d8d0c0', desc: 'Cai de felinos.' },
  ectoplasm:   { name: 'Ectoplasma', kind: 'material', sell: 12, color: '#a0f0e0', desc: 'Cai de fantasmas.' },
  halo:        { name: 'Fragmento de Auréola', kind: 'material', sell: 30, color: '#fff0a0', desc: 'Cai de deuses. Raro.' },
  oddEye:      { name: 'Olho Esquisito', kind: 'material', sell: 12, color: '#c080e0', desc: 'Cai de aberrações.' },
  core:        { name: 'Núcleo Elemental', kind: 'material', sell: 12, color: '#ff9a5a', desc: 'Cai de elementais.' },
  cloth:       { name: 'Retalho de Tecido', kind: 'material', sell: 8, color: '#8090c0', desc: 'Cai de humanoides.' },
  horn:        { name: 'Chifre Mítico', kind: 'material', sell: 22, color: '#f0d8b0', desc: 'Cai de criaturas míticas.' },
  essWater:    { name: 'Essência de Água', kind: 'material', sell: 25, color: '#4aa8ff', desc: 'Rara. Cai de monstros de Água.' },
  essElectric: { name: 'Essência Elétrica', kind: 'material', sell: 25, color: '#ffd43b', desc: 'Rara. Cai de monstros de Eletricidade.' },
  essFire:     { name: 'Essência de Fogo', kind: 'material', sell: 25, color: '#ff6b35', desc: 'Rara. Cai de monstros de Fogo.' },
  essEarth:    { name: 'Essência de Terra', kind: 'material', sell: 25, color: '#b5835a', desc: 'Rara. Cai de monstros de Terra.' },
  bossToken:   { name: 'Insígnia de Chefe', kind: 'token', sell: 80, color: '#ff8a5a', desc: 'Prova de vitória contra um Boss Regional.' },
};
const ITEM_IDS = Object.keys(ITEMS);
// o que cada monstro selvagem vencido pode deixar cair
const FAMILY_DROP = { fish: 'scale', bird: 'feather', reptile: 'scale', canine: 'fur', feline: 'claw', ghost: 'ectoplasm', god: 'halo', aberration: 'oddEye', elemental: 'core', humanoid: 'cloth', mythic: 'horn' };
const ELEMENT_DROP = { water: 'essWater', electric: 'essElectric', fire: 'essFire', earth: 'essEarth' };
const DROP_RATES = { material: 0.75, essence: 0.12, consumable: 0.06, consumables: { tonic: 70, elixir: 25, revive: 5 } };
