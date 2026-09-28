// =============================================================
// Gera fonts/fonts.css com as fontes embutidas (base64).
// Motivo: aberto com duplo clique (file://), o Chrome bloqueia
// fontes em arquivos separados; embutidas no CSS elas funcionam em
// file://, em site e sem internet (app instalado).
// Uso:  node tools/fontes.js
// =============================================================
'use strict';
const fs = require('fs');
const path = require('path');

const DIR = path.join(__dirname, '..', 'fonts');
const FONTS = [
  // [família CSS, arquivo woff2, licença]
  ['Press Start 2P', 'press-start-2p-latin.woff2', 'OFL-PressStart2P.txt'],
  ['VT323', 'vt323-latin.woff2', 'OFL-VT323.txt'],
];

let css = '/* Arquivo gerado por tools/fontes.js — não edite à mão.\n'
  + '   Fontes sob a SIL Open Font License 1.1 (ver fonts/OFL-*.txt).\n'
  + '   Subconjunto "latin" (inclui todos os acentos do português). */\n';
for (const [family, file, license] of FONTS) {
  const data = fs.readFileSync(path.join(DIR, file)).toString('base64');
  if (!fs.existsSync(path.join(DIR, license))) throw new Error('licença ausente: ' + license);
  css += `@font-face {\n  font-family: '${family}';\n  font-style: normal;\n  font-weight: 400;\n  font-display: swap;\n`
    + `  src: url(data:font/woff2;base64,${data}) format('woff2');\n}\n`;
}
fs.writeFileSync(path.join(DIR, 'fonts.css'), css);
console.log('fonts/fonts.css gerado (' + Math.round(css.length / 1024) + ' KB)');
