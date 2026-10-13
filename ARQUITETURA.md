# Beast Arena — arquitetura online (v0.14) e roteiro MMO

O Beast Arena é um jogo **online com servidor autoritativo**. Ele nunca roda sem internet.

O **servidor** controla o mundo e guarda o progresso:
- onde cada jogador está e os caminhos que ele faz;
- os monstros dos mapas;
- as conversas e as missões;
- cada luta (inclusive PvP, duelos e chefes), a docilização e as recompensas;
- itens, trocas, correio, amizades, grupos, ranking e punições;
- ouro, DNA e cristais (com extrato), o Mercado de Jogadores e as compras com dinheiro (conferidas na Google Play).

O **aparelho** do jogador só **mostra** o que o servidor decidiu e **pede** ações.

Assim, um cliente adulterado não consegue se teletransportar, pegar o monstro de outro jogador, pular uma etapa de missão nem ganhar ouro, cristais, monstros ou vitórias. O jogo fica justo para todos, o que é a base para PvP e ranking.

## O que roda onde

| Assunto | Servidor (decide e grava) | Aparelho (mostra e pede) |
|---|---|---|
| Contas e personagem | login com a conta Google (v0.40: fluxo do OAuth com PKCE no servidor, só o identificador da conta; a conta nasce na primeira vez) ou conta de convidado (sem login, até vincular a conta Google; o que o convidado não pode fazer é conferido aqui), sessões (token, renovadas com o uso); nome do personagem único (sem diferenciar acento/maiúscula) e aparência dentro das opções | guarda só o token; desenha o personagem a partir da aparência |
| Mundo | mapas, canais (cópias de cada mapa com lotação), **estabelecimentos** (uma cópia por grupo: lá dentro só o grupo se vê), **posição de cada jogador**, caminhos (A*), portais, chat e emotes; os chefes passeiam perto de casa | pede "quero ir para x,y" e anima o caminho que o servidor mandou; desde a v0.33 prevê o próprio passo com o mesmo A* (só para desenhar: anda na hora e segue o caminho do servidor quando ele chega); desde a v0.45 o analógico anda livre, na direção exata do dedo, e manda os passos que deu (o servidor dá os mesmos passos e confere o relógio); a tela treme com as passadas de um chefe por perto |
| Monstros no mapa | população por área, passeio, reaparecimento, trava "em combate" para quem tocou | mostra; tocar num monstro vira um pedido de encontro |
| NPCs e história | quem está perto de quem, qual fala mostrar, condições das opções, efeitos (presentes, missões, cura, teleporte, desafio), progresso das missões | mostra a fala atual e as opções válidas; envia "escolhi a opção i" |
| Batalhas | escolhe a semente e a arena, **simula a luta inteira**, aplica vida/nocaute, XP, ouro, vínculos e os feitos de cada monstro (que ensinam os traços de batalha, v0.43), grava tudo | **reproduz** a mesma luta (mesmo motor e semente) e confere a impressão digital |
| Docilização | sorteia o resultado da poção; se o monstro recusar, simula a revanche | anima a poção e reproduz a revanche |
| Loja, Laboratório, cura | valida posse, ouro, DNA, limites (reforços, estrelas das partes, teto da família) **e a distância até o NPC** (Vendedor, Cientista, Curandeira) e aplica | envia o pedido e mostra o estado novo |
| Cristais | todo ganho e gasto passa por `gainCrystals`/`spendCrystals` e vai para o extrato (`ledger`, com o motivo); Loja de Cristais (preços e limites no servidor) | mostra o saldo, o extrato e as ofertas; pede a compra |
| Mercado de Jogadores | ofertas guardadas no banco (o que é vendido sai do progresso na hora), conferidas e liquidadas numa transação só, taxa de 5% para quem recebe cristais, vencimento em 7 dias com devolução pelo correio | lista, cria, aceita e cancela ofertas |
| Compras com dinheiro | confere cada `purchaseToken` na Google Play (Android Publisher API, conta de serviço), entrega **uma vez por compra**, guarda os pagamentos pendentes e os entrega quando a Google aprova, confirma a compra na Play (e tenta de novo), retira os cristais de compras estornadas; assinatura: guarda a validade que a Google diz e reconfere as renovações; recebe os avisos em tempo real da Play | abre a janela de pagamento da Play (dentro do app) e manda o token (e não consome assinaturas) |
| Energia | valor e desde quando recupera (`p.energy`), gasta ao lutar contra chefes e no Coliseu, recargas | mostra a conta (a mesma função `energyInfo`) |
| Passe de Temporada, cosméticos, viagem rápida | temporada pelo calendário, pontos por jogar, prêmios; cosméticos comprados e em uso (a cor do nome vai para o mundo, a aura para a montagem da luta); lugares visitados e a viagem | mostra e pede |
| Tutorial | guarda as dicas que cada conta já viu | mostra a dica com destaque na hora certa |
| Bolsa, drops, conquistas, diária, correio | sorteia os drops, confere posse e quantidade, aplica recompensas, confere conquistas depois de toda ação que muda o progresso, dia UTC da diária, anexos pegos uma vez | lista e pede ("usar item", "vender 3", "pegar anexos") |
| Social | amigos, bloqueios (vale para chat, sussurro e convites), denúncias com as falas recentes, grupo, **troca** (conferida de novo e feita numa transação só), **duelo** (simulado aqui, com o placar entre os dois na tabela `duels` e o anúncio da vitória no chat de todos) e "Não perturbe" (sem convites de duelo nem sussurros) | mostra listas, convites e a janela de troca; reproduz o duelo |
| Coliseu (PvP) | defesa de cada um, **escolha dos oponentes**, simulação da luta, pontuação Elo, energia gasta por luta, temporadas e prêmios; desde a v0.50 também quanto cada oponente vale (pontos da vitória e da derrota, ouro) e a faixa com o que falta para a próxima | escolhe a defesa e quem luta; reproduz a luta e os replays; mostra a faixa, as recompensas e o que cada oponente vale |
| Ranqueado (v0.50) | a fila e o pareamento pela pontuação escondida (MMR), as escolhas (6 e 3, às cegas), as cópias no nível 100, cada rodada simulada aqui, as baixas, as trocas, o tempo de cada escolha, a desistência e a ausência, os PdL e os ranques, as temporadas e os prêmios | entra na fila, escolhe e assiste às rodadas; mostra o ranque, os emblemas, o histórico e o ranking |
| Chefes | Soberano sorteado e guardado por jogador, espera depois de vencer; Boss Global só em grupo, sala do grupo, **uma luta para todos**, divisão dos 6 monstros, reaparecimento; docilização com a poção especial; os ecos que o Canto dos Ecos chama (v0.32) são montados no servidor (`bossSummonSpecs`) e vão na montagem da luta, para todos chamarem o mesmo eco | mostra o chefe, os comportamentos e a sala; pede para entrar/sair/docilizar; reproduz a luta |
| Ilha dos Desafios (v0.37) | só grupos de 2+ (o barco e a entrada no mapa conferem), uma cópia da ilha por grupo, bandos do nível 100 com `setup.challenge`, só o líder começa, **uma luta para o grupo** (quem está perto do líder, monstros da equipe ativa de cada um, 6 no total), energia de cada um, prêmio de cada um | confirma a luta do líder e mostra quem pode; reproduz a luta do grupo e o prêmio |
| Música | — (nada de música no servidor; o mapa só diz a área, campo `music`) | toca a música da área do mapa, da luta e do chefe (`js/music.js` e as partituras de `js/songs.js`, v0.37) |
| Moderação e conta | cargos, filtro de palavras, silêncio, suspensão, renomear, registro; apagar conta (pelo jogo ou pela web, com a conta Google) | painel da equipe e telas da conta |
| Arena de Testes e editores | só no modo `--dev`; editores só pelo próprio computador | ferramentas de balanceamento e de criação do mundo |

Arquivos:

```
server/index.js       HTTP: arquivos do jogo (lista de permissão), API, conta, editor de conteúdo (dev), saúde,
                      tarefas de hora em hora (limpeza, temporada, cópia do banco), desligamento gracioso
server/world.js       mundo em tempo real (WebSocket /ws): canais, movimento, monstros do mapa, chefes e salas de espera,
                      portais com requisito, o que cada jogador vê, chat; API de extensão para os módulos
server/game.js        núcleo das regras e montagem dos módulos (objeto H com as ferramentas comuns)
server/progress.js    bolsa, drops, bestiário, conquistas, títulos, recompensa diária, correio
server/social.js      amigos, bloqueio, denúncia, perfil, sussurro, grupo, troca, duelo
server/pvp.js         Coliseu: defesa, oponentes, Elo, energia por luta, temporadas, replays
server/ranked.js      Ranqueado (v0.50): fila e pareamento, partidas ao vivo (6 → 3, rodadas, trocas), MMR e PdL, temporadas
server/bosses.js      chefes: Soberano (solo, sorteado) e Boss Global (grupo, fixo), a luta e a docilização
server/challenge.js   Ilha dos Desafios (v0.37): a luta do grupo contra os bandos do nível 100 e o prêmio de cada um
server/moderation.js  cargos, filtro de palavras, punições, denúncias, comandos /mod
server/store.js       Loja de Cristais e extrato de cristais
server/market.js      Mercado de Jogadores (ofertas de ouro, DNA, monstros e itens das profissões por cristais)
server/jobs.js        profissões: coleta (conferida a cada recurso), Caçador, receitas, bancada, Oficina, equipamento do treinador, comidas
server/payments.js    compras com dinheiro: confere na Google Play (JWT assinado da conta de serviço), entrega, pendentes, confirmação, estornos, assinaturas, avisos em tempo real
server/season.js      Passe de Temporada: temporada, pontos por jogar, prêmios grátis e premium
server/story.js       diálogos, marcadores da história e missões
server/content.js     carrega e confere conteudo/
server/path.js        caminhos (A*, 8 direções, sem cortar quina): carrega js/path.js, o mesmo que o aparelho usa para prever o passo (v0.33)
server/auth.js        contas (a conta Google, o convidado e o vínculo; o login de teste), sessões, apagar conta, mensagem de banimento
server/google.js      entrar com a conta Google e vincular o convidado (v0.40): start, volta da Google, código de uso único, bilhete do vínculo
server/db.js          banco SQLite (node:sqlite) com migrações (PRAGMA user_version); transação aninhada = savepoint
server/backup.js      cópia diária do banco (VACUUM INTO) com rodízio
server/shared.js      carrega os MESMOS arquivos de regras do jogo que o aparelho usa
js/net.js             cliente da API (comandos, pedido e resposta)
js/world.js           cliente do mundo (WebSocket) e espelho do mapa
tools/admin.js        administração pelo terminal
```

### Módulos do servidor

`server/game.js` monta um objeto `H` com as ferramentas comuns (banco, dados do jogo, validação `str/int/oneOf/has`, `need`, `own`, simulação da luta, recompensas...) e cria os módulos com ele. Cada módulo registra os próprios comandos (`register(Cmd)`) e, quando precisa do tempo real, pendura mensagens e ganchos no mundo (`attach()`):

- `world.handle(tipo, fn)` — mensagem nova do aparelho (ex.: `trade.offer`);
- `world.onSay(fn)` — antes de publicar uma fala (silêncio, filtro); `world.onCommand(fn)` — falas que começam com `/`;
- `world.onEnter(fn)`, `world.onEnd(fn)`, `world.onHello(fn)` — entrou num mapa, saiu do jogo, conectou;
- `world.pushTo(conta, msg)`, `sessionByName`, `sessionByEntity`, `distance`, `refreshVisibility`...

Módulos: `progress.js` (bolsa, recompensas, diária, conquistas), `social.js`, `pvp.js`, `ranked.js` (o Ranqueado, v0.50; avisa pelo mundo com `world.pushTo` e libera o status de luta com `world.battleOver`), `bosses.js`, `moderation.js`, `store.js` (Loja de Cristais, cosméticos), `market.js`, `payments.js` (Google Play), `season.js` (Passe de Temporada), `events.js` (eventos e o mini game de pesca, v0.31), `jobs.js` (profissões), `challenge.js` (a luta em grupo da Ilha dos Desafios, v0.37; o mundo chama `hooks.challengeFight` e `hooks.partyLeader`).

Todo comando HTTP roda numa transação; depois de qualquer comando que muda o progresso, o núcleo confere as conquistas e as missões de "juntar itens" e recalcula o que o jogador vê no mapa (NPCs e portais que dependem da história). `db.tx` dentro de outra transação vira um *savepoint*, então um módulo pode chamar outro sem se preocupar.

## Dois canais de comunicação

