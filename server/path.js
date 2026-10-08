'use strict';
// =============================================================
// Caminhos no mapa (A*, 8 direções, sem cortar quina de obstáculo).
// O código mora em js/path.js (compartilhado desde a v0.33): o servidor decide o caminho de jogadores e
// monstros e o aparelho roda o mesmo A* só para prever o próprio passo enquanto a resposta não chega.
// =============================================================

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const FILE = path.join(__dirname, '..', 'js', 'path.js');
const PathFind = vm.runInContext(fs.readFileSync(FILE, 'utf8') + '\n;PathFind', vm.createContext({}), { filename: 'js/path.js' });

module.exports = { findPath: PathFind.findPath, nearestWalkable: PathFind.nearestWalkable, octile: PathFind.octile };
