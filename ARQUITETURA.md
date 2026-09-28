# Beast Arena — arquitetura online (v0.7) e roteiro MMO

O Beast Arena é um jogo **online com servidor autoritativo**. Ele nunca roda sem internet.

O **servidor** controla o mundo e guarda o progresso:
- onde cada jogador está e os caminhos que ele faz;
- os monstros dos mapas;
- as conversas e as missões;
- cada luta, a docilização e as recompensas.

O **aparelho** do jogador só **mostra** o que o servidor decidiu e **pede** ações.

Assim, um cliente adulterado não consegue se teletransportar, pegar o monstro de outro jogador, pular uma etapa de missão nem ganhar ouro, monstros ou vitórias. O jogo fica justo para todos, o que é a base para PvP e ranking.

## O que roda onde

| Assunto | Servidor (decide e grava) | Aparelho (mostra e pede) |
|---|---|---|
| Contas e personagem | cadastro, login, sessões (token), senhas com scrypt; nome do personagem único (sem diferenciar acento/maiúscula) e aparência dentro das opções | guarda só o token; desenha o personagem a partir da aparência |
| Mundo | mapas, canais (cópias de cada mapa com lotação), **posição de cada jogador**, caminhos (A*), portais, chat e emotes | pede "quero ir para x,y" e anima o caminho que o servidor mandou |
| Monstros no mapa | população por área, passeio, reaparecimento, trava "em combate" para quem tocou | mostra; tocar num monstro vira um pedido de encontro |
| NPCs e história | quem está perto de quem, qual fala mostrar, condições das opções, efeitos (presentes, missões, cura, teleporte, desafio), progresso das missões | mostra a fala atual e as opções válidas; envia "escolhi a opção i" |
| Batalhas | escolhe a semente e a arena, **simula a luta inteira**, aplica vida/nocaute, XP, ouro e vínculos, grava tudo | **reproduz** a mesma luta (mesmo motor e semente) e confere a impressão digital |
| Docilização | sorteia o resultado da poção; se o monstro recusar, simula a revanche | anima a poção e reproduz a revanche |
| Loja, mutação, cura | valida posse, ouro, limites **e a distância até o NPC** (Vendedor, Cientista, Curandeira) e aplica | envia o pedido e mostra o estado novo |
| Arena de Testes e editores | só no modo `--dev`; editores só pelo próprio computador | ferramentas de balanceamento e de criação do mundo |

Arquivos:

```
server/index.js    HTTP: arquivos do jogo (lista de permissão), API, editor de conteúdo (dev), saúde, desligamento gracioso
server/world.js    mundo em tempo real (WebSocket /ws): canais, movimento, monstros do mapa, portais, chat
server/game.js     regras autoritativas: todos os comandos do jogo
server/story.js    diálogos, marcadores da história e missões
server/content.js  carrega e confere conteudo/ (mapas, arenas, NPCs, diálogos, missões)
server/path.js     caminhos (A*, 8 direções, sem cortar quina)
server/auth.js     contas e sessões
server/db.js       banco SQLite (node:sqlite) com migrações (PRAGMA user_version)
server/shared.js   carrega os MESMOS arquivos de regras do jogo que o aparelho usa
js/net.js          cliente da API (comandos, pedido e resposta)
js/world.js        cliente do mundo (WebSocket) e espelho do mapa
```

## Dois canais de comunicação

- **HTTP `/api/cmd`** (pedido e resposta, dentro de uma transação do banco): tudo que muda o progresso. Exemplos: `battle.start`, `npc.talk`, `npc.choose`, `shop.buy`, `lab.mutate`, `world.recall`, `char.create`.
- **WebSocket `/ws`** (tempo real): o que acontece no mapa.
  - O aparelho envia:
    - `hello` (token e versão), `go {x, y}`, `engage {id}`;
    - `say {text}`, `emote {e}`, `channel {n}`, `idle`, `ping`.
  - O servidor envia:
    - `welcome` e `map` (mapa público, jogadores, monstros, chat recente);
    - chegadas e saídas de jogadores (`+`/`-`) e caminhos (`mv`);
    - estado "em combate" (`st`);
    - monstros: surgiu, sumiu, andou, estado (`m+`, `m-`, `mmv`, `mst`);
    - `say`, `emo`, `enc` (encontro criado), `note` (avisos de missão), `err` e `bye` (saída com motivo).