- **HTTP `/api/cmd`** (pedido e resposta, dentro de uma transação do banco): tudo que muda o progresso.
  - Núcleo: `char.create/look`, `starter.*` (os três iniciais fixos, juntos desde a v0.41), `team.*`, `monster.*` (libertar dá DNA), `shop.list/buy`, `lab.mutate/gene/trait/btrait/ability` (v0.43: `lab.trait` troca o traço natural e `lab.btrait {id, slot, trait}` põe num dos 2 espaços de batalha um traço que o monstro já aprendeu, ou esvazia; espaço trancado não muda), `trait.lock {id, slot: "n"|0|1, lock}` (tranca e destranca, de graça e em qualquer lugar), `npc.talk/choose/leave`, `quests.log` (cada missão ativa traz `guide`: o próximo ponto a partir do mapa em que o jogador está, o alvo ou o portal do caminho, só por portais que a história já abriu; v0.30), `world.recall`, `encounter.leave`, `battle.start/docilize/release`.
  - Progresso: `bag.list`, `item.use` (v0.30: também frascos de energia, elixires por vitórias, petiscos de docilização, reviver a equipe e tintas, todos conferidos no servidor), `shop.sell`, `dex.list`, `achievements.list`, `char.title`, `daily.info/claim` (o `info` traz também os prêmios de cada dia, para a tela mostrar com ícones), `daily.missions` e `daily.mission {id}` (missões diárias de energia: o servidor conta cada tarefa onde ela acontece e confere que está feita), `mail.list/read/claim/delete`, `tips.seen/reset`.
  - Passe de Temporada: `pass.info`, `pass.claim {tier, track}` e `pass.claimAll` (v0.30: todos os prêmios alcançados de uma vez; cada um entra no extrato com o seu nível). As vitórias trazem `passXp` e `pass` (onde o jogador está no passe).
  - Cristais e Mercado: `crystals.buy/log`, `store.products/pass/history` (e `store.test` no modo de teste), `market.book/monsters/items/mine/create/cancel/fill` (`kind: 'item'` com `item`: um item das profissões ou `p:<poção>`).
  - Profissões: `jobs.shop/buy` (Oficina, perto da Artesã), `jobs.learn {item}` (receita da bolsa vira conhecida), `jobs.craft {recipe, qty}` (na bancada), `jobs.equip {item, slot}`, `jobs.unequip {slot}`, `jobs.mount {on}`; `item.use` também usa as comidas (para a equipe e de bônus, sem monstro).
  - Social: `friend.request/accept/remove/list`, `block.add/remove/list`, `report.player`, `char.profile` (com `duel`, o placar de quem olha contra o perfil), `social.dnd {on}` ("Não perturbe"), `social.hideTeam {on}` (v0.46: "Ocultar meus monstros para outros jogadores"; os outros recebem a fila vazia).
  - Coliseu: `pvp.info`, `pvp.ranking`, `pvp.defense`, `pvp.search`, `pvp.fight`, `pvp.replay`.
  - Ranqueado (v0.50): `ranked.info` (o ranque, a temporada, as recompensas, a fila ou a partida de agora e o histórico), `ranked.state`, `ranked.ranking`, `ranked.queue`, `ranked.leave`, `ranked.bot` (o Gladiador da Arena, depois da espera), `ranked.pick6 {monsters}`, `ranked.pick3 {monsters}`, `ranked.swap {monsters}` (os do banco que entram no lugar das baixas, até `swapNeed`; vazio = não trocar), `ranked.surrender`, `ranked.replay {id}` (uma rodada de uma partida sua).
  - Moderação (só equipe; para os outros é "comando desconhecido"): `mod.reports/resolve/player/mute/unmute/kick/ban/unban/warn/rename/log` e, desde a v0.51 (o painel da equipe), `mod.records {name, kind}` (cristais, compras, trocas, mercado, moderacao), `mod.inspect {name}`, `mod.online` e `mod.unstuck {name}`; só admin: `mod.role/announce`, `mod.mail` (desde a v0.51 com ouro, cristais, DNA, energia, itens, poções, títulos, visuais e monstros gerados no servidor, presos à conta), `mod.take` (tirar da conta), `mod.errors` (os erros recentes do servidor), `POST /api/mod/refund {purchase, reason}` (reembolso pela Google; fora dos comandos porque espera a resposta dela) e, desde a v0.47.1, `mod.unlockAll {confirm: true}` (a conta de teste: tudo liberado na própria conta).
- **Entrar com a conta Google** (v0.40, `server/google.js`; sem senha): a página navega para `GET /api/auth/google/start?mode=login|delete` (302 para a Google, com `state`, `nonce` e PKCE S256 guardados na memória do servidor por 10 min e presos ao navegador por um cookie HttpOnly, SameSite=Lax); a Google volta em `GET /api/auth/google/callback`, que confere o state e o cookie, troca o código pelo `id_token` direto com a Google (com o segredo do cliente) e confere emissor, `aud`, validade e `nonce`. A volta para a página leva só um **código de uso único** (`/?auth=` por 2 min; `/excluir-conta.html?auth=` por 10 min) ou `?auth_erro=<motivo>`; a página troca o código em `POST /api/auth/google/finish {code}` (devolve a sessão; a conta nasce na primeira vez, com um nome de usuário interno sorteado) ou, na exclusão pela web (exigida pela Google Play), em `POST /api/auth/google/delete {code}` (mostra de quem é a conta) e `{code, confirm: true}` (exclui). Pelo jogo: `POST /api/account/delete {confirm}` (com a sessão; `confirm` = o nome do personagem). Login de teste: `POST /api/auth/dev {username}`, só no modo dev sem proxy e nos testes.
- **Conta de convidado** (v0.40): `POST /api/auth/guest {}` cria a conta (`accounts.guest = 1`, nome interno sorteado) e devolve a sessão (120 dias, renovada com o uso; a da conta Google, 30). **Vincular**: com a sessão, `POST /api/auth/google/link-ticket` devolve um bilhete de uso único (2 min, preso à conta); a página navega para `GET /api/auth/google/start?mode=link&ticket=...`, que gasta o bilhete e guarda a conta no pedido; a volta traz `/?auth=<código>&modo=vincular`, e a página manda `POST /api/auth/google/link {code}` com a sessão do convidado (o código só vale para a conta do bilhete). Se a conta Google já tem outra conta no jogo, responde 409 com o nome do personagem e um `switchCode` (código de entrar, para `POST /api/auth/google/finish`): as contas nunca se juntam. Sem vínculo, o servidor recusa com 403 e `need: "link"` (o aparelho abre o convite para vincular): compra na Play (`POST /api/store/play`) e compra de teste, Mercado (`market.create`, `market.fill`, `market.cancel`; `LINK_REQUIRED` em `server/game.js`) e, no tempo real (`err` com `need: "link"`), falar no chat do mapa, do grupo e sussurrar (gancho de fala em `server/social.js`) e pedir ou aceitar troca. Ler o chat continua. De hora em hora, convidado sem vínculo e sem acessar há 90 dias (`accounts.last_seen`, gravado no máximo de hora em hora) é apagado como na exclusão de conta (`purgeGuests` em `server/index.js`; quem está no mundo fica para a próxima vez).
- **HTTP das compras:** `POST /api/store/play {productId, token}` (a conferência na Play é assíncrona, por isso fica fora do `/api/cmd`), `GET /.well-known/assetlinks.json` (liga o app da Play ao site) e, sem sessão, `POST /api/play/rtdn?token=<PLAY_RTDN_TOKEN>` (avisos em tempo real da Google Play pelo Pub/Sub; sem o segredo certo, "rota desconhecida"; responde 2xx para o Pub/Sub não repetir, e o aviso só diz qual compra mudou).
- **Páginas legais** (v0.39): `privacidade.html`, `termos.html` e `excluir-conta.html` são servidas com `{{RESPONSAVEL}}` e `{{CONTATO}}` trocados pelas variáveis `RESPONSAVEL` e `CONTATO_EMAIL` (escapadas), para o contato ficar fora do repositório.
- **WebSocket `/ws`** (tempo real): o que acontece no mapa.
  - O aparelho envia:
    - `hello` (token e versão), `go {x, y, n}` (n: número do pedido, que volta no `mv`, v0.33), `engage {id, n}`;
    - `stk {n, k, x, y, x0?, y0?, end?}` (v0.45, o analógico e as setas: os passos dados, `k` = `[[direção, passos]...]` com `FREE_DIR_N` = 64 direções e `FREE_TICK` = 20 ms por passo; `x, y` onde o aparelho terminou; `x0, y0` de onde começou, só no primeiro envio de cada vez que começa a andar assim; `end` = soltou);
    - `say {text, ch?}` (`ch: 'world'`: o Mundo, todos os jogadores, v0.50; também comandos `/w`, `/r`, `/g`, `/m`, `/ajuda` e `/mod`), `emote {e}`, `channel {n}` (desde a v0.41, uma troca a cada `CHANNEL_COOLDOWN` = 60 s por conta; antes disso a resposta é `err` com `chanWait`, os segundos que faltam), `idle`, `ping`;
    - `whisper {to, text}`; `party.invite {name}`, `party.accept/decline/leave`, `party.kick {name}`, `party.say {text}`;
    - `trade.request {id}`, `trade.accept/decline`, `trade.offer {monsters, gold, crystals, dna, potions, items}`, `trade.ready/confirm/cancel`;
    - `duel.invite {id}` (qualquer jogador do mesmo mapa), `duel.accept/decline`; `boss.join {id, monsters: [até 3 ids], n}`, `boss.leave`;
    - `gather {id, n}` (anda até o recurso e coleta), `gather.stop`.
  - O servidor envia:
    - `welcome` (desde a v0.50 com `world`, as últimas falas do Mundo sem as de quem a pessoa bloqueou, e `worldSlow`) e `map` (mapa público com portais fechados marcados, jogadores, monstros, chefes, recursos das profissões com `done` para os que este jogador já coletou, chat recente do canal sem os bloqueados e `now`);
    - recursos: `n+` (nasceu), `n-` (sumiu), `nst` (vagas que sobram); a coleta deste jogador: `gather.start {id, ms, energy}`, `gather.done` (item, XP, nível e o estado novo), `gather.stop` (interrompida, com o motivo);
    - chegadas e saídas de jogadores (`+`/`-`, com `spd` = velocidade, `mt` = a montaria (id do modelo em `js/models/mounts.js`), `sw` = anda na água funda, `fl` = voa por cima dos obstáculos (v0.33), `job`/`gn` = profissão e recurso `[x, y, nível da ferramenta]` de quem está coletando, `fo` = a fila de monstros atrás dele (v0.46: a aparência de até 3 monstros da equipe ativa, sem os nocauteados e sem atributos; não vai quando o dono esconde), e a aparência já com a skin), `fo {id, fo}` (a fila mudou: equipe, nocaute, cura ou a opção de esconder; o próprio dono sempre recebe a dele) e caminhos (`mv`, com o `n` do pedido que ele responde; pedido recusado: `err` e, só para quem pediu, o `mv` com onde ele está de verdade); andando pelo analógico (v0.45), `mv {x, y, a}` (a posição e a direção, `a` = -1 parado) e, só para quem anda, `mv {x, y, a, fix}` quando o servidor corrige (`fix` = o número do envio);
    - estado "em combate" ou "coletando" (`st`, com `job` = profissão de quem coleta);
    - monstros: surgiu, sumiu, andou, estado (`m+`, `m-`, `mmv`, `mst`); só para quem tem o efeito `sight` (v0.46: o colar Visão do Outro Mundo ou o Traje de Apoiador Oficial), o `m+` e o `map` trazem `pf = {p, g}` (a perfeição em % e a nota; no bando, a do melhor) e `mpf` manda a do mapa inteiro de uma vez quando o jogador passa a ver (`null` quando deixa); chefes: `boss` (estado, sala do grupo, posição), `bmv` (o chefe andou), `boss.fight` (a luta; `yours` = os monstros deste jogador, `rewards.capture` = chance de docilizar);
    - Ilha dos Desafios (v0.37): `challenge.fight` (a luta do grupo, para cada um que lutou: a montagem, o resultado, `yours`, `rewards` deste jogador, `pack` e `leader`); quem do grupo ficou de fora recebe um `note` com o motivo;
    - `vis` (NPCs e portais que este jogador vê mudaram);
    - `say` (com `ch: 'party'` no grupo e `ch: 'world'` no Mundo), `whisper`, `emo`, `sys` (aviso da equipe/servidor), `news` (vitória num duelo, para o chat de todos), `info`;
    - `ranked` (v0.50, `ev`: `found` a partida começou, `update` o outro escolheu ou mudou de estado, `round` a rodada e o resultado, `end` o fim com o resultado e os PdL, `cancel`, `sync` a partida de volta ao reconectar); `boss.fight` traz `group` nas lutas do Boss Global (quem lutou e com quais monstros);
    - `party`, `party.invite`, `trade.request`, `trade` (estado da troca), `trade.done`, `duel.invite` (com `record`, o placar de quem recebe contra quem desafiou), `duel` (com `record`);
    - `friend`, `mail`, `pvp.defense` (alguém enfrentou sua defesa), `market` (alguém aceitou a sua oferta no Mercado);
    - `enc` (encontro criado), `note` (avisos de missão), `err` e `bye` (saída com motivo: `auth`, `ban`, `kick`, `rename`, `other`, `restart`...).

