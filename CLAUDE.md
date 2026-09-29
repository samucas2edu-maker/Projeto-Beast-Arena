# Beast Arena — regras do projeto

MMO de monstros para celular (web/PWA) com batalhas automáticas. Tudo em **português** (interface, comentários, documentação, mensagens de commit).

## Como rodar
- `npm install` (uma vez; única dependência: `ws`) · `npm run dev` (http://localhost:8080, com Arena de Testes e ferramentas) · `npm start` (produção) · `npm test` (6 baterias: `tools/test.js`, `test-server.js`, `test-sistemas.js`, `test-mmo.js`, `test-historia.js`, `test-economia.js`; tem que passar antes de todo commit).
- Node 22.5+ (usa `node:sqlite`). Banco em `data/` (não vai para o git), cópias diárias em `data/backups/`. Administração: `tools/admin.js`; primeiro admin com `ADMIN_USERS=usuario`.
- Testes não podem depender de sorte: sorteios do servidor (drops, monstros) mudam a cada rodada, então repita até acontecer ou confira o que de fato aconteceu. O mundo ignora, sem responder, pedidos de caminho (`go`, `engage`, `boss.join`) a menos de 80 ms um do outro: espere ~100 ms entre eles.

## Regra de ouro: o servidor decide tudo
- O aparelho **só pede e mostra**. Monstros, lutas, docilização, recompensas, posição no mundo, caminhos, encontros, diálogos e missões são decididos em `server/`. Nunca aceite resultado vindo do aparelho.
- Todo argumento de comando é validado (`server/game.js`); use `has()` para chaves (nada de `obj[idVindoDoAparelho]` sem conferir). Comandos rodam em transação.
- Interação com o mundo exige proximidade conferida no servidor (`world.nearNpc`, `world.nearRole`, `world.distance` para troca/duelo).
- Texto vindo de jogadores (nomes, chat) vai para a tela só como texto (`el()` cria nós de texto; nunca `innerHTML` com dado de jogador). Toda fala nova (chat, sussurro, grupo) passa por `world.chatBudget` e `world.passSay` (silêncio e filtro de palavras); nomes novos passam por `moderation.nameOk`.
- Sistemas ficam em módulos (`server/progress.js`, `social.js`, `pvp.js`, `bosses.js`, `moderation.js`, `store.js`, `market.js`, `payments.js`) criados em `server/game.js` com o objeto `H` (ferramentas comuns; as de validação são lidas na hora do uso). Cada módulo tem `register(Cmd)` (comandos HTTP), `READ_ONLY` (comandos que só leem) e, se precisar do tempo real, `attach()` com `world.handle/onSay/onCommand/onEnter/onEnd`. Comando de moderação confere o cargo no banco e responde "Comando desconhecido" para quem não é da equipe.
- Operações entre dois jogadores (troca) carregam e gravam os dois progressos na **mesma** transação e conferem tudo de novo na hora. `db.tx` dentro de outra transação vira savepoint.
- Recompensas usam sempre o mesmo formato (`{ gold, crystals, dna, potions, items, titles }`) e passam por `progress.applyRewards`; ouro ganho por `progress.gainGold` (conta nas conquistas); cristais só por `progress.gainCrystals/spendCrystals` (vão para o extrato, tabela `ledger`, com o motivo) e DNA por `gainDna/spendDna`.
- Compras com dinheiro (`server/payments.js`): nunca entregar pelo que o aparelho diz; o servidor confere cada token na Google Play e entrega uma vez por token (tabela `purchases`). A chave da conta de serviço nunca entra no repositório. Passo a passo em `PLAY_STORE.md`.
- Mexeu em recompensas, custos do Laboratório ou curva de XP (`ECONOMY` em `js/data/items.js`)? Rode `npm run sim-economia` e confira os alvos do começo de `tools/sim-economia.js`.

## Código compartilhado e determinismo
- `js/util.js`, `js/data/*.js`, `js/monster.js` e `js/battle.js` rodam nos dois lados: o servidor carrega os mesmos arquivos em `server/shared.js` (lista `FILES`/`EXPORTS`: arquivo compartilhado novo entra lá **e** no `index.html`).
- O motor de batalha precisa dar o mesmo resultado bit a bit no servidor e em qualquer navegador: nada de `Math.sin/cos/atan2/exp/hypot/random` em `js/battle.js` (use `dsin/dcos/datan2/dexp/dhypot`; aleatoriedade só visual: `vrand()`). Há teste que proíbe.
- Mudou regra de batalha? Rode `npm test` (compara servidor x aparelho em dezenas de lutas). Lutas normais (1 a 3 por lado) não podem mudar por causa de chefes/6 por lado: compare checksums de lutas com semente fixa antes e depois. Regra só de chefe fica atrás de `f.boss`/`mode === 'boss'`.
- Chefes (`server/bosses.js`, `conteudo/bosses.json`): Soberano (regional) é solo e sorteado por jogador; Boss Global é fixo, só em grupo. Os comportamentos (`bossMech` em `js/battle.js`) pedem estratégia; nada de fraqueza de elemento. Mexeu em chefe ou no motor? Rode `npm run sim-chefes` e confira os alvos do começo de `tools/sim-chefes.js`. Docilizar chefe só com a poção especial (`POTIONS[id].boss`).
- Estratégia vale mais que nível: função (o corpo define: `ROLES`/`ROLE_TUNING`/`FORMATION` em `js/data/families.js`), traços com efeito real e afinidade (`fx`/`roles` em `js/data/traits.js`), reações, Ressonância e Ataques Combinados (`js/data/elements.js`), controle com retornos decrescentes (`DR_TUNING`). O crescimento por nível é pequeno de propósito. Mexeu nisso, nas habilidades ou no motor? Rode `npm run sim-estrategia` e confira os alvos do começo de `tools/sim-estrategia.js`.
- Todo selvagem é um Alfa (vale por 3; `ALPHA` em `js/battle.js`); a dificuldade cresce por região com tática da IA (`setup.tactics`, 0 a 3) e comportamentos do Alfa (`setup.alpha`), de `regionTier` (`js/data/biomes.js`) — inimigos mais espertos, não só números. Os jogadores lutam com tática 3.
- Monstros iniciais: os mesmos para todos (`conteudo/mundo.json › starters`, tanque/dano/suporte); o primeiro vem ao começar, os outros pelo efeito de diálogo `monster` (Guia e Curandeira). Nos testes, `T.newPlayer` já dá a equipe inicial completa (`{ solo: true }`: só o primeiro).
- Som só na tela (`js/audio.js`, chamado por `battleview.js`), nunca dentro do motor.

## Mundo e conteúdo
- Mapas exploráveis, arenas de batalha, NPCs, diálogos, missões, chefes (`bosses.json`), itens de história (`itens.json`), conquistas (`conquistas.json`) e o filtro (`filtro.json`) ficam em `conteudo/` (JSON), conferidos por `server/content.js` ao ligar o servidor e pelos testes. **Formato e passo a passo: `CONTEUDO.md`.**
- Portais com `requires` e NPCs com `if` dependem da história de cada jogador: o mapa que vai para o aparelho é montado por jogador (`world.refreshVisibility` depois de comandos que mudam o progresso).
- Mapas (exploração) e arenas (palco da luta) são coisas diferentes; mapas só apontam qual arena usar.
- Estabelecimentos (Casa de Cura, Laboratório, Empório, Saguão do Coliseu) são mapas `"private": true`: uma cópia por grupo (ou por jogador sem grupo) em `pickInstance` (`server/world.js`); quem entra ou sai de um grupo muda de cópia por `world.rehome` (chamado em `server/social.js`). Os NPCs principais ficam lá dentro (alcance de conversa: 1 célula; nada de balcão entre o jogador e o NPC).
- Chefes passeiam perto de casa (`bossWander`, `BOSS_SPEED`); distâncias usam a posição atual (`bs.ent`), nunca `def.x/def.y`. A tela treme com as passadas (`WorldView.bossQuake`), só no aparelho.
- Aparecimento de monstros passa sempre por `spawnWeights` (raridade da família: Míticos e Deuses bem mais raros). Treinadores das regiões avançadas (e líderes, `"leader": true`) montam a equipe com `planTeam`.
- Mapas definitivos nascem de plantas em texto (`tools/plantas/*.txt`) montadas por `node tools/construir-mapas.js` (não sobrescreve mapa mudado no editor sem `--forcar`). Um chefe por mapa.
- Editores (modo dev): `tools/editor-mapas.html`, `tools/editor-arenas.html`, prévias em `tools/mapas.html` e `tools/personagens.html`. Gravam direto em `conteudo/` e o mundo recarrega na hora.
- Conteúdo provisório tem `"placeholder": true` (aparece como PROVISÓRIO). `tools/gerar-mundo.js` só cria arquivos que faltam (não sobrescreve sem `--forcar`).

## Interface
- Celular primeiro (em pé e deitado); alvos de toque de ~44 px; sem rolagem horizontal. Na luta em pé, a arena ocupa pelo menos 40% da altura (`PORTRAIT_ARENA` em `js/battleview.js`): é recortada dos lados com uma câmera que segue os lutadores e o HUD vai para faixas fora dela (`setView`/`updateCamera` em `js/render.js`); quem desenha por cima da arena usa `renderer.worldTransform`. Conferir em Chromium com emulação de celular (Playwright em `/opt/node22/lib/node_modules/playwright`; não rode `playwright install`).
- Pixel art ampliada por número inteiro; fontes embutidas (`fonts/`). A fonte de pixel do canvas (`js/font.js`) só tem maiúsculas e poucos símbolos (sem "»", "✓", "$").
- CSP `script-src 'self'`: nada de script embutido no `index.html` (as páginas de `tools/` podem, só no modo dev).
- Telas: `js/game.js` (núcleo e fluxo), `js/social.js` (social, troca, duelo), `js/systems.js` (bolsa, loja, diário, diária, Loja de Cristais, Mercado, Coliseu, chefes, configurações, conta, moderação), `js/store.js` (compras pela Google Play), `js/tips.js` (tutorial). Dica nova do tutorial: entra em `TIPS` (`js/data/tips.js`, na ordem em que devem aparecer) e a tela chama `Tips.maybe(id)`; o servidor guarda as vistas. Mensagem nova do mundo para o aparelho: tratar em `js/world.js` (`handle`) e emitir evento; o teste de `tools/test.js` só aceita pedidos ao mundo da lista conhecida (acrescente lá se criar um tipo novo).
- Preferências do aparelho (volume, vibração) podem usar `localStorage` (`Settings`); progresso nunca.

## Documentos
- `README.md` (visão geral e como jogar), `ARQUITETURA.md` (servidor, protocolo, segurança, roteiro MMO), `CONTEUDO.md` (como criar o mundo), `HISTORIA.md` (bíblia do mundo: história, regiões, personagens, chefes), `PLAY_STORE.md` (app e compras na Google Play), `Beast Arena.txt` (documento de design original).