Os comandos HTTP consultam o mundo, por exemplo para conferir a distância até um NPC ou se o monstro do encontro ainda está travado para quem pediu. O mundo, por sua vez, chama o jogo: quando o jogador chega perto do monstro, `game.engage` cria o encontro numa transação.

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
- **Falta testar no Safari do iPhone e no Firefox de verdade.**

## Conteúdo do mundo

Mapas, arenas, NPCs, diálogos e missões são arquivos JSON em `conteudo/`. O formato e o passo a passo estão em [CONTEUDO.md](CONTEUDO.md).

`server/content.js` confere tudo ao ligar o servidor:
- tipos, limites e referências entre arquivos;
- portais com chegada livre;
- NPC numa célula livre e colocado uma vez só;
- nós de diálogo e missões existentes;
- objetos de arena fora da entrada das equipes;
- **alcance**: portais, NPCs e áreas de monstros alcançáveis a partir da chegada.

Com erro, o servidor não liga e diz exatamente o quê e onde. No modo dev, os editores gravam pelo servidor. Se o conteúdo ficar inválido, a gravação é desfeita e a lista de problemas volta para o editor; se ficar válido, o mundo recarrega ao vivo.

Para o aparelho só vai o **mapa público** (terrenos, objetos, saídas, NPCs com nome e aparência). Ficam no servidor:
- as áreas de monstros;
- os destinos dos portais;
- as falas que ainda não apareceram;
- as condições e as missões futuras.

## Segurança já implementada

- **Senhas e sessões.**
  - Senhas com scrypt e sal; login com tempo constante (usuário inexistente leva o mesmo tempo).
  - Sessões com token aleatório de 256 bits; o banco guarda só o SHA-256 do token.
- **Comandos.**
  - Todo argumento é validado (tipos, faixas, listas); chaves `__proto__`/`constructor` não alcançam objetos internos (há teste).
  - Cada comando roda numa transação do banco; nada fica pela metade.
- **WebSocket.**
  - O token vai na primeira mensagem, e não na URL (não aparece em logs). Sem `hello` em 8 s, a conexão cai.
  - Uma conexão por conta: entrar em outro aparelho derruba a anterior.
  - Mensagens de até 4 KB, só texto JSON; limite de mensagens por conexão (balde: 20/s, rajada de 40) e de conexões por IP.
  - Pedido de caminho no máximo a cada 80 ms; caminho de até 90 passos e busca limitada.
  - Batimento (ping/pong) derruba conexões mortas.
  - A versão do aparelho precisa ser a do servidor (senão ele recarrega).
- **Chat.**
  - Até 140 caracteres, sem caracteres de controle ou invisíveis.
  - Até 5 mensagens a cada 10 s e sem repetir a mesma mensagem em seguida.
  - Na tela, sempre como texto (nunca como HTML).
- **Mundo.**
  - Distância conferida no servidor para falar, comprar, fazer mutação e enfrentar monstros.
  - Opção de diálogo escondida não pode ser escolhida.
  - Presente de diálogo só uma vez por jogador.
  - Monstro em combate travado para quem tocou, com tempo limite.
- **Editor de conteúdo** (só com `--dev`):
  - só aceita pedidos deste computador, direto (sem proxy) e para `localhost` (contra "DNS rebinding");
  - nomes de arquivo só com `a-z0-9_`;
  - o conteúdo é conferido antes de valer.
- **Limites HTTP:** corpo de 64 KB; 30 tentativas de login/cadastro por IP a cada 10 min; 60 comandos por conta a cada 10 s.
- **Arquivos servidos:**
  - só de uma lista de permissão (`/`, `css/`, `js/`, `fonts/`, `icons/`; `tools/` só no modo dev);
  - nunca são entregues: código do servidor, `conteudo/`, banco, `node_modules`, README e `.git` (há teste, inclusive com `..` codificado).