Os comandos HTTP consultam o mundo, por exemplo para conferir a distância até um NPC ou se o monstro do encontro ainda está travado para quem pediu. O mundo, por sua vez, chama o jogo: quando o jogador chega perto do monstro, `game.engage` cria o encontro numa transação.

### Andar (v0.33: o passo previsto)

```
aparelho                                     servidor
--------                                     --------
toca no chão (ou    calcula o caminho com o mesmo A* (js/path.js) e a mesma grade e
joystick)           começa a andar na hora (só desenho)
                   -> go {x, y, n}           confere e calcula o caminho dele (a partir da célula para onde
                                             o personagem já ia)
                   <- mv {p, n}              todos veem; este aparelho segue o caminho a partir de onde já
                                             está (a mesma célula, sem voltar). Resposta a um n mais velho
                                             que o último pedido: fica de lado
                   <- err + mv {p, n}        recusado: o aparelho volta para onde o servidor diz
```

A posição que vale é a do servidor (conversa, coleta, encontros, chefes, portais). A conversa com NPC olha 300 ms à frente no caminho do servidor (`NEAR_AHEAD`), porque a tela chega um pouco antes.

O passo na diagonal leva √2 do tempo do passo reto (`pathTimes`): a mesma velocidade em qualquer direção (na v0.41 todo passo levava o mesmo tempo e a diagonal ficava 41% mais rápida; voltou na v0.45).

### Andar pelo analógico (v0.45: movimento livre)

```
aparelho                                     servidor
--------                                     --------
dedo no joystick    anda na hora, na direção exata do dedo (64 direções), em passos de 20 ms
(ou setas)          (freeMove, js/data/world.js: a mesma conta dos dois lados, desliza nas paredes)
                   -> stk {n, k, x, y, x0, y0}   dá os mesmos passos a partir de x0, y0 (se for no caminho
                                             que ele tinha ou onde o tem parado) e confere o relógio
                   <- (outros) mv {x, y, a}  quem vê de fora continua o movimento na direção a
a cada 100 ms      -> stk {n, k, x, y}       ...
solta              -> stk {n, k, x, y, end}  para
                   <- mv {x, y, a, fix: n}   só se cortou passos ou o fim não bate: o aparelho volta para
                                             lá e refaz os passos que mandou depois do envio n
```

O relógio do movimento (`e.clk`, `server/world.js`) é até quando o personagem já andou: cada passo o avança 20 ms e ele não pode passar de agora + `FREE_LEAD` (200 ms, a folga da rede); parado, guarda no máximo `FREE_BUDGET` (600 ms). Andar por um caminho também conta: quem sai de um caminho pelo analógico começa de onde o caminho passou, na hora em que passou (`pathNear`), e o caminho de quem andava pelo analógico começa quando o relógio deixa, depois de ir ao meio da célula (`nextStart`). Envio sem `x0, y0` com o personagem fora do movimento livre (o servidor o levou para outro lugar: outro mapa, desceu da montaria na água) fica de lado; o aparelho recomeça com o lugar novo. Portais valem ao entrar na célula, como no fim de um caminho. A conversa com NPC continua 300 ms na direção do analógico. Tocar no chão, num NPC, monstro, recurso ou chefe termina o analógico antes do pedido.

### Um encontro com monstro do mapa

```
aparelho                                     servidor
--------                                     --------
toca no monstro M  -> engage {M}             confere M (existe, livre); para o passeio de M;
                                             calcula o caminho até ao lado de M e reserva M
                   <- mv (caminho)            (todos do mapa veem o jogador andar)
                                             ao chegar: confere a distância; cria o encontro
                                             no progresso do jogador (transação); trava M
                   <- enc + estado            todos recebem mst "em combate"
escolhe a equipe -> battle.start (HTTP)       confere o encontro e a trava de M; simula a luta
                   <- montagem + resultado    venceu: M some (m-) e reaparece depois;
reproduz a luta                               perdeu/fugiu: M volta a passear
```

Um monstro do mapa pode ser um **bando** (v0.14): o servidor guarda os 3 a 6 monstros e manda ao aparelho só a aparência do líder e de 2 companheiros (`pack: { n, name, looks }`). O encontro traz o bando inteiro; a luta é no modo `pack`; a recompensa é a de um Alfa do nível médio; na docilização o jogador escolhe qual (`pick`, conferido e fixado pelo servidor), e a revanche traz só o escolhido — o aparelho reproduz com o mesmo `pick`.

### Troca entre jogadores

```
A: trade.request {id de B}          confere: os dois perto (3 células), livres, sem bloqueio
B: trade.accept                  -> abre a troca (em memória) e manda "trade" para os dois
A/B: trade.offer {...}           -> confere a oferta contra o progresso de quem oferece (monstros seus,
                                    ouro, cristais, DNA, poções, itens; ninguém fica sem monstro) e o nível de cada
                                    monstro contra quem entrega e quem recebe (v0.46: até 4 níveis acima do maior
                                    monstro que cada um docilizou com poção, tradeLevelMax); qualquer mudança
                                    desmarca "pronto" e "confirmar" dos dois
A/B: trade.ready, trade.confirm  -> os dois confirmaram: UMA transação carrega os dois progressos,
                                    confere as ofertas DE NOVO, move tudo, grava e registra (trades)
                                 <- trade.done com o estado novo de cada um
```
Mudar de mapa ou sair do jogo cancela a troca. Quem recebe cristais numa troca paga a mesma taxa do Mercado (5%, no mínimo 1), para a troca não virar um jeito de fugir dela. Desde a v0.51 cada monstro oferecido tem uma impressão (tudo menos a vida e o nocaute): se ele mudou depois que o outro conferiu (pintado, renomeado, Laboratório), a troca não acontece e os dois conferem de novo. Os monstros de presente da equipe (`m.gift`) e os da conta de teste (`m.admin`) não se trocam nem vão ao Mercado.

**Trava de nível (v0.46).** Ninguém entrega nem recebe, por troca ou pelo Mercado, um monstro 5 ou mais níveis acima do maior monstro que docilizou com poção (`tradeLevelMax(p)` = `caughtTop(p)` + 4, em `js/monster.js`). A marca `m.caught` só nasce no servidor, na docilização com poção (`battle.docilize`, chefes e a Caçada); os iniciais, os prêmios e os monstros recebidos não a têm (quem recebe um monstro tira a marca dele), então um monstro trocado não abre a porta para outro maior. Contas antigas ganham a marca na migração 5 (`upgrade`): pelas docilizações do Diário (`p.dex[família].tamed`, por raça e elemento, menos os iniciais entregues), nos monstros de nível mais baixo de cada raça e elemento. O Mercado confere quem vende (`market.create`) e quem compra (`market.fill`); a troca, os dois lados na oferta e de novo na hora de trocar.

### Coleta das profissões (v0.20)

```
aparelho                                     servidor (server/world.js + server/jobs.js)
--------                                     --------
toca no recurso R  -> gather {R}             confere R (existe, vaga, não coletado por este jogador) e o
                                             progresso: ferramenta (até o nível da profissão; nível da
                                             ferramenta >= nível de R), energia; calcula o caminho até ao lado
                   <- mv (caminho)            (montado no barco ou numa sela que nada ou voa, anda na água: recurso em água funda ou numa ilha)
                                             ao chegar: confere tudo de novo; ocupa uma vaga de R
                   <- gather.start {ms}       todos veem "st: gather" com a profissão, o recurso (nx, ny) e o
                                              nível da ferramenta (tl): o mesmo golpe na tela de todos; nst (vagas)
espera (barra)                               fim da espera: UMA transação (energia, recurso, XP, conquistas)
                   <- gather.done + estado    R guarda quem coletou; cheio: n- para todos e outro recurso
                                             nasce no mesmo lugar 30 s depois (n+); vencido: em outro lugar
andar/enfrentar/chefe/canal -> gather.stop    a vaga volta (nst)
```
Os recursos são de cada canal e ficam só na memória (como os monstros). Os lugares saem do próprio mapa (`resourceCells`): minério perto de pedras e penhascos, madeira perto de árvores, plantas na grama/terra, peixes na margem (e na lava), água funda (2+ células da margem, alcançável pela água) e terra que só se alcança pela água (ilhas); nunca perto de portal, NPC ou da chegada. Cada profissão fica com a sua parte dos recursos do mapa (`jobsByNeed`) e o mapa pode trocar os pesos das raridades (`rarities`; a vila só tem comuns). O Caçador não usa o mapa: `trapperExtract` roda dentro da transação da vitória (`battle.start` e chefes).

Equipamento do treinador (`p.gear`): os efeitos (docilidade, regeneração, coleta, XP, materiais) são lidos do progresso no servidor (`trainerFx`); a velocidade, a montaria e a skin vão ao mundo por `world.setGear` depois do comando (`ctx.after`) e ao conectar (`onHello`). Equipar uma sela que não entra na água ou desmontar no meio dela é recusado; se o jogador perder a montaria de água de outro jeito, o mundo o tira da água (célula mais próxima em terra).

**Água (v0.29).** `mountWater` diz como a sela atravessa a água funda (o Barco de Madeira navega, as que nadam nadam, as que voam passam por cima); `trainerFx.water` vira `s.water` no mundo (`applyGear`) e `sw` para os aparelhos. A água navegável de cada mapa é `map.water` (`buildWaterGrid`: água funda sem objeto que bloqueie), a mesma conta no aparelho (`World.water`, só para avisar). Monstros da raça aquática (`familyAquatic`, os Peixes) nascem nas células de água da área (`area.water`) e passeiam só nelas; os outros, em terra. O encontro procura caminho até o lado do monstro e, se não der, até `ENGAGE_RANGE` células (da margem). O chefe da água (`water` em `bosses.json`) passeia só em `farWater` (água a mais de `BOSS_RANGE` células de terra firme, de `waterFar` em `server/content.js`), então a pé ninguém chega na sala dele. Quando não há caminho a pé mas há pela água, a recusa diz isso (`viaWater`). A tela desenha quem está na água meio submerso (`WorldView.drawInWater`), o barco só na água e as aladas paradas sobre a água no ar.

**Missões do tutorial (v0.29).** A coleta (`jobs.gather`), aprender (`jobs.learn`) e fabricar (`jobs.craft`) chamam `story.event` (`items`, `gather`, `learn`, `craft`) dentro da mesma transação; missão concluída dispara `quest` para as etapas que esperam por ela (fila por jogador). Receita de missão (`JOB_RECIPES[id].quest`) só se fabrica com a missão ativa, uma de cada vez; itens `bound` não se vendem, não se trocam e não vão ao Mercado.

**Etapas "faça" (v0.44).** Uma etapa `{ "type": "do", "act": "<comando>" }` conta quando o jogador roda aquele comando e ele dá certo: no fim de `run` (`server/game.js`), dentro da mesma transação e só se o comando mudou o progresso, o núcleo chama `story.event(p, { type: "do", act: cmd })` para os comandos de `QUEST_ACTS` (`server/story.js`). Quem confere a ação é o próprio comando (proximidade do NPC, custo, nível), então a missão nunca conta o que o aparelho diz. `QUEST_ACTS` também diz qual NPC é o lugar da ação (o papel: `shop`, `lab`, `jobs`, `pvp`), para o "!" e a seta das missões; com `npc` na etapa, vale o NPC dela.

### Mercado de Jogadores

```
A: market.create {kind, side, qty, price}   confere o prólogo, o limite de ofertas e o preço; o que A vende (ouro,
   (item: + {item})                         DNA, o monstro ou o lote de itens) ou os cristais do pedido SAEM do progresso na hora
                                            e ficam guardados na oferta (market_offers)
B: market.fill {id}                         UMA transação: carrega a oferta e os dois progressos, confere tudo de
                                            novo (oferta aberta, não é de B, saldo de B), move, cobra a taxa de
                                            quem recebe cristais e registra (market_log); A recebe o aviso "market"
A: market.cancel {id}                       devolve o que estava guardado
de hora em hora                             ofertas vencidas (7 dias) voltam para o dono, com um aviso no correio
```

### Compras pela Google Play

