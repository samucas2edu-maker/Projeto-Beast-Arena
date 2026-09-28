# Beast Arena — regras do projeto

MMO de monstros para celular (web/PWA) com batalhas automáticas. Tudo em **português** (interface, comentários, documentação, mensagens de commit).

## Como rodar
- `npm install` (uma vez; única dependência: `ws`) · `npm run dev` (http://localhost:8080, com Arena de Testes e ferramentas) · `npm start` (produção) · `npm test` (tem que passar antes de todo commit).
- Node 22.5+ (usa `node:sqlite`). Banco em `data/` (não vai para o git).

## Regra de ouro: o servidor decide tudo
- O aparelho **só pede e mostra**. Monstros, lutas, docilização, recompensas, posição no mundo, caminhos, encontros, diálogos e missões são decididos em `server/`. Nunca aceite resultado vindo do aparelho.
- Todo argumento de comando é validado (`server/game.js`); use `has()` para chaves (nada de `obj[idVindoDoAparelho]` sem conferir). Comandos rodam em transação.
- Interação com o mundo exige proximidade conferida no servidor (`world.nearNpc`, `world.nearRole`).
- Texto vindo de jogadores (nomes, chat) vai para a tela só como texto (`el()` cria nós de texto; nunca `innerHTML` com dado de jogador).

## Código compartilhado e determinismo
- `js/util.js`, `js/data/*.js`, `js/monster.js` e `js/battle.js` rodam nos dois lados: o servidor carrega os mesmos arquivos em `server/shared.js` (lista `FILES`/`EXPORTS`: arquivo compartilhado novo entra lá **e** no `index.html`).
- O motor de batalha precisa dar o mesmo resultado bit a bit no servidor e em qualquer navegador: nada de `Math.sin/cos/atan2/exp/hypot/random` em `js/battle.js` (use `dsin/dcos/datan2/dexp/dhypot`; aleatoriedade só visual: `vrand()`). Há teste que proíbe.
- Mudou regra de batalha? Rode `npm test` (compara servidor x aparelho em dezenas de lutas).

## Mundo e conteúdo
- Mapas exploráveis, arenas de batalha, NPCs, diálogos e missões ficam em `conteudo/` (JSON), conferidos por `server/content.js` ao ligar o servidor e pelos testes. **Formato e passo a passo: `CONTEUDO.md`.**
- Mapas (exploração) e arenas (palco da luta) são coisas diferentes; mapas só apontam qual arena usar.
- Editores (modo dev): `tools/editor-mapas.html`, `tools/editor-arenas.html`, prévias em `tools/mapas.html` e `tools/personagens.html`. Gravam direto em `conteudo/` e o mundo recarrega na hora.
- Conteúdo provisório tem `"placeholder": true` (aparece como PROVISÓRIO). `tools/gerar-mundo.js` só cria arquivos que faltam (não sobrescreve sem `--forcar`).

## Interface
- Celular primeiro (em pé e deitado); alvos de toque de ~44 px; sem rolagem horizontal. Conferir em Chromium com emulação de celular (Playwright em `/opt/node22/lib/node_modules/playwright`; não rode `playwright install`).
- Pixel art ampliada por número inteiro; fontes embutidas (`fonts/`). A fonte de pixel do canvas (`js/font.js`) só tem maiúsculas e poucos símbolos (sem "»", "✓", "$").
- CSP `script-src 'self'`: nada de script embutido no `index.html` (as páginas de `tools/` podem, só no modo dev).

## Documentos
- `README.md` (visão geral e como jogar), `ARQUITETURA.md` (servidor, protocolo, segurança, roteiro MMO), `CONTEUDO.md` (como criar o mundo), `Beast Arena.txt` (documento de design original).