- **Cabeçalhos:** Content-Security-Policy (`script-src 'self'`), `nosniff`, `X-Frame-Options: DENY`, sem CORS.
- **Service worker:** não guarda o jogo; sem internet ele só mostra um aviso.

**Para produção** (ainda não feito):
- HTTPS obrigatório com proxy reverso (Caddy, nginx, Render, Fly.io…) e `--trust-proxy`;
- backup do volume `data/`;
- monitoramento de `/api/health`;
- recuperação de senha por e-mail;
- filtro de nomes e de palavras no chat;
- ferramentas de moderação (silenciar, banir).

O `Dockerfile` já prepara a imagem: usuário sem privilégios, banco num volume e verificação de saúde.

## Roteiro MMO

Direção definida:
- os jogadores se veem e interagem nos mapas, como num MMO;
- as batalhas são de um jogador só, exceto batalhas especiais como os Bosses Regionais;
- monstros e bosses aparecem no mapa como no Wakfu.

Feito até a v0.7:
- mundo compartilhado em tempo real;
- canais;
- monstros visíveis por área com reaparecimento;
- personagem;
- NPCs, diálogos e missões;
- arenas desenhadas;
- editores.

### Próxima fase: criar o mundo (conteúdo)
- Mapas definitivos das regiões e da vila, com as arenas de cada lugar.
- Personagem: mais opções de visual (e roupas ganhas no jogo).
- NPCs e história: capítulos da história principal (missões `main`), missões secundárias, marcadores e desbloqueio de regiões por história. As condições (`if`) já permitem, por exemplo, liberar um portal via diálogo de um guarda.

### Depois
1. **Bosses Regionais (vários jogadores).**
   - Área de spawn especial com horário ou condição.
   - Jogadores próximos entram juntos (cada um com 1 a 3 monstros) contra um boss com mais vida e fases.
   - O servidor simula uma luta e todos reproduzem; recompensa por participação.
   - O motor precisa de posições de entrada para mais de 3 lutadores por lado e de escala de vida/fases do boss.
2. **Interação entre jogadores:**
   - amigos e grupos;
   - troca de monstros com confirmação dupla feita no servidor;
   - moderação do chat.
3. **PvP e ranking:**
   - PvP assíncrono (contra a "equipe de defesa" de outro jogador) e/ou ao vivo (luta simulada no servidor e reproduzida nos dois aparelhos);
   - ranking Elo/Glicko com temporadas;
   - proteção contra conluio e contas múltiplas.
4. **Ecossistema estilo Wakfu (opcional).** A população de uma família cai quando os jogadores caçam demais e pode ser reintroduzida. O formato das áreas já tem população e famílias por área.
5. **Infraestrutura para muitos jogadores:**
   - PostgreSQL no lugar do SQLite (as funções de `server/db.js` ficam iguais);
   - simulação das lutas em *worker threads* (hoje cada luta ocupa o processo por ~20–30 ms);
   - área de interesse (cada jogador recebe só o que está perto) em mapas grandes;
   - Redis para presença e mensagens entre servidores; métricas, logs e backups automáticos.

### Decisões tomadas nesta versão (revisem!)
1. **Mapas em vista de cima (3/4)**, como as arenas, em grade de células de 16 px, e não isométricos como no Wakfu. O formato lógico (grade, objetos, portais) não depende da projeção.
2. **No celular, anda-se tocando no destino**, com caminho em 8 direções. No computador, setas/WASD também funcionam.
3. **Cada monstro do mapa é 1 selvagem**, como diz o documento. O formato das áreas permite grupos no futuro.
4. **Monstros do mapa ficam na memória**: ao reiniciar o servidor, as áreas são povoadas de novo.
5. **Loja, laboratório e cura são NPCs.** É preciso ir até eles, e **Voltar à vila** leva até eles de qualquer lugar.

### Decisões ainda em aberto
1. Bosses Regionais: quantos jogadores por luta, como aparecem (horário fixo? evento?) e como dividem as recompensas.
2. PvP: assíncrono, ao vivo ou os dois? O ranking é por temporada?
3. Contas: só usuário e senha, ou também login com Google/Apple? E recuperação de senha por e-mail?
4. Ecossistema do Wakfu (população que cai com a caça): entra ou não?
