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
};
const POTION_IDS = ['docile', 'serene', 'harmony'];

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