```
aparelho (app da Play): Digital Goods API + Payment Request -> a Play cobra e devolve um purchaseToken
aparelho: POST /api/store/play {productId, token}
servidor: pergunta à Play (Android Publisher API, conta de serviço) se o token é de uma compra paga daquele
          produto; se for, entrega o pacote numa transação, grava em purchases (UNIQUE provider+token, com o
          número do pedido) e confirma a compra na Play (acknowledge); o aparelho então a consome
ao abrir o jogo: o aparelho reenvia compras pagas que não chegaram; o servidor reconhece o token e não repete
pagamento pendente (Pix, boleto; v0.39): purchaseState 2 -> a linha fica em purchases com a conta e status
          'pending' (sem entregar); quando a Google aprovar, ela vira 'credited' na mesma transação da entrega:
          pelo aviso em tempo real, pela conferência de hora em hora (checkPending, 14 dias) ou quando o aparelho
          reenvia; o jogador recebe uma carta. Cancelado: 'canceled', com carta. Assinatura pendente
          (SUBSCRIPTION_STATE_PENDING): o mesmo caminho
confirmação (acknowledge): ao entregar, o servidor confirma e grava purchases.acked; de hora em hora (retryAcks)
          confirma de novo o que foi entregue nos últimos 3 dias e não ficou confirmado (consumida no aparelho
          já conta como confirmada). Sem confirmação em 3 dias, a Google devolve o dinheiro
de hora em hora: o servidor lê as compras estornadas (voided purchases) e retira os cristais; o saldo pode
          ficar negativo, e aí não dá para gastar cristais até voltar a zero. A leitura começa uma hora antes
          da anterior e nunca pede mais de 30 dias menos uma hora para trás (VOIDED_BACK: a Google não aceita
          mais de 30 dias; até a v0.50.1 a primeira leitura pedia 30 dias exatos e voltava com 400)
avisos em tempo real (RTDN): POST /api/play/rtdn?token=... com o aviso do Pub/Sub em base64; produto aprovado ->
          checkPending daquele token; reembolso -> voidOne na hora; assinatura -> recheckSub (validade). Compra
          que o servidor ainda não conhece fica para o aparelho (sem a conta, não há a quem entregar)

assinatura (assinatura_mensal): o servidor pergunta a purchases.subscriptionsv2 pelo token (estado e validade),
          grava p.sub.until e confirma (acknowledge); o aparelho NÃO consome. A Google renova com o mesmo token:
          a cada abertura do jogo o aparelho reenvia o token e o servidor reconfere (sem entregar de novo), e de
          hora em hora reconfere as que vencem em até 1 dia (ou venceram há pouco). Cancelada (sem renovar) vale
          até o fim do período pago; estornada, a leitura dos estornos pergunta à Google e, se foi revogada, acaba na hora
passe premium (passe_temporada): produto comum; libera a trilha premium da temporada atual (de novo na mesma
          temporada: vira cristais; estorno fecha a trilha)
premium de evento (passe_pesca, "eventPass"): produto comum; libera a trilha premium da edição de agora do
          evento (de novo na mesma edição ou fora da data: vira cristais; estorno fecha a trilha da edição)

vitrine (v0.47): store.products manda, em cada pacote, os selos já calculados no servidor (bonusPct: cristais de
          bônus pelo preço do menor pacote; bestRate: o menor preço por cristal; value/valuePct: quanto ele entrega
          em reais, de loja.json, sobre o preço; best: "Mais comprado"; until/limited: o fim de verdade da
          promoção, da edição do evento ou da temporada; promo; contents: tudo o que vem, com a trilha premium
          somada e os benefícios da assinatura) e featured, as ofertas do canto do mapa: as em promoção e depois a
          ordem de loja.json › featured, só as que o jogador pode comprar agora, até 4. A tela só mostra
"Mais comprado": db.salesSince conta compradores diferentes por produto nos últimos 30 dias (só compras
          'credited'; em produção, só as da Play); ganha o selo o de mais compradores, com pelo menos 3 (empate:
          todos). As contagens nunca vão ao aparelho; o resultado fica 10 min na memória e recomeça a cada entrega
promoção com data (v0.47, "promo" num pacote de loja.json: nome, início, dias e o prêmio a mais): o prêmio a
          mais vai junto do pacote só se a hora da compra que a Google informa (purchaseTimeMillis; no pendente
          aprovado depois, a mesma, ou a hora em que a linha nasceu) cai dentro das datas, e nunca pela hora em que
          o aparelho avisou; os cristais dela vão para o extrato como "promoção: <nome>" e entram no total da
          compra (o estorno os retira junto); grant.promoCrystals separa os da promoção dos pagos, para o estorno
          do passe saber se a compra liberou o premium. O prêmio a mais passa pelo conferidor dos pacotes pagos
          (checkPaid: sem poção, sem sorte)
```

### Eventos e o mini game de pesca (v0.31)

```
calendário (conteudo/eventos.json): start + days, voltando a cada every dias; cada edição recomeça p.events[id]
coleta de pesca terminada (server/jobs.js › gather, na transação): events.onGather sorteia a Minhoca Dourada
          pela raridade do recurso (só enquanto o festival acontece) e a resposta da coleta avisa em "worm"
aparelho: event.fish.start {id}
servidor: gasta 1 minhoca e sorteia a fisgada (fishRoll: espécie pela raridade, tamanho, tesouro) e a semente;
          guarda em p.events[id].fish com a hora; devolve { seed, fish, frac, treasure, lv }
aparelho: joga o mini game (js/data/events.js › fishGame, o mesmo arquivo do servidor) em quadros fixos de 1/60 s
          e anota só os quadros em que o dedo apertou e soltou (toggles)
aparelho: event.fish.finish {id, session, toggles}  (ou giveUp)
servidor: confere os toques (fishTogglesOk), joga de novo (fishGameRun) e recusa quem termina antes do tempo do
          jogo (o aparelho joga em tempo real); decide se pescou, o tamanho, a qualidade e os pontos (fishPoints)
          e soma na trilha; tesouro pescado: +25 pontos e um prêmio sorteado no servidor
```

Determinismo do mini game: só soma, subtração, multiplicação, divisão e `min/max/abs/floor`, e todo sorteio sai da semente (`makeRng`). O teste joga dezenas de pescarias no servidor e num contexto à parte (o "aparelho") e confere que dão o mesmo resultado.


### Chefes

```
Boss Regional (Soberano), solo:
(no mapa, a mensagem `boss` é montada por jogador: cada um vê o SEU Soberano, o mesmo da luta, com as cores dele (`tint`) — hooks.bossLook)
tocar no chefe  -> (HTTP) boss.info {id}     o Soberano DESTE jogador (sorteado na 1a vez e guardado até
                                             ser vencido), comportamentos, dica, espera, poção
                -> boss.join {id, monsters}  confere os monstros (seus, na equipe, sem nocaute, até 3), a
                                             espera depois da última vitória e a distância; longe: anda até lá
                <- boss.fight                a luta começa na hora (sem sala); o chefe continua no mapa
                                             para os outros. Vitória: XP dividida, recompensa, próximo
                                             Soberano sorteado, espera "cooldown"

Boss Global, só em grupo (2 a 6):
tocar no chefe  -> boss.join {id, monsters}  sem grupo: recusado; sala de outro grupo: recusado
                <- boss (sala do grupo)      todos do canal veem a sala e o tempo
... entram os outros do grupo; quando todos do grupo que estão no canal entraram (ou o tempo acaba):
                                             quem saiu do grupo ou se afastou fica de fora; UMA transação
                                             carrega todos, divide os 6 monstros (dupla 3+3, trio 2+2+2...)
                                             e simula contra o chefe fixo; aplica vida, XP, recompensas, missões
                <- boss.fight (para cada um) todos reproduzem a mesma luta; vencido, o chefe some e volta depois

Depois de vencer (os dois):
                -> (HTTP) boss.docilize {potion}   uma tentativa, só com a poção especial do tipo do chefe
                                                   (Soberana/Celeste, na sorte; ou a Garantida, da Loja de
                                                   Cristais, sem sorteio), em até 10 min; boss.release desiste

Caçada aos Soberanos (v0.33), depois de vencer A Verdade, um chefe por dia, sozinho:
                -> (HTTP) hunt.info          o chefe de hoje, o mesmo para todos (v0.35; sorteado no servidor por
                                             ciclo, sem guardar nada e sem a conta: cada ciclo de 17 dias passa
                                             por todos), no nível 90, onde ele está, o prêmio e se já foi feita
                                             hoje (também no quests.log e, em primeiro, no events.list)
"Ir para a Caçada" -> (HTTP) hunt.go          (v0.49.1) de qualquer mapa, de graça (com a espera das viagens,
                                             canRecall): guarda de onde veio (p.huntBack) e teleporta para a área
                                             da caçada (mundo.json › cacada.map, privada: uma cópia por jogador ou
                                             grupo), que vai com o chão e a música da terra do chefe de hoje e com
                                             ele no círculo (o chefe "cacada" do mundo, sem sala: tocar abre o painel)
na área da caçada -> (HTTP) hunt.fight {monsters}  confere a caçada aberta e não feita hoje, a área (inHuntArea), os
                                             monstros (seus, na equipe, sem nocaute, até 3, no máximo 10 níveis
                                             abaixo) e 60 de energia; simula contra o chefe no nível 90 com a vida
                                             e o dano da caçada; vitória: a caçada do dia acaba, prêmio, docilizar
                                             no nível 90
                <- luta + resultado          o aparelho reproduz a mesma luta (Game.onBossFight)
"Sair" ou a saída -> (HTTP) hunt.leave        de volta para p.huntBack (o portal da área faz o mesmo: hooks.huntExit)
```

### Ilha dos Desafios (v0.37)

```
no vila, a Capitã Marisol -> (HTTP) npc.choose  o efeito teleport para um mapa "challenge" só vale num grupo de 2+
                                                (world.partySize); cada grupo vai para a SUA cópia da ilha
                                                (pickInstance por grupo); sem grupo lá, enterMap manda de volta
o líder toca num bando    -> engage {id}       (só o líder: hooks.partyLeader; uma luta do grupo por vez)
                                                anda até o bando, como num encontro normal
chegou perto              -> world.challengeFight: os do grupo no mesmo canal a até 6 células do líder (precisa de 2;
                                                senão "fulano está longe") -> hooks.challengeFight (server/challenge.js):
                                                UMA transação carrega todos, confere cada um (equipe ativa sem nocaute,
                                                monstros que alcançam o nível do bando, 30 de energia), divide os 6
                                                monstros (3+3, 2+2+2, 2+2+1+1), cobra a energia, simula com
                                                setup.challenge (o bando com mais vida e dano: CHALLENGE em js/battle.js)
                                                e dá a cada um o prêmio de um bando com DNA x8 e 6 cristais
                <- challenge.fight (para cada um)  todos reproduzem a mesma luta; vencido, o bando some e volta depois
```

O aparelho não manda monstros, membros nem resultado: só o `engage` do líder. Sem docilização na ilha.

### Coliseu (PvP assíncrono)

- **Defesa**: até 3 monstros; quem não tem defesa não aparece como oponente. Se os monstros da defesa saírem da coleção, a defesa deixa de valer sozinha.
- **Oponentes**: o servidor procura contas com defesa perto da pontuação (±100, ±250, ±600...), tira quem já foi atacado 3 vezes hoje por você e contas suspensas, sorteia 3 e guarda a lista por 10 minutos. Ninguém escolhe contra quem lutar (difícil combinar resultados entre contas amigas).
- **Luta**: as duas equipes com vida cheia (a vida real não muda); simulada aqui; o aparelho reproduz.
- **Pontuação**: Elo com K=32 (contra Gladiadores K=16); quem defende recebe metade da variação. Cada luta gasta energia (`ENERGY.cost.pvp`).
- **Temporada** (`conteudo/mundo.json` › `pvp.seasonDays`): a virada roda de hora em hora; prêmios por faixa e pódio pelo correio para quem lutou 5+ vezes; pontuação de todos volta metade do caminho até 1000.
- **O que a tela mostra** (v0.50): `pvp.info` manda a faixa (`tierId`), quanto falta para a próxima (`next`), o prêmio de cada faixa, as lutas da temporada e o que rende uma vitória; cada oponente da lista vem com os pontos da vitória e da derrota e o ouro, pela mesma conta do `pvp.fight` (o teste confere que a luta dá o que a lista mostrou).

### Ranqueado (v0.50, `server/ranked.js`)

- **Partida ao vivo** entre dois jogadores (ou contra o Gladiador da Arena, depois de 30 s na fila). Tudo é decidido aqui: a fila junta pela pontuação escondida (MMR), alargando a diferença aceita com a espera, e no máximo 3 partidas por dia contra a mesma pessoa; as escolhas (6 monstros, depois 3) chegam às cegas e são conferidas (seus, sem repetir, fora os de teste da administração); cada monstro luta como uma cópia no nível 100 (`rankedMon`: o de verdade nunca muda); cada rodada é simulada aqui e o aparelho só reproduz (com o replay conferido); as baixas, a troca de quem venceu a rodada e o fim da partida saem do resultado da simulação, nunca do aparelho.
- **Tempo**: cada escolha tem um prazo (quem não escolhe fica com os da equipe), a rodada espera o tempo da luta na tela, desistir é derrota e ficar fora do mundo mais de 60 s também (voltando antes, a partida continua).
- **Pontos**: MMR (Elo) que nunca vai ao aparelho; 5 partidas de colocação; PdL (100 por divisão) de 5 a 40 por partida, pela MMR do outro e pela distância entre o ranque e a MMR; proteção de 3 partidas depois de subir de ranque. Bronze a Guardião com III, II e I, depois Mestre e Besta (500 PdL de Mestre).
- **Temporada** de 28 dias (kv `ranked.season`): no fim, o prêmio do maior ranque pelo correio (e os títulos); a virada de cada um (MMR pela metade do caminho até 1000 e a colocação de novo) acontece quando ele volta. Banco: tabelas `ranked` e `ranked_log` (migração 11).

