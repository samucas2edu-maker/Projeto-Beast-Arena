'use strict';
// Nomes de personagem: chave de unicidade e de busca (sem acentos, sem maiúsculas,
// sem espaço/_/-): "João Silva", "joao_silva" e "JOAOSILVA" são o mesmo nome.
function nameKey(name) {
  return String(name).normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/[\s_-]+/g, '');
}
module.exports = { nameKey };
