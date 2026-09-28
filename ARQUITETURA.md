# Beast Arena — arquitetura online (v0.6) e roteiro MMO

O Beast Arena é um jogo **online com servidor autoritativo**. Ele nunca roda sem internet: o servidor gera os monstros, decide cada luta, a docilização e as recompensas, e guarda o progresso. O aparelho do jogador só **mostra** o que o servidor decidiu e **pede** ações. Assim um cliente adulterado não consegue dar ouro, monstros ou vitórias a ninguém, e o jogo é justo para todos (base para PvP e ranking).

## O que roda onde

| Assunto | Servidor (decide e grava) | Aparelho (mostra e pede) |
|---|---|---|
| Contas | cadastro, login, sessões (token), senhas com scrypt | guarda só o token da sessão |
| Monstros | gera todos (inicial, selvagens, treinadores, vitrine da tela inicial) com sorteio criptográfico | desenha a partir dos dados recebidos |
| Encontros | sorteia o selvagem e guarda o encontro pendente | mostra o encontro e escolhe quem luta |
| Batalhas | escolhe a semente, **simula a luta inteira**, aplica vida/nocaute, XP, ouro, vínculos e grava a batalha | **reproduz** a mesma luta (mesmo motor e semente) e confere a impressão digital |
| Docilização | sorteia o resultado da poção; se o monstro recusar, simula a revanche | anima a poção e reproduz a revanche |
| Loja, mutação, equipe, cura | valida (posse, ouro, limites) e aplica | envia o pedido e mostra o estado novo |
| Arena de Testes | só no modo `--dev`: gera equipes e simula no servidor | ferramenta de balanceamento |

Arquivos:

```
server/index.js    servidor HTTP: arquivos do jogo (lista de permissão), API, segurança, limites
server/game.js     regras autoritativas: todos os comandos do jogo
server/auth.js     contas e sessões
server/db.js       banco SQLite (node:sqlite): contas, sessões, jogadores, batalhas
server/shared.js   carrega os MESMOS arquivos de regras do jogo que o aparelho usa
js/net.js          cliente da API (o aparelho só conversa com o servidor por aqui)
```

## Como uma batalha acontece

```
aparelho                                   servidor
--------                                   --------
"lutar com [A, B] contra o encontro E"  ->  confere: A e B são seus, estão na equipe, não estão nocauteados;
                                            E existe e é seu (e é consumido)
                                            sorteia a semente (crypto) e monta a luta
                                            SIMULA a luta inteira com o motor js/battle.js
                                            aplica vida/nocaute, XP, ouro, vínculos; grava tudo
                                         <- montagem + semente + resultado + impressão digital
reproduz a luta na tela (mesmo motor,
mesma semente, mesmas opções)
no fim confere a impressão digital
(se divergir, vale o resultado do servidor)
```

O aparelho recebe a semente e poderia calcular o resultado antes de a animação acabar — não importa: o resultado já foi decidido e gravado antes da resposta sair do servidor. Alterar a montagem no aparelho só muda o que ele desenha (há teste para isso).

### Determinismo (servidor e aparelho chegam ao mesmo estado, bit a bit)

- O motor (`js/battle.js`) não usa `Math.sin/cos/atan2/exp/hypot/random`, cuja precisão varia entre navegadores (Chrome, Safari, Firefox). Usa `dsin/dcos/datan2/dexp/dhypot` de `js/util.js`, feitas só com `+ - * /` e `Math.sqrt`, que o padrão IEEE 754 arredonda sempre igual. Aleatoriedade visual (partículas) usa `vrand()`, separada da semente.
- O servidor simula com as mesmas opções do aparelho (inclusive a contagem de 1,6 s antes da luta); o visual não altera a simulação.
- Na revanche da docilização, o relógio volta ao instante em que a luta acabou (o aparelho fica parado na animação da poção).
- `battleChecksum()` resume o estado final (vida, posição, energia, tempo, vencedor) em bits exatos.
- Testes: `tools/test.js` compara 40 lutas e as revanches "servidor x aparelho" e proíbe as funções não determinísticas no motor; `tools/test-server.js` reproduz as lutas vindas da API; o teste de ponta a ponta no Chromium reproduziu todas as lutas sem divergência. **Falta testar no Safari do iPhone e no Firefox de verdade.**

## Segurança já implementada