## Batalhas

```
aparelho                                   servidor
--------                                   --------
"lutar com [A, B] no encontro E"        ->  confere: A e B são seus, estão na equipe, não estão nocauteados;
                                            E existe, é seu e ainda vale (é consumido)
                                            sorteia a semente (crypto), escolhe a arena e monta a luta
                                            SIMULA a luta inteira com o motor js/battle.js
                                            aplica vida/nocaute, XP, ouro, vínculos, missões; grava tudo
                                         <- montagem + semente + resultado + impressão digital
reproduz a luta na tela (mesmo motor,
mesma semente, mesmas opções)
no fim confere a impressão digital
(se divergir, vale o resultado do servidor)
```

A arena desenhada (quando há) vai inteira na montagem da luta: o aparelho não precisa de nenhum arquivo de conteúdo para reproduzir.

A montagem também leva a **tática** de cada lado (`tactics: [a, b]`, de 0 a 3) e, contra selvagens, o nível do **Alfa** (`alpha`, 0 a 3). Os dois vêm do servidor: o jogador luta sempre com tática 3; selvagens e treinadores usam o nível da região (`regionTier(bioma)`, pela ordem das regiões: 0 nas duas primeiras, 3 nas duas últimas), com +1 para o líder dos treinadores. O `alpha` só vale no modo `wild` e só para o lado do selvagem. O resto (função de cada monstro, formação, ressonância, efeitos dos traços) o motor calcula a partir dos próprios monstros ao começar a luta: nada disso vem do aparelho. As recompensas contra selvagens são multiplicadas por `ECONOMY.wildAlphaMult` (o Alfa vale por 3).

**Iniciais fixos.** `conteudo/mundo.json › starters` define os mesmos 3 monstros para todos (o servidor monta cada um com `starterMonster`, atributos no meio da faixa da família). `starter.options` só mostra a lista e `starter.choose` entrega o primeiro; o efeito de diálogo `{ "monster": id }` entrega os outros (uma vez por conta, anotado em `given['starter:<id>']`, e liga o marcador `inicial_<id>`). Não há mais sorteio nem troca de inicial.

### Determinismo (servidor e aparelho chegam ao mesmo estado, bit a bit)

- O motor (`js/battle.js`) não usa `Math.sin/cos/atan2/exp/hypot/random`, cuja precisão varia entre navegadores (Chrome, Safari, Firefox).
  - No lugar, usa `dsin/dcos/datan2/dexp/dhypot` de `js/util.js`, feitas só com `+ - * /` e `Math.sqrt`, que o padrão IEEE 754 arredonda sempre igual.
  - A aleatoriedade visual (partículas) usa `vrand()`, separada da semente.
- O servidor simula com as mesmas opções do aparelho (inclusive a contagem de 1,6 s antes da luta); o visual não altera a simulação.
- Na revanche da docilização, o relógio volta ao instante em que a luta acabou.
- `battleChecksum()` resume o estado final (vida, posição, energia, tempo, vencedor) em bits exatos.
- Testes:
  - comparação servidor x aparelho em 40 lutas, nas revanches e em lutas em arenas desenhadas;
  - reprodução de todas as lutas vindas da API, na mão de vários jogadores.
- Combate estratégico (v0.11, revisto na v0.13), tudo dentro do motor e determinístico: funções pela build (`monsterRole`, a partir de `BUILD_ROLE`, traços e reforços; a função não dá atributos), esquiva só com fonte (`dodgeSources`, `agilityOf`), diferença de nível no dano (`LEVEL_GAP`/`levelGapMult`: desde a v0.19 universal, +10% por nível acima e −5% por nível abaixo, até 10, também nos comportamentos de chefe e nos danos ao longo do tempo; teto de 10 níveis entre o inimigo e o monstro mais fraco que luta, `LEVEL_CAP`/`levelCapIssue`, conferido no servidor em todo tipo de luta), Formação dobrada contra chefes (`FORMATION.bossMult`), formação e ressonância (`teamSynergy`), efeitos dos traços (`traitFx`, com afinidade), retornos decrescentes dos controles (`DR_TUNING`), esquiva com passo rápido, guarda, provocação, muralhas temporárias (objetos com `temp`, que não entram nas arenas desenhadas), ataques combinados (`COMBOS`), o Alfa (`ALPHA`) e a tática da IA (`TACTICS`). Os testes comparam servidor x aparelho com táticas e Alfas sorteados.
- O motor aceita até 6 lutadores por lado (Boss Global) e chefes com `boss: { hp, dmg, cc, mechanics, phases }` na montagem: vida multiplicada, dano extra, menos tempo atordoado e **comportamentos** (golpe carregado, onda, regeneração, carapaça, fúria; ver `bossMech`), com fases. Danos, curas e escudos "em % da vida" usam a vida de um monstro normal; o chefe recebe metade da cura; sem Fúria da Arena, e tempo esgotado = o chefe vence. As lutas normais (1 a 3 por lado) continuam idênticas bit a bit.
- **Falta testar no Safari do iPhone e no Firefox de verdade.**

## Conteúdo do mundo

Mapas, arenas, NPCs, diálogos, missões, itens de história, conquistas, chefes e o filtro de palavras são arquivos JSON em `conteudo/`. O formato e o passo a passo estão em [CONTEUDO.md](CONTEUDO.md).

`server/content.js` confere tudo ao ligar o servidor:
- tipos, limites e referências entre arquivos;
- portais com chegada livre;
- NPC numa célula livre e colocado uma vez só;
- nós de diálogo e missões existentes;
- objetos de arena fora da entrada das equipes;
- **alcance**: portais, NPCs e áreas de monstros alcançáveis a partir da chegada.

Com erro, o servidor não liga e diz exatamente o quê e onde. No modo dev, os editores gravam pelo servidor. Se o conteúdo ficar inválido, a gravação é desfeita e a lista de problemas volta para o editor; se ficar válido, o mundo recarrega ao vivo.

Para o aparelho só vai o **mapa público** (terrenos, objetos, saídas, NPCs com nome e aparência), **montado para cada jogador**: NPCs com `if` só aparecem para quem cumpre a condição e portais com `requires` vão marcados como fechados (a regra é uma só, `story.portalOpen`: sem requisito, requisito cumprido ou a conta de teste do administrador, `p.adminUnlock`; a seta das missões e da Caçada procura o caminho pela mesma regra, v0.49). Ficam no servidor:
- as áreas de monstros;
- os destinos dos portais e as condições (requisitos);
- as falas que ainda não apareceram;
- as condições e as missões futuras;
- os atributos do Boss Global e o Soberano dos outros jogadores (o aparelho recebe a aparência; o painel mostra o Soberano de quem pergunta).

## Segurança já implementada

- **Login e sessões.**
  - Desde a v0.40 só com a conta Google: o jogo não tem senha; o banco guarda só o identificador da conta Google (`google_sub`), sem e-mail, nome ou foto (escopo `openid`).
  - O login é todo no servidor (nada de script da Google nas páginas; a CSP continua `'self'`): `state` e PKCE presos ao navegador por cookie HttpOnly, o `id_token` vem direto da Google por HTTPS com o segredo do cliente (por isso a assinatura dele não é conferida, como a Google permite nesse caso) e emissor, `aud`, validade e `nonce` são conferidos; a sessão nunca passa pela URL (só um código de uso único e curto).
  - O login de teste (pelo nome de usuário, sem Google) só existe com `--dev` sem `--trust-proxy` e nos testes (opção que não vem de variável): em produção a rota responde "Rota desconhecida".
  - O convidado (v0.40) é uma conta sem login: só a sessão no aparelho leva a ela. Até vincular a conta Google, não compra, não fala com outros jogadores (chat, grupo, sussurro), não troca e não usa o Mercado (o servidor confere; o aparelho só mostra o convite). Isso fecha o caminho de voltar como convidado depois de um banimento para falar ou negociar, e o de perder compras com o aparelho. O vínculo usa um bilhete de uso único preso à conta (a ida à Google é uma navegação, sem o cabeçalho da sessão) e o código da volta só vale para essa conta; duas contas nunca se juntam.
  - Sessões com token aleatório de 256 bits; o banco guarda só o SHA-256 do token.
- **HTTP (v0.51, revisão de segurança).**
  - Os limites por IP (entrar, criar convidado, conexões do mundo, rotas públicas) usam, atrás do proxy, o IP que o proxy viu: o `X-Real-IP` (que a Railway põe) ou o último endereço do `X-Forwarded-For`. O primeiro endereço quem escreve é quem pede: até a v0.50, trocá-lo a cada pedido furava todos os limites. O `X-Forwarded-Host` e o `-Proto` também valem pelo último valor.
  - HSTS de um ano atrás do proxy HTTPS; JSON que não é objeto (`null`, lista, número) é recusado com 400 (antes, `null` dava erro 500 dentro das rotas); o 404 dos arquivos leva os cabeçalhos de segurança (CSP, `nosniff`, `X-Frame-Options`).
  - Os erros e avisos recentes do servidor ficam na memória (os últimos 200) para o painel da equipe; o servidor não escreve segredos no registro.
- **Comandos.**
  - Todo argumento é validado (tipos, faixas, listas); chaves `__proto__`/`constructor` não alcançam objetos internos (há teste).
  - Cada comando roda numa transação do banco; nada fica pela metade.
- **WebSocket.**
  - O token vai na primeira mensagem, e não na URL (não aparece em logs). Sem `hello` em 8 s, a conexão cai.
  - Desde a v0.51 a conexão só é aceita da página do próprio jogo: com o cabeçalho `Origin`, o endereço dele tem de ser o do pedido (um site de fora não abre conexões no navegador de quem o visita); sem `Origin` (programas), vale.
  - Convites (grupo, troca, duelo): um de cada tipo por vez para a mesma pessoa e até 12 seguidos em 30 s; o de grupo respeita o "Não perturbe" (v0.51).
  - Uma conexão por conta: entrar em outro aparelho derruba a anterior.
  - Mensagens de até 4 KB, só texto JSON; limite de mensagens por conexão (balde: 20/s, rajada de 40) e de conexões por IP.
  - Pedido de caminho no máximo a cada 80 ms (o que chega antes espera a vez e só o último roda, v0.33); caminho de até 90 passos e busca limitada.
  - Passos do analógico (v0.45): até 60 por envio, em até 40 trechos, direção e quantidade conferidas; o relógio do servidor corta o que passar do tempo de verdade (ninguém anda mais rápido do que pode, nem trocando entre o analógico e os caminhos) e paredes, água e portais são os do servidor.
  - Batimento (ping/pong) derruba conexões mortas.
  - A versão do aparelho precisa ser a do servidor: o mundo recusa outra (`bye version`) e, desde a v0.45, os comandos também (426, pelo cabeçalho `X-Game-Version`); o aparelho volta à tela inicial, que baixa a versão nova e recarrega antes de deixar jogar (`js/updater.js`).
- **Chat, sussurros e grupo.**
  - Até 140 caracteres, sem caracteres de controle ou invisíveis.
  - Até 5 mensagens a cada 10 s (somando mapa, grupo e sussurros) e sem repetir a mesma mensagem em seguida.
  - **Filtro de palavras** (`conteudo/filtro.json`): palavrões viram `***`, inclusive com maiúsculas, acentos, letras repetidas, plural e números no lugar de letras; palavras que só contêm um palavrão ("computador") não mudam. Nomes de personagem e de monstro com palavrão são recusados.
  - Silenciado não fala, não sussurra e não fala no grupo nem no Mundo. Quem bloqueou não recebe nada da pessoa bloqueada (nem as falas antigas que chegam ao entrar no mapa ou no jogo).
  - O **Mundo** (v0.50, todos os jogadores do jogo): além do limite de sempre, uma mensagem a cada 8 s por pessoa; as últimas 30 ficam só na memória do servidor (sem a conta de quem falou no que vai ao aparelho) e entram no contexto das denúncias.
  - Na tela, sempre como texto (nunca como HTML).
- **Social.**
  - Troca: conferida na oferta e **de novo na hora de trocar**, numa transação só; ninguém fica sem monstros; itens de história não são trocáveis; distância conferida no servidor; nenhum monstro 5 ou mais níveis acima do maior que quem entrega e quem recebe docilizou com poção (v0.46; a marca `caught` só nasce no servidor e sai do monstro que muda de dono).
  - Duelo: convite para qualquer jogador do mesmo mapa (bloqueio e "Não perturbe" conferidos no servidor); o teto de níveis é conferido nos dois sentidos no convite e de novo na luta; sem XP, sem prêmio e sem mudar a vida dos monstros. O placar fica no banco (tabela `duels`), fora do progresso que vai ao aparelho (que não vê ids de conta). A vitória vai para o chat de todos (`news`) quando a luta termina na tela, e enquanto ela passa os dois não duelam de novo (o chat não vira uma enxurrada).
  - Denúncia: no máximo uma por hora contra a mesma pessoa; o contexto (falas recentes da pessoa no canal, mapa) é juntado pelo servidor.
  - Convites (grupo, troca, duelo) expiram em 90 s.
- **Coliseu.** Oponentes escolhidos pelo servidor; limite por dia e por adversário; luta simulada no servidor; conta suspensa fora da lista.
- **Economia.**
  - Cristais e DNA só mudam no servidor; cada cristal que entra ou sai vai para o extrato (`ledger`) com o motivo.
  - Mercado: o que é oferecido sai do progresso na hora (não dá para vender a mesma coisa duas vezes); aceitar confere tudo de novo numa transação só; ninguém aceita a própria oferta; limites de ofertas abertas, de lote e de preço; Boss Global docilizado não é vendido nem trocado; a mesma trava de nível das trocas (v0.46) para quem vende e para quem compra um monstro.
  - Compras com dinheiro: **nada é entregue pelo que o aparelho diz**; o servidor confere cada token na Google Play; o mesmo token não entrega duas vezes nem para outra conta (a assinatura também: desde a v0.51 o dono é conferido de novo dentro da transação, e o mesmo comprovante mandado de várias contas ao mesmo tempo não liga a assinatura em todas); compra pendente não entrega; o pacote de uma compra por conta não é entregue duas vezes (v0.51); o estorno tira tudo o que a compra deu (desde a v0.51: cristais, o que os prêmios entregaram, o equipado, títulos, visuais e os prêmios premium já pegos; até a v0.50, só os cristais). Os selos da Loja (v0.47) saem do servidor, de regras e de compras de verdade (nada de selo escrito à mão nem de prazo inventado), e a promoção vale pela hora da compra que a Google informa. A chave da conta de serviço fica fora do repositório (arquivo ou variável de ambiente). Compras continuam registradas mesmo se a conta for apagada (registro financeiro, sem dono).
- **Moderação e conta.**
  - O "liberar tudo" da conta de teste (v0.47.1, `mod.unlockAll`): só administrador (cargo lido do banco), só na própria conta, com confirmação e registro no `mod_log`. Os monstros perfeitos dados ali (`m.admin`) não se trocam nem vão ao Mercado, para não chegarem aos jogadores; a história não é concluída (os portais abrem por `p.adminUnlock`). `ADMIN_USERS` pelo nome do personagem só vale para o personagem que já existe quando o servidor liga, e o registro do servidor diz qual conta virou administradora.
  - Cargos lidos do banco a cada comando da equipe; moderador não pune a equipe e suspende no máximo 7 dias; tudo vai para o registro (`mod_log`). Desde a v0.51, o moderador vê os registros e a ficha dos jogadores (sem o número do pedido das compras) e leva à vila; dar, gerar monstros, retirar, reembolsar e ver os erros do servidor são só do administrador. `ADMIN_USERS` pelo nome do personagem só vale enquanto não há administrador no banco.
  - Nomes (v0.51): só letras do alfabeto latino e os algarismos de 0 a 9 (letras de outros alfabetos imitavam nomes de outros jogadores e o preenchimento em branco deixava o nome vazio); as palavras da equipe não entram em nenhuma parte do nome; o chat tira o preenchimento em branco.
  - Conta suspensa: não entra, as sessões são apagadas, a conexão do mundo cai com o motivo.
  - Apagar a conta apaga tudo em cascata (personagem, progresso, correio, amigos, ranking); pelo jogo, só digitando o nome do personagem; pela web, só depois de entrar com a mesma conta Google e confirmar.
- **Mundo.**
  - Distância conferida no servidor para falar, comprar, fazer mutação e enfrentar monstros.
  - Opção de diálogo escondida não pode ser escolhida.
  - Presente de diálogo só uma vez por jogador.
  - Monstro em combate travado para quem tocou, com tempo limite.
- **Editor de conteúdo** (só com `--dev`):
  - só aceita pedidos deste computador, direto (sem proxy) e para `localhost` (contra "DNS rebinding");
  - nomes de arquivo só com `a-z0-9_`;
  - o conteúdo é conferido antes de valer.
- **Limites HTTP:** corpo de 64 KB; 30 inícios de login (e contas de convidado novas, bilhetes de vínculo e apagar conta) por IP a cada 10 min; 60 comandos por conta a cada 10 s.
- **Arquivos servidos:**
  - só de uma lista de permissão (`/`, `css/`, `js/`, `fonts/`, `icons/`, `privacidade.html`, `termos.html`, `excluir-conta.html` e `/.well-known/assetlinks.json`; `tools/` só no modo dev);
  - nunca são entregues: código do servidor, `conteudo/`, banco, `node_modules`, README e `.git` (há teste, inclusive com `..` codificado).
- **Cabeçalhos:** Content-Security-Policy (`script-src 'self'`), `nosniff`, `X-Frame-Options: DENY`, sem CORS.
- **Service worker:** não guarda o jogo; sem internet ele só mostra um aviso.

**Feito na v0.8 para produção:** cópia diária do banco (`data/backups`, rodízio de 7), filtro de palavras, moderação com registro, recuperação de conta por código, administração pelo terminal (`tools/admin.js`) e primeiro administrador por `ADMIN_USERS`.

**Para produção** (ainda não feito):
- HTTPS obrigatório com proxy reverso (Caddy, nginx, Render, Fly.io…) e `--trust-proxy`;
- guardar as cópias do banco também fora do servidor (outro disco ou nuvem);
- monitoramento de `/api/health`;
- limites de tentativa gravados fora da memória (hoje zeram ao reiniciar).

O `Dockerfile` já prepara a imagem: usuário sem privilégios, banco num volume e verificação de saúde. Na Railway (v0.39.1, `railway.json`, passo 1 do `PLAY_STORE.md`): o volume vai em `/app/data` e chega com dono root, então o contêiner começa como root só para passar a pasta ao usuário `node` e roda o servidor como `node` (`su-exec`); a imagem não usa `VOLUME` (a Railway recusa). O GitHub liga a imagem com um volume a cada mudança no servidor (`.github/workflows/servidor.yml`). O jogo fica em `www.beast-arena.com` (CNAME na HostGator; o domínio sem www redireciona).

## Roteiro MMO

Direção definida:
- os jogadores se veem e interagem nos mapas, como num MMO;
- as batalhas são de um jogador só, exceto batalhas especiais como os Bosses Globais (em grupo);
- monstros e bosses aparecem no mapa como no Wakfu.

Feito até a v0.11:
- mundo compartilhado em tempo real, canais, monstros visíveis por área com reaparecimento;
- personagem; NPCs, diálogos e missões; arenas desenhadas; editores;
- bolsa, drops, loja de compra e venda, bestiário, conquistas, títulos, recompensa diária, correio;
- amigos, bloqueio, denúncia, perfil, sussurro, grupo, troca e duelo amistoso;
- Coliseu (PvP assíncrono) com ranking e temporadas;
- chefes: Bosses Regionais (solo) e Bosses Globais (em grupo), com comportamentos que pedem estratégia;
- portais e NPCs que dependem da história;
- moderação, filtro de palavras, segurança da conta, cópias do banco;
- o mundo de verdade (v0.9): história com prólogo e 8 capítulos, missões secundárias, mapas definitivos (vila, 8 regiões e 4 covis), NPCs, arenas, conquistas, e os chefes calibrados por simulação;
- economia (v0.10): DNA e Laboratório, cristais, Loja de Cristais, Mercado de Jogadores, compras pela Google Play, recompensas rebalanceadas por simulação e tutorial;
- combate estratégico (v0.11): funções, formação, 16 traços com efeito, 102 habilidades, reações novas, ressonância, ataques combinados, esquiva visível, retornos decrescentes, selvagem Alfa, tática da IA por região e iniciais fixos entregues pelo tutorial; calibrado com `npm run sim-estrategia` e `npm run sim-chefes`; estabelecimentos por grupo, chefes andando, raridade;
- energia e compras (v0.12): energia para chefes e Coliseu, viagem rápida, cosméticos, Passe de Temporada e assinatura mensal conferida na Google Play.
- habilidades únicas por raça e energia nova (v0.17): cada raça com a sua versão de cada habilidade (`js/data/racial.js`), curas e escudos por categoria (alvo único x área, escudo temporário e maior que a cura), buffs e debuffs mais fortes (`STATUS_TUNING`), nome e efeito de cada habilidade visíveis na luta, energia no formato dos jogos chineses (240 por dia, recarga paga de preço crescente, missões diárias que dão mais 240) e o Soberano com as cores dele (uma das 6 variações da criatura, com um toque próprio, sorteadas no servidor), igual no mapa e na luta para cada jogador.
- raças, traços e visual (v0.18): cada raça com uma função primária e uma secundária (`RACE_FUNCS` em `js/data/families.js`; atributos, leques e versões das habilidades puxam para as duas), danos ao longo do tempo novos (Toxina fixa, veneno pela vida atual, Definhar e Colheita) e redução de dano fixa, efeitos em chefes vindos de qualquer monstro, o traço principal como cérebro da IA (`brain`/`brainOf` em `js/data/traits.js`; a tática da região é só a execução), estatísticas da luta (`f.stats`, fora do checksum) o visual de cada habilidade, reação e Ataque Combinado na tela (`js/skillfx.js`: o motor só avisa com os fx `skill`, `skillHit`, `reaction` e `combo`, fora do modo headless) e a demonstração de cada habilidade antes de escolher ou comprar (`js/abdemo.js`: mini-luta só no aparelho, sem servidor).
- construções da vila (v0.25): Casa de Cura, Laboratório e Empório viraram objetos com desenho próprio (`clinic`, `lab`, `shop`), as casas ganharam 4 estilos que não se repetem no mapa (`objectVariants`, compartilhado, igual no aparelho e nos testes) e os interiores ganharam piso, parede e móveis de cada um (terrenos `t` e `k`; `cabinet`, `tank`, `goods`). Só arte e conteúdo: os pés, os caminhos e os portais não mudaram.
- praça e coleta da vila (v0.26): a vila passou para 56×44 (os portais dos outros mapas acham a chegada pela `entrada` com nome, então foi só reconstruir; nos mapas mexidos no editor, só o destino do portal mudou); terrenos `o` (calçada portuguesa) e `r` (mosaico do sol, desenhado pela caixa de cada mancha de `r`, como as pontes) pintados pedra a pedra em `ground()` (`js/worldart.js`), com a beira em degradê desde a v0.26.1 (cada pedrinha decidida pela distância tremida até a borda: `plazaNear`/`stoneState`/`holeCol`); objetos `fountain`, `planter` (2 estilos por `objectVariants`), `bench` e `quarry` (a pedreira entra em `MINE_NEAR`); a legenda das plantas ganhou `"chao"` (o terreno embaixo de um símbolo) e `recursos.json` ganhou `areas` (retângulos por profissão, aplicados em `server/content.js` depois de `resourceCells`; o mundo só sorteia dentro deles).
- batida de asa (v0.27, só na tela): os voadores ganharam 6 quadros de voo (`fly0..fly5` em `js/sprites.js`, escolhidos pela fase da batida em `MonsterSprites.flapPose`) tirados de quadros-chave (`FLY_KEYS`/`flightPose` em `js/models.js`), com o corpo subindo, descendo e empinando no encaixe-raiz do modelo; as asas são articuladas (`Models.kit.wingArm`, `featherWing`, `membraneWing`: ossos de tamanho fixo girando no ombro, dobra em Z) nas aves, míticos, deus alado, chefes alados e montarias aladas. O construtor aceita elipsoides com eixos próprios (`o.axes`, as placas no plano da asa). Nada disso passa pelo motor nem pelo servidor.
- visual das raças e golpe com as mãos (v0.28, só na tela): quem tem mãos golpeia e conjura com elas (braço de dois ossos do kit, `ik2`/`handTarget`/`shoulderAt`/`casting`/`clawsAlong` em `js/models.js`); os modelos de deuses, aberrações, elementais, fantasmas, humanoides, a serpente, os caninos, os felinos e seis chefes foram redesenhados, e a Guardiã da Alvorada passou a voar (`flies`). Na v0.28.1 o Corpo de Serpente dos répteis passou a rastejar (`slithers`, os quadros de onda da Dama das Águas, também no mapa), o Espectro Serpente dos fantasmas virou a Noiva Fantasma (mesmas habilidades da parte), a Árvore Sagrada virou um ente e todos os elementais passaram a flutuar (`hovers`), andando numa onda no ar. Na v0.28.2 as Pernas de Pedra dos elementais viraram Raízes Elementais e o Pedestal dos deuses virou a Lótus Sagrada (o deus flutua nela), com as mesmas habilidades. Nada disso passa pelo motor nem pelo servidor.
- água, Barco de Madeira e o tutorial das profissões (v0.29): montarias que nadam ou voam andam na água funda (`s.water`/`map.water`), peixes nascem e passeiam só na água, a Dama das Águas mora no meio do Lago Cristalino (`water` em `bosses.json`), a missão `oficina_barco` ensina as profissões e dá o Barco de Madeira (modelo próprio em `js/models/mounts.js`, só desenhado na água), e o Rio (48x50) e o Pântano (62x34) cresceram (ver "Água" acima).
- XP pela diferença de nível (v0.24): cada inimigo vencido comparado ao monstro mais fraco que lutou (`levelXpMult`/`XP_LEVEL` em `js/data/items.js`, compartilhado): −20% por nível abaixo (5 ou mais abaixo: nada), inteira até 5 acima e −10% por nível depois disso. O servidor aplica em `reward` (`server/game.js`: selvagem, bando e treinador, inimigo por inimigo) e nos chefes (`server/bosses.js`: o mais fraco que cada jogador levou); a recompensa leva `xpLevel: { min, mult }` quando a XP veio menor, e a tela só avisa e explica (escolha da equipe, painel do chefe, resultado, cor do nível no mapa). Ouro, DNA e itens não mudam. Com o conteúdo de agora a XP acaba perto do 55; o `sim-ritmo` mede o teto e o 1→100 com a escada continuando acima do 50.
- progressão até o 50 (v0.23): as regiões viraram uma escada de níveis sem sobreposição (1–7, 8–13 ... 44–50; `BIOMES.levels` = faixa das áreas de cada mapa), Soberanos no topo de cada faixa, treinadores e Bosses Globais acompanhando; a história leva ao 50 e a curva de XP ganhou a parte de depois do conteúdo (`xpCurve.post`); conferido por `sim-economia`, `sim-ritmo` e `sim-chefes` e por testes de conteúdo.
- montarias e coleta (v0.22): cada sela traz uma criatura própria (`js/models/mounts.js`, só na tela; o mundo manda o id do modelo em `mt`), desenhada à parte do treinador e juntada pela profundidade de cada pixel (`Forge.render` com `depth`, `Mounts.compose`); passo em 6 quadros pela distância andada, nado (só o lombo de fora) e voo; golpes de coleta por profissão (`work.<ferramenta>.<fase>.<nível>` em `js/avatar.js`, desenhados por `js/worldview.js` com partículas, linha de pesca e sons); o bumerangue do Caçador no fim da vitória vem de `rewards.extract` (selvagens e chefes), que o servidor já decidiu.
- profissões (v0.20): 11 profissões do nível 1 ao 10; recursos nos mapas por canal (`conteudo/recursos.json`), coleta conferida no servidor com espera, energia e vagas por recurso; Caçador depois das vitórias; receitas aprendidas e fabricadas na bancada da Oficina (vila); joias, selas (montaria no mapa; algumas nadam) e skins; comidas com bônus fora do PvP; itens no Mercado (aba Itens, tabela `market_offers` com `item`, migração 6). Números em `npm run sim-profissoes`.
- ritmo de progressão (v0.21): monstro do 1 ao 100 em ~70 h de jogo de graça e ~35 h pagando, profissão do 1 ao 10 em ~100 h e ~50 h (`npm run sim-ritmo`). O Passe de Temporada premium e a assinatura dão +50% de XP cada (`PAID_XP`; no servidor, `progress.paidXp`/`progress.xpBonus`, que conferem o passe da temporada de agora por `season.sync` e a assinatura por `subActive`), nos monstros (vitórias e chefes; o resultado traz `xpBonus`) e nas profissões (`jobs.xpFor`). XP dividida mais suave (`ECONOMY.xpSplit`), curva mais longa depois da história (`xpCurve.late`), revanche contra treinador com metade da XP (`rematchXpMult`), XP de cada receita tirado do custo de coletar os ingredientes (`resCost`/`recipeXp`, guardado em `JOB_RECIPES[id].xp`), Caçador por `trapperXp` e energia de coleta só pela raridade.
- recompensas pelo nível (v0.36): ouro e DNA das lutas crescem com o nível do inimigo (`battleGold`/`battleDna`, polinômios de `levelPoly`), cristais numa vitória por uma chance que sobe com o nível (`winCrystals`, sorteada no servidor e no extrato com o motivo), achados melhores e mais raros pelo nível (`dropRates`: essências, elixir e reviver no lugar do tônico e, do 20 em diante, poções em `rewards.dropPotions`); missões com nível (`level` em `missoes.json`) e prêmio pelo nível (`questLevelRewards`: XP para cada monstro da equipe, ouro, DNA e cristais, somados ao que o conteúdo der; `story.questRewards`, que o Diário mostra); curva de XP em vitórias por nível (`xpCurve.wins`), calibrada pelas horas batalhando de cada faixa (1→20 ~2 h ... 90→100 ~30 h; `npm run sim-ritmo`); docilizar no máximo no 90 (`CAPTURE_MAX_LEVEL`/`capturedLevel`: acima disso vem no 90, com a XP zerada e os atributos do 90).
- nível e duelo (v0.19): diferença de nível universal (+10% por nível acima, −5% por nível abaixo, até 10) e teto das lutas (ninguém enfrenta inimigo mais de 10 níveis acima do seu monstro mais fraco), conferido no servidor em encontros, treinadores, chefes, Coliseu e duelos; duelo por convite para qualquer jogador do mapa, com placar entre os dois (tabela `duels`) e a vitória no chat de todos; "Não perturbe" (`social.dnd`).
- build livre e dificuldade nova (v0.13): função pela build, leques ampliados e escolha de habilidade no Laboratório (`lab.skill`, `lab.mutate` com `ability`, conferidos no servidor), esquiva especial, diferença de nível, e selvagens e chefes calibrados para as metas do projeto (`npm run sim-estrategia` e `npm run sim-chefes`).