- Senhas com scrypt e sal; login com tempo constante (usuário inexistente leva o mesmo tempo).
- Sessões com token aleatório de 256 bits; o banco guarda só o SHA-256 do token.
- Todo argumento de comando é validado (tipos, faixas, listas); chaves `__proto__`/`constructor` não alcançam objetos internos (há teste).
- Cada comando roda numa transação do banco; nada fica pela metade.
- Limites: corpo de 64 KB, 30 tentativas de login/cadastro por IP a cada 10 min, 60 comandos por conta a cada 10 s.
- Arquivos servidos só de uma lista de permissão (`/`, `css/`, `js/`, `fonts/`, `icons/`; `tools/` só no modo dev). Código do servidor, banco, README e `.git` nunca são entregues (há teste, inclusive com `..` codificado).
- Cabeçalhos: Content-Security-Policy (`script-src 'self'`), `nosniff`, `X-Frame-Options: DENY`, sem CORS.
- O service worker não guarda o jogo; sem internet ele só mostra um aviso.

**Para produção** (ainda não feito): HTTPS obrigatório (proxy reverso: Caddy, nginx, Render, Fly.io…), `--trust-proxy`, backup do arquivo `data/beast-arena.db`, monitoramento, recuperação de senha por e-mail, filtro de nomes ofensivos.

## Roteiro MMO (próximas etapas)

Direção definida: **os jogadores se veem e interagem nos mapas, como num MMO; as batalhas são de um jogador só, exceto batalhas especiais como os Bosses Regionais; monstros e bosses aparecem no mapa como no Wakfu.**

### 1. Mundo compartilhado em tempo real
- Conexão WebSocket depois do login, usando os mesmos comandos de `server/game.js` (eles já não dependem do HTTP).
- Mapas por região (os 8 locais atuais viram regiões), jogadores visíveis andando.
- O servidor controla a posição (o aparelho envia só "quero ir para X"); cada jogador recebe apenas o que está perto dele (área de interesse).
- Canais/instâncias por mapa para limitar a lotação.
- Interação: chat com moderação, amigos, grupos e troca de monstros, com confirmação dupla feita no servidor.

### 2. Monstros no mapa (estilo Wakfu)
- Monstros visíveis e compartilhados pelos jogadores, andando dentro de áreas de spawn por família e elemento (as tabelas de spawn de `js/data/biomes.js` continuam valendo).
- População máxima por área e reaparecimento depois de um tempo.
- O jogador toca no monstro para lutar. Enquanto a luta acontece, o monstro fica "em combate", bloqueado para os outros; o servidor já valida o "encontro" e só troca a origem dele.
- Bosses regionais com local, horário e condições de aparecimento próprios.

### 3. Bosses Regionais (batalha de vários jogadores)
- Modo novo no motor: vários jogadores (cada um com 1 a 3 monstros) contra um boss com mais vida e fases.
- Simulado no servidor e transmitido para todos; recompensas por participação.

### 4. PvP e ranking
- PvP assíncrono (lutar contra a "equipe de defesa" de outro jogador) e/ou ao vivo (os dois online, luta simulada no servidor e reproduzida nos dois aparelhos).
- Ranking Elo/Glicko com temporadas; proteção contra conluio e contas múltiplas.

### 5. Infraestrutura para muitos jogadores
- PostgreSQL no lugar do SQLite (as funções de `server/db.js` ficam iguais).
- Simulação das lutas em *worker threads*: hoje cada luta ocupa o processo por ~20–30 ms.
- Redis para presença e mensagens entre servidores quando houver mais de um.
- Métricas, logs e backups automáticos.

### Decisões de design em aberto
1. **Spawn estilo Wakfu — o que exatamente?**
   - Só monstros visíveis que andam e reaparecem?
   - Ou também o ecossistema do Wakfu: população que cai quando os jogadores caçam demais e pode acabar na região, e jogadores que replantam/reintroduzem?
2. **Grupo no mapa:** cada monstro no mapa é 1 selvagem, como no documento ("um único monstro selvagem"), ou grupos como no Wakfu?
3. **Estilo dos mapas:**
   - visão de cima (como a arena atual)
   - isométrico (como o Wakfu)
   - tamanho dos mapas e como o jogador anda no celular: tocar no destino ou direcional virtual
4. **Bosses Regionais:** quantos jogadores por luta, como aparecem (horário fixo? evento?) e como se dividem as recompensas.
5. **PvP:** assíncrono, ao vivo ou os dois? O ranking é por temporada?
6. **Contas:** só usuário e senha, ou também login com Google/Apple (comum no celular)? E recuperação de senha por e-mail?