- lançamento na Google Play (v0.39): app Android em `android/` (TWA do android-browser-helper com o módulo de cobrança 1.2.0, Play Billing Library 8; abre de preferência no Chrome, o único com a cobrança da Play dentro do app), compilado pelo GitHub Actions (`.github/workflows/android.yml`: APK de teste, AAB e APK assinados com a chave de upload dos segredos do repositório); pagamentos pendentes, confirmação com nova tentativa e avisos em tempo real (migração 7: `purchases.acked` e o índice por situação); o jogo sabe que está no app (`?origem=app`, `PWA.inApp`) e a página sem internet responde 200; termos de uso e páginas legais com o contato vindo do servidor; ficha da loja em `android/loja/`.
- Ranqueado, Coliseu novo e chat (v0.50): o **Ranqueado** (`server/ranked.js`, tabelas `ranked` e `ranked_log` da migração 11): fila e pareamento pela MMR, partidas ao vivo (6 às cegas, a revelação, 3 às cegas, rodadas simuladas aqui com as baixas e a troca de quem vence a rodada, até um lado ficar sem monstros), cópias no nível 100, prazos, desistência e ausência, MMR/PdL/colocação/proteção, temporadas com prêmio pelo correio; a tela em `js/ranked.js` e os emblemas em `js/rankart.js`. O **Coliseu** manda o que cada oponente vale e a faixa com o que falta (`offersView`, `standing`). O **chat**: o Mundo (`speak` com `ch: 'world'`, `WORLD_SLOW`, as últimas falas no `welcome`), a história do canal sem os bloqueados, a denúncia com as falas do Mundo e, na tela, `js/chat.js` (a janela com abas, o botão no mapa com as novas e cada canal guardado à parte em `World.chat`). A luta do Boss Global leva `group` (a tela desenha todos os treinadores do grupo), a Poção Soberana Garantida custa 1.000 cristais e a perfeição do chefe só aparece no resultado da vitória. O motor da luta não muda (as lutas do Ranqueado usam `mode: 'ranked'`, que não tem regra própria).
- Chat no canto e Ranqueado em aba (v0.50.1, só na tela; o servidor não muda): o botão do chat volta ao canto de baixo à direita e abre e fecha o chat com um toque (`Chat.toggle`); o chat é um painel dentro do mapa (`WorldView.chatHost`), na frente de tudo, que se ajusta à tela (em pé, deitado, computador, teclado aberto) e fecha com o X, tocando no mapa e com o "voltar" do celular; os Eventos ganham um botão na coluna da Loja e o menu do canto sai; "celular deitado" passa a ser `(max-height: 520px) and (min-aspect-ratio: 4/3)` (o teclado aberto deixava a página do celular em pé mais larga que alta); Coliseu e Ranqueado viram abas no cabeçalho das duas telas (`Screens.arenaHead`, `UI.screenHead` com `tabs`).
- caçada com área própria e fila no passo (v0.49.1): a Caçada aos Soberanos saiu do mapa do chefe para uma área própria (`mundo.json › cacada.map`, o Campo da Caçada: mapa `private` e `safe`, uma cópia por jogador ou grupo); `hunt.go` (botão "Ir para a Caçada" na aba Eventos, no painel e no Diário) guarda de onde o jogador veio (`p.huntBack`) e o teleporta, e `hunt.leave` ou o portal da área (`hooks.huntExit`) levam de volta; o chefe do dia mora lá como o chefe `cacada` do mundo (`huntBossState`: aparência de `hooks.huntBoss`, sem sala, troca à meia-noite UTC em `bossTick`) e o mapa vai com o bioma e a música da terra dele (`enterMap`); `hunt.fight` só luta dentro da área e o painel do chefe de sempre ficou só com a luta de sempre. Na tela, os avisos de chegada esperam a tela do mapa (`Game.arrived`) e as passadas da fila atrás do treinador ficam no ritmo de um monstro (`MONSTER_SPEED`), a pé ou montado. O motor da luta não muda.
- sombras, título no mapa, voo e pesca (v0.49): a sombra de cada monstro, chefe, treinador e montaria sai do próprio corpo (`js/shadows.js`, só na tela: `Forge.footprint` mede, célula a célula do chão, a altura do corpo por cima; a sombra é projetada para cada vista em 3 tons de pixel art e escurece por multiplicação, quem voa ou flutua tem a sombra mais clara; feita fora do laço, pela fila `Shadows.pump`, com uma elipse no lugar enquanto não fica pronta; no nocaute, a sombra do corpo caído); o título escolhido aparece embaixo do nome do jogador no mapa para todos (o `+` já levava `title`, mandado de novo por `refreshCharacter` a cada `char.title`); toda sela que voa fica no ar, parada ou andando (`Mounts.flaps`/`hoverPose`; `WorldView.airborne`), o Dragão Celeste e o Peixe-Voador passaram a voar (`fly`, além de nadar) e a ilha (mapa `challenge`, privado) deixa voar (`buildFlyGrid`); a pesca do festival ficou no meio-termo (`FISH_GAME`: barra 150 + 3 por nível, medida 0,3, +0,0035; `npm run sim-pesca` com pilotos que reagem como pessoas no celular); a seta da Caçada aos Soberanos (e das missões) procura o caminho pelos portais abertos pela mesma regra do mapa (`story.portalOpen`, que considera `p.adminUnlock`) e o "Seguir a seta" leva ao mapa já seguindo (`Game.follow`); as lutas travadas perderam o aviso "Luta épica". O motor da luta não muda.
- passo de quatro patas e título à mão (v0.48): os quadrúpedes (famílias, Centauro e 7 chefes) andam num ciclo de 8 quadros (`step0..step7`, `pose.walkPh`) com pernas de três ossos, a pata parada no chão no apoio e o corpo junto (`gaitState`, `bodyMotion`, `legChain`, `drawLeg` no kit de `js/models.js`; `Models.quad`, `Models.stepLength`, `Models.footfall`; `MonsterSprites.stepPose`); a tela avança a fase pela distância andada; as montarias de quatro patas ganharam pernas de três ossos (`leg3`); a troca de título ficou a um toque (`Screens.titlePicker`, pelo cartão do jogador no Menu, no Social e nas Conquistas e tocando no próprio personagem no mapa). Só na tela: o servidor e o motor da luta não mudam.
- correção da lista de Eventos (v0.47.2): o "sub is not defined" de quem tinha a Caçada aos Soberanos na lista (a explicação dela agora fica no "?" do cabeçalho) e a conferência de nomes soltos no código da tela (`tools/nomes-soltos.js`, rodada por `tools/test.js`: todo nome usado pelos scripts do `index.html` existe num deles ou no navegador).
- conta de teste do administrador (v0.47.1): `mod.unlockAll` (moedas, todos os itens e poções, títulos, visuais, profissões no 10 com as receitas, o passe premium, um monstro SS nível 90 de cada raça e os mapas abertos por `p.adminUnlock`, sem concluir a história), `ADMIN_USERS` pelo nome do personagem, a tela inicial sem a frase de baixo do logotipo, "Ocultar os monstros de outros jogadores" ligado por padrão e a barra de cima que cabe em 320 px com valores altos.
- loja à vista (v0.47): a Loja (`Screens.store`, `js/store.js`) com botão no mapa e as ofertas do momento no canto (`featured` de `store.products`), a janela de cada oferta (`Screens.offer`), selos calculados no servidor (bônus, melhor preço, % de valor, "Mais comprado" por `db.salesSince`, prazos), promoção com data em `loja.json` entregue pela hora da compra na Google Play, arte de cada pacote (`pack:<id>` em `js/itemicons.js`); e a fila de monstros mais junta (`FO_GAP`).
- o tutorial de todas as mecânicas (v0.44): os Primeiros passos com o Empório e a lição do Laboratório (`lab_tutorial`, da Cientista Nadia), o Barco de Madeira logo no começo do capítulo 2, etapas "faça" (`do`, contadas no servidor depois do comando que deu certo: `QUEST_ACTS`), o efeito de diálogo `dna`, uma dica para cada sistema na primeira vez que ele aparece e as contas salvas convertidas (`STATE_VERSION` 4).
- traços de batalha e Laboratório novo (v0.43): 1 traço natural e 2 de batalha por monstro (13 aprendidos pelos feitos nas lutas, `BATTLE_TRAITS`/`DEED_KEYS` em `js/data/traits.js`, mais os vínculos de par), trancar e trocar no Laboratório (`lab.btrait`, `trait.lock`; `fitTraits`, `recordDeeds`, `learnFromDeeds` e `autoEquip` em `server/progress.js`), contas salvas convertidas (`STATE_VERSION` 3: o segundo traço de personalidade sai e os vínculos viram traços em uso) e o Laboratório com um cartão por parte, a ficha de cada habilidade a um toque e as escolhas em janelas.

### Próxima fase
- Publicar numa faixa de teste da Google Play ([PLAY_STORE.md](PLAY_STORE.md)), testar as compras com contas de teste (inclusive as pendentes) e fazer o teste fechado.
- Testar a história, os chefes e a economia com gente de verdade e ajustar os números (níveis, prêmios, chefes, custos em DNA e preços em cristais).
- Personagem: mais opções de visual (e roupas ganhas no jogo).
- Mais conteúdo depois da história: novos covis, eventos, missões diárias.

### Depois
1. **PvP ao vivo** (os dois online, luta simulada no servidor e reproduzida nos dois aparelhos) e proteção contra contas múltiplas (hoje: oponente escolhido pelo servidor e limite por adversário).
2. **Chefes com horário/evento** (as fases e os comportamentos já existem).
3. **Ecossistema estilo Wakfu (opcional).** A população de uma família cai quando os jogadores caçam demais e pode ser reintroduzida. O formato das áreas já tem população e famílias por área.
4. **Infraestrutura para muitos jogadores:**
   - PostgreSQL no lugar do SQLite (as funções de `server/db.js` ficam iguais);
   - simulação das lutas em *worker threads* (na v0.14, medianas no nível 20–30: ~40–55 ms para 3 contra 1, ~80 ms contra um bando de 6 e ~110 ms para 6 contra 6; as lutas longas chegam a ~200 ms);
   - área de interesse (cada jogador recebe só o que está perto) em mapas grandes;
   - Redis para presença, grupos e mensagens entre servidores; métricas e logs.

### Decisões tomadas nesta versão (revisem!)
1. **Mapas em vista de cima (3/4)**, como as arenas, em grade de células de 16 px, e não isométricos como no Wakfu. O formato lógico (grade, objetos, portais) não depende da projeção.
2. **No celular, anda-se tocando no destino**, com caminho em 8 direções. No computador, setas/WASD também funcionam.
3. **Cada monstro do mapa é 1 selvagem** (um Alfa) **ou um bando** (v0.14: 3 a 6 da mesma família com um líder, um em cada quatro, ajustável por área). No mapa o bando é um só (o líder com 2 companheiros agrupados), para não poluir.
4. **Monstros do mapa ficam na memória**: ao reiniciar o servidor, as áreas são povoadas de novo.
5. **Loja, laboratório e cura são NPCs.** É preciso ir até eles, e **Voltar à vila** leva até eles de qualquer lugar. Desde a v0.11 eles atendem dentro de **estabelecimentos** (mapas `private`): cada grupo (ou jogador sem grupo) tem a sua cópia, então a distância até o NPC é clara e a multidão da vila fica do lado de fora. Guildas ainda não existem; quando existirem, podem entrar na mesma regra.

6. **Chefes**: Boss Regional solo (o Soberano sorteado de cada jogador, até 3 monstros); Boss Global só em grupo, fixo, 6 monstros divididos entre os jogadores; cada vencedor recebe a recompensa inteira (não é dividida); docilizar só com poção especial, uma tentativa por vitória.
7. **PvP assíncrono** contra a equipe de defesa, com temporadas de 28 dias; os dois lados lutam de vida cheia e a vida real não muda.
8. **Troca** de monstros, ouro, poções e itens entre jogadores perto um do outro, com dupla confirmação; itens de história não são trocáveis.
9. **Recuperação de conta por código** (sem e-mail por enquanto).
10. **Cristais são a moeda especial que acelera**: bônus, atalhos, poções especiais e visual; não compram força direta. Vêm do jogo (conquistas, história, chefes, diária, Coliseu) e de pacotes pagos.
11. **Mercado só por cristais**, com preços dos jogadores, taxa de 5% para quem recebe cristais (também nas trocas) e acesso depois do prólogo.
12. **DNA com custos fixos** no Laboratório (não sobem com o nível do monstro) e metade devolvida ao libertar.
13. **Estratégia acima de números** (v0.11): uma equipe planejada (tanque + suporte + dano, traços que combinam com a função, elementos que reagem) deve vencer uma sem plano com 10 níveis a mais; a dificuldade das regiões avançadas cresce pela tática da IA e pelos comportamentos do Alfa, não só por vida e dano.
14. **Selvagem Alfa**: cada selvagem vale por 3 monstros de jogador (e dá o dobro de recompensa); os iniciais são fixos e iguais para todos, para que ninguém comece em desvantagem.
15. **Energia** (v0.12) limita só as atividades especiais (chefes, Coliseu, eventos futuros); o jogo normal nunca gasta. Substituiu as entradas diárias do Coliseu. Pagar dá mais energia, mas não dá força.
16. **Compras novas** (v0.12): Passe de Temporada (grátis e premium), assinatura mensal (energia, viagem grátis, cristais na diária, nome exclusivo), cosméticos (só aparência) e viagem rápida. Nada disso compra vitória.
17. **Build livre** (v0.13): o corpo sugere, a build decide. A função sai das habilidades escolhidas (nos leques das partes), dos traços e dos reforços, e não dá atributos: um monstro de corpo de tanque pode virar suporte ou atacante. Esquivar é especial (biologia, traço ou habilidade, e a velocidade pesa).
18. **Metas de dificuldade** (v0.13), com 10 níveis abaixo / no mesmo nível / 10 acima: selvagens ~60/75/95% sem plano e ~75/95/99% planejado; chefes ~1/5/15% sem plano e ~50/75/99% planejado. Contra chefes o planejamento decide (Formação dobrada, comportamentos que só a resposta certa vence); contra selvagens, o nível pesa mais.
19. **Cenário vivo** (v0.14): habilidades de área deixam o chão com o efeito do elemento, os chãos reagem entre si e com o mapa, e os objetos do cenário têm comportamento (seguram tiros, quebram em áreas, explodem em cadeia, desabam). As áreas deixadas por objetos valem para os dois lados; as de habilidade, só contra o inimigo de quem usou.
20. **Bandos com a mesma dificuldade do Alfa** (v0.14): é outro jeito de lutar (área, controle em grupo, proteger os aliados, derrubar o líder), não outro nível de desafio; rendem o mesmo que um Alfa.
21. **Energia dos jogos chineses** (v0.17): um dia inteiro de energia por dia (+1 a cada 6 min até 240), recarga paga com preço que sobe a cada compra no dia (volta ao começo à meia-noite UTC) e missões diárias que dão o dobro da energia base; atividades especiais baratas (Soberano 15, Boss Global 25, Coliseu 5).
22. **Nenhuma habilidade igual entre raças** (v0.17): cada raça tem a sua versão (nome e biologia próprios: números, escala ou um detalhe); a função-chave e a função da build continuam as da base, para que montar a equipe siga as mesmas regras.
23. **Cura x escudo** (v0.17): a cura de alvo único é a maior cura; em vários alvos, cada um recebe menos (mas não a metade); o escudo de alvo único é quase o dobro de uma cura e some em alguns segundos; o escudo em área é menor. Curar resolve o dano que já veio; o escudo prepara para o que vem.
24. **Duas funções por raça** (v0.18): cada raça tem uma função primária e uma secundária (o Humanoide é versátil); as forças contra os chefes saem dos leques e o que falta é fraqueza, então a Formação pede raças que se completam.
25. **Todo monstro aplica efeitos nos chefes** (v0.18): a função-chave deixou de ser exigida para o efeito pegar; fora do golpe carregado o chefe continua resistindo a controle. Os chefes não foram recalibrados: os traços ditando a IA deixam a equipe bem montada ainda mais decisiva.
26. **O traço principal é o cérebro do monstro** (v0.18): ele decide o jeito de lutar (alvo, energia, interrupções, fuga, proteção) e o segundo vale metade; a tática da região é só a qualidade da execução. Desde a v0.43 o monstro tem um só traço de personalidade, o natural (o segundo saiu).
27. **Na luta, só o visual da habilidade** (v0.18): nada de nome sobre quem usa; cada habilidade tem um desenho próprio pelo tipo e pelo elemento, e as estatísticas da luta mostram quem fez o quê.
28. **Nível pesa igual em toda luta** (v0.19): +10% de dano por nível acima e −5% por nível abaixo, até 10 níveis, para os dois lados e em todo tipo de luta; ninguém enfrenta inimigo mais de 10 níveis acima do seu monstro mais fraco.
29. **Profissões** (v0.20): receita aprendida vale para sempre; cada recurso aceita um número de jogadores *diferentes* pela raridade (5/4/3/2/1) e cada um coleta uma vez; recurso que ninguém termina vence em 8 a 12 min; o Caçador extrai de graça (sem energia), de cada monstro vencido, inclusive de chefes; a Oficina vende só as ferramentas de nível 1 e as receitas comuns (as raras e as obras-primas caem de monstros e chefes); joias, selas e skins equipam sem nível; a docilidade das joias vale só para selvagens; comida dura algumas lutas, uma de cada vez; montarias que nadam são a "área especial" das selas (água funda, com peixes mais raros); pesca também na lava do vulcão; coletar gasta energia (a única atividade comum que gasta).
30. **Traços: 1 natural e 2 de batalha** (v0.43, pedido do dono do jogo): o natural é o de personalidade (o cérebro) e só muda no Laboratório; os de batalha se aprendem lutando (o servidor soma os feitos de cada monstro a partir das estatísticas da luta que ele mesmo simulou, `progress.recordDeeds`; nada vem do aparelho), entram sozinhos num espaço livre ou no lugar do mais antigo destrancado e nunca voltam sozinhos; o jogador tranca qualquer um (de graça) e escolhe no Laboratório, com DNA, qual aprendido usar. Nada no Laboratório é sorteado (o DNA também vem do Pacote Inicial, pago). Os vínculos (Companheiros e Apaixonados) viraram traços de batalha de par.

### Decisões ainda em aberto
1. Chefes: horário fixo/evento para os globais, e se a recompensa deve depender do dano de cada um.
2. PvP ao vivo: entra? O ranking separa por faixa de nível?
3. Contas: desde a v0.40 o login é com a conta Google ou como convidado, até vincular (decisões do dono do jogo). Falta decidir se entra o login com a Apple (para quem joga no iPhone pelo navegador).
4. Ecossistema do Wakfu (população que cai com a caça): entra ou não?
5. Economia: a taxa de 5% basta para frear o comércio de ouro e cristais por dinheiro fora do jogo, ou precisa de limite diário no Mercado?
6. Cristais grátis depois da história: hoje vêm pouco (diária ~20 por semana e Coliseu); o resto vem do Mercado. É o ritmo certo?
7. **Diferença de nível (v0.19) x metas antigas de "10 níveis abaixo":** com +10%/−5% por nível, 10 níveis de diferença decidem a luta e as metas antigas de "10 níveis abaixo" (selvagens ~60%/75%, chefes ~1%/50%) ficaram fora de alcance (medido: selvagens 9,5%/18%, chefes 0,3%/14,2%, sem plano/planejada). Opções: manter a regra e trocar essas metas; suavizar os percentuais (ex.: +5%/−3%); ou recalibrar selvagens e chefes. Esperando a decisão.
8. **Profissões:** receitas por missões e eventos (ainda não existem); recursos escassos no fim (madeira e peixe de nível 9–10 aparecem em poucos mapas); se a energia da coleta deve ter um teto diário separado; e se as ferramentas devem gastar com o uso (hoje duram para sempre).
