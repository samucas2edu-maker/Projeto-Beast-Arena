# Conteúdo do mundo — como criar mapas, arenas, NPCs, diálogos, missões, chefes, itens, conquistas, pacotes e recursos das profissões

Tudo o que forma o mundo do Beast Arena fica na pasta `conteudo/`, em arquivos JSON. O **servidor** carrega, confere e usa esses arquivos. O aparelho recebe só o que precisa na hora: o mapa em que o jogador entrou, a fala atual do NPC e o diário de missões. Nada da história vaza antes da hora, e ninguém consegue trapacear editando arquivos no aparelho.

```
conteudo/
  mundo.json            mapa inicial, ponto de retorno, lotação dos canais, primeira missão, recompensa diária, Coliseu, Mercado, Caçada aos Soberanos
  mapas/<id>.json       mapas exploráveis (andar, NPCs, portais, monstros)
  arenas/<id>.json      arenas de batalha desenhadas (só o palco das lutas)
  npcs.json             quem é cada NPC (nome, aparência, papel, diálogo)
  dialogos/<id>.json    conversas (falas, opções, condições e efeitos)
  missoes.json          missões da história e secundárias
  bosses.json           chefes: Boss Regional (solo, sorteado) e Boss Global (grupo, fixo)
  itens.json            itens de história (chaves, cartas, relíquias...)
  conquistas.json       conquistas (objetivo, prêmio e título)
  loja.json             pacotes comprados com dinheiro (Google Play), passe premium e assinatura
  passe.json            Passe de Temporada: calendário, pontos por jogar e os prêmios de cada nível
  eventos.json          eventos com data (v0.31: o Festival da Pesca): calendário, minhoca e a trilha de cada um
  filtro.json           palavras proibidas no chat e nos nomes
  recursos.json         recursos das profissões em cada mapa (níveis, quantos ao mesmo tempo, peso de cada profissão)
```

> **Mapas e arenas são coisas diferentes.**
> - O **mapa** é onde se explora: o jogador anda, encontra outros jogadores, conversa com NPCs, e os monstros aparecem e passeiam.
> - A **arena** é só o palco da batalha. Quando o jogador toca num monstro do mapa (ou aceita o desafio de um treinador), a luta acontece numa arena.
>
> O mapa só diz *qual* arena usar.

## Fluxo de trabalho

1. `npm run dev` e abra no computador:
   - `http://localhost:8080/tools/editor-mapas.html`: pinta terrenos, coloca objetos, NPCs, portais, áreas de monstros e o ponto de chegada.
   - `http://localhost:8080/tools/editor-arenas.html`: coloca objetos e zonas da arena de batalha.
   - `http://localhost:8080/tools/mapas.html` e `tools/personagens.html`: prévias de todos os mapas e de todas as opções de personagem.
2. **Salvar no projeto** grava o arquivo em `conteudo/`. O servidor confere tudo na hora:
   - se algo ficou errado, **nada é gravado** e aparece a lista de problemas;
   - se deu certo, o mundo recarrega ao vivo e quem está no mapa já vê a mudança.
3. No jogo (modo dev), **Menu » Teleportar (dev)** leva direto a qualquer mapa para testar.
4. `npm test` confere todo o conteúdo: alcance de portais e NPCs, referências entre arquivos, diálogos e missões.

NPCs, diálogos e missões ainda são escritos à mão nos arquivos JSON (formato abaixo). Só os editores de mapas e de arenas são visuais.

---

## `mundo.json`

```json
{
  "startMap": "vila", "recallMap": "vila", "instanceCapacity": 40, "startQuest": "boas_vindas",
  "daily": [{ "gold": 50 }, { "potions": { "docile": 2 } }, { "items": { "tonic": 2 } }, { "gold": 200, "crystals": 15, "items": { "revive": 1 } }],
  "pvp": { "biome": "plains", "arena": null, "seasonDays": 28 },
  "market": { "requires": { "quest": "primeiros_passos", "state": "done" } },
  "cacada": { "level": 90, "energy": 60, "unlock": "a_verdade", "rewards": { "gold": 4000, "crystals": 30, "items": { "bossToken": 5 } } },
  "starters": [
    { "id": "tanque", "name": "Pedregulho", "family": "reptile", "element": "earth", "level": 5, "size": 1.1,
      "parts": { "body": 1, "head": 3, "arms": 4, "legs": 1 },
      "abilities": { "basic": "shieldBash_reptile", "passive": "guardian_reptile", "special1": "taunt_reptile", "special2": "stomp_reptile" },
      "traits": ["protector"], "colors": { "h": 95, "s": 0.45, "l": 0.42, "h2": 40, "s2": 0.4, "l2": 0.6, "h3": 35 } }
  ]
}
```

| campo | o que é |
|---|---|
| `startMap` | onde o jogador novo aparece (use um mapa `"safe": true`) |
| `recallMap` | para onde **Mais » Voltar à vila** leva |
| `instanceCapacity` | quantos jogadores por canal (cópia) de cada mapa; lotou, abre outro canal |
| `startQuest` | missão dada ao escolher o primeiro monstro (opcional) |
| `daily` | recompensa diária: uma **recompensa** por dia seguido (1 a 31; depois do último, recomeça). Pular um dia volta ao dia 1 |
| `pvp` | Coliseu: `biome` ou `arena` das lutas e `seasonDays` (duração da temporada, 1 a 365) |
| `market` | Mercado de Jogadores: `requires` é uma **condição** (o mesmo formato das condições de diálogo) para vender e comprar; sem ela, o mercado abre para todos. Quem ainda não cumpre pode olhar |
| `cacada` | Caçada aos Soberanos (v0.33): abre quando o jogador vence o chefe `unlock` pela primeira vez; daí, todo dia (dia UTC) um chefe sorteado pelo servidor, o mesmo para todos (qualquer um de `bosses.json`; a cada tantos dias quanto o número de chefes passam todos, numa ordem embaralhada a cada ciclo), volta no nível `level` (1 a 100) e cada jogador o enfrenta sozinho com até 3 monstros, por `energy` (1 a 240) de energia a tentativa, na **área da caçada** (v0.49.1): `map` é o mapa dela (hoje `campo_da_cacada`, da planta `tools/plantas/campo_da_cacada.txt`), que precisa ser `private` e `safe` (sem `challenge`), não pode ser o mapa da chegada nem o da volta, precisa de pelo menos uma saída e de nenhum chefe de `bosses.json`; `x`, `y` é onde o chefe do dia fica (uma célula livre). O botão "Ir para a Caçada" leva até lá e a saída leva de volta para onde o jogador estava (sem saber de onde ele veio, para a chegada do mapa de volta, `recallMap`; o destino escrito no portal da área fica só de reserva). O chão e a música da área são os do mapa do chefe de cada dia. Um chefe por dia: vencendo, vem a **recompensa** `rewards` mais os materiais do próprio chefe (os itens de `rewards` dele, sem as insígnias), XP, DNA, receita, o Caçador e a chance de docilizar (o docilizado vem no nível `level`). Vida e dano do chefe na caçada: `cacada` em `bosses.json`. Sem `cacada` aqui, a caçada não existe. A caçada fica na aba Eventos de quem já venceu o `unlock`, com o banner do chefe de hoje: chefe novo em `bosses.json` ganha a sua cena em `HuntArt.THEMES` (`js/huntart.js`; o teste confere) |
| `starters` | os monstros iniciais (1 a 3), **iguais para todos**: desde a v0.41 vêm todos juntos depois de criar o personagem (o efeito de diálogo `{ "monster": "id" }` do Guia e da Curandeira ficou para as contas antigas). Cada um é um monstro fixo como o de um Boss Global (`family`, `element`, `level`, `size`, `parts`, `abilities` do leque de cada parte, `traits` com o traço natural, `colors`) mais `id` e `name`; as habilidades são as da raça do monstro (desde a v0.17 cada raça tem a sua versão de cada habilidade, com id `base_raça`, ex.: `taunt_reptile`, a Provocação Ancestral; ver `js/data/racial.js`); os atributos ficam no meio da faixa da família. Monte a trindade: um Tanque, alguém de dano e um Suporte (a função sai da build: as habilidades escolhidas, os traços e os reforços; ver `BUILD_ROLE` em `js/data/abilities.js`), com elementos que reagem entre si e **ao menos um golpe elemental em cada um** (golpes físicos não deixam marca, e sem marca não há reação). Todo jogador tem os iniciais: os chefes são calibrados contando com eles (`npm run sim-chefes`: a melhor equipe planejada é a do simulador ou o trio inicial, a que vencer mais) |

**Recompensa** (o mesmo formato em missões, conquistas, chefes e na diária): `{ "gold": 100, "crystals": 10, "dna": 50, "energy": 20, "potions": { "serene": 1 }, "items": { "tonic": 2, "carta_do_guia": 1 }, "titles": ["Explorador"] }`. As poções garantidas (`harmonySure`, `sovereignSure`, `celestialSure`) são só da Loja de Cristais: o conferidor recusa em qualquer recompensa. `energy` (1 a 300) soma energia, que limita chefes e Coliseu (pode passar do máximo de 240 até 999; um dia inteiro de energia é 240: +1 a cada 6 min). Cristais são a moeda especial: dê com parcimônia (a economia foi calibrada com `npm run sim-economia`, que lê as recompensas de missões, chefes, conquistas e da diária). Poções: `docile`, `serene`, `harmony`, `ethereal`, `astral` (para selvagens: a escada da v0.42, cada uma boa até um nível, `upTo` em `js/data/items.js`; dê a do estágio da missão, que o teste confere: uma Dócil não serve num prêmio do nível 40), as especiais `pack` (bando) e `divine` (Deuses e Míticos), as do Fabricante `radiant` e `primordial`, e `sovereign`, `celestial` (só para chefes, na sorte); `sovereignSure` e `celestialSure` são as garantidas (100%) da Loja de Cristais, que nunca entram numa loja de NPC (o `"shop"` de um vendedor as recusa). Itens do jogo (em `js/data/items.js`): `tonic`, `elixir`, `revive` (consumíveis); `scale`, `feather`, `fur`, `claw`, `ectoplasm`, `halo`, `oddEye`, `core`, `cloth`, `horn` (materiais das famílias); `essWater`, `essElectric`, `essFire`, `essEarth` (essências); `bossToken` (Insígnia de Chefe). Mais os itens de história de `itens.json`.

## Mapas (`mapas/<id>.json`)

O mapa é uma grade de células de 16×16 px. O `id` precisa ser igual ao nome do arquivo e usar só `a-z`, `0-9` e `_`.

```json
{
  "id": "bosque", "name": "Bosque Verdejante", "biome": "forest",
  "width": 40, "height": 30, "spawn": [2, 15],
  "safe": false, "placeholder": true, "arena": "clareira_do_bosque",
  "ground": ["gggggdddggg...", "..."],
  "objects": [["tree", 3, 4], ["house", 10, 8]],
  "portals": [{ "x": 0, "y": 14, "w": 1, "h": 3, "to": "vila", "tx": 37, "ty": 15, "label": "Vila Inicial" }],
  "npcs": [{ "id": "treinador_bosque_0", "x": 12, "y": 9, "dir": "s" }],
  "spawns": [{ "id": "clareira", "area": [24, 18, 35, 25], "max": 5, "respawn": [25, 60], "levels": [1, 4], "families": { "canine": 30, "bird": 10 }, "arena": "clareira_do_bosque" }]
}
```

| campo | o que é |
|---|---|
| `biome` | paleta de cores do mapa, tabela de monstros padrão e arena padrão (`forest`, `river`, `swamp`, `mountain`, `plains`, `volcano`, `ruins`, `sanctuary`; desde a v0.32 também `snow`, `lab`, `core`, `paradise` e `void`, as terras do 51 ao 100) |
| `spawn` | célula de chegada (teleporte, novo jogador, **Voltar à vila**) |
| `safe` | mapa seguro: sem áreas de monstros |
| `private` | **estabelecimento** (Casa de Cura, Laboratório, Empório, Saguão do Coliseu): cada grupo tem a sua cópia do mapa, e quem está sem grupo fica numa cópia só sua. Lá dentro só se veem (e conversam) os do mesmo grupo, sem canais; entrar ou sair de um grupo lá dentro troca de cópia na hora. Precisa de `"safe": true` (menos com `challenge`). Na planta: `private: true` no cabeçalho |
| `challenge` | (v0.37) **Ilha dos Desafios**: com `"private": true` e sem `safe` (tem monstros). Só grupos de 2 ou mais jogadores ficam lá (quem fica sem grupo volta pelo primeiro portal do mapa, o barco), cada grupo na sua cópia; todas as áreas com `"packs": 1` e só famílias que andam em bando; só o líder do grupo começa as lutas, sempre em grupo, com os bandos mais fortes da ilha (veja `server/challenge.js`). Na planta: `challenge: true` |
| `music` | (v0.37) a música do mapa: uma área de `MUSIC_AREAS` (`js/data/world.js`: `vila`, `desafios`) ou outra região. Sem o campo, o mapa toca a música da região do bioma (e as lutas, a da luta e a do chefe dela). A vila e os estabelecimentos usam `"music": "vila"`. Na planta: `music: vila` |
| `arena` | arena desenhada usada nas lutas deste mapa (opcional; sem ela a arena é sorteada do bioma) |
| `ground` | uma linha de texto por fileira, uma letra por célula (tabela abaixo) |
| `objects` | `[tipo, x, y]`, onde x,y é a célula do **pé** do objeto (canto de baixo à esquerda nos objetos grandes) |
| `portals` | saídas: área `x,y,w,h` → mapa `to`, chegando na célula `tx,ty`. A chegada não pode cair em cima de outro portal. Opcional: `requires` (condição para passar, formato das condições de diálogo) e `lockedText` (aviso quando fechado) |
| `npcs` | onde cada NPC fica (o NPC é cadastrado em `npcs.json`); `dir` = para onde olha (`s n e w se sw ne nw`). Opcional: `if` (condição: o NPC só aparece para quem cumpre) |
| `spawns` | áreas de monstros, ver abaixo |
| `placeholder` | conteúdo provisório (aparece como PROVISÓRIO no jogo) |

**Terrenos (letra no `ground`)**

| letra | terreno | anda? |
|---|---|---|
| `g` | grama | sim |
| `G` | grama alta | sim |
| `d` | terra (trilha) | sim |
| `s` | areia | sim |
| `p` | calçamento | sim |
| `o` | calçada portuguesa (praça da vila: pedrinhas de calcário com a onda de Copacabana; a beira se desfaz em degradê no chão em volta, terra ou grama, então ponha terra batida em volta, ligando as estradas) | sim |
| `r` | mosaico do sol (o desenho se ajusta à mancha de `r`: um sol de 16 raios dentro dela; ponha o chafariz no meio) | sim |
| `m` | lama | sim |
| `b` | ponte | sim |
| `w` | água | não |
| `l` | lava | não |
| `c` | penhasco | não |
| `v` | vazio/nuvens (borda de ilha flutuante) | não |
| `z` | gelo (lago congelado da Colina Nevada, v0.32) | sim |
| `y` | lodo tóxico (poças do Laboratório Destruído, v0.32) | não |
| `j` | abismo (o nada em volta das ilhas do Vazio, v0.32) | não |
| `f` | piso de madeira (interiores) | sim |
| `t` | piso de azulejo (interiores: Casa de Cura) | sim |
| `k` | piso de ladrilho xadrez (interiores: Laboratório) | sim |
| `x` | parede (interiores; onde embaixo não é parede aparece a face, com rodapé). A face combina com o piso da sala: reboco branco com faixa verde-água em cima do azulejo, chapas de aço com um cano de cobre em cima do ladrilho, reboco com rodapé de madeira no resto | não |

**Objetos** (largura×altura em células; todos bloqueiam, exceto os marcados)

| objetos | tamanho |
|---|---|
| `tree`, `pine`, `deadTree`, `palm`, `bush`, `rock`, `crystal`, `pillar`, `tombstone`, `crate`, `barrel`, `fence`, `lamp`, `sign`, `rod`, `volcanic`, `stump` | 1×1 |
| `bigRock` | 2×2 |
| `well`, `statue`, `bench` (banco) | 2×1 |
| `house`, `lab` (Laboratório), `shop` (Empório), `fountain` (chafariz) | 4×2 |
| `tent`, `planter` (canteiro com árvore), `quarry` (pedreira) | 3×2 |
| `bigHouse`, `clinic` (Casa de Cura) | 6×3 |
| `reeds`, `flowers`, `mushroom` | 1×1 (**não** bloqueiam) |
| móveis dos estabelecimentos: `plant` (vaso), `tank` (tanque de cultivo) · `shelf` (estante), `cabinet` (armário de remédios), `goods` (prateleira de mercadorias), `labTable` (bancada), `weapons` (suporte de armas) · `counter` (balcão) · `bed` (leito) | 1×1 · 2×1 · 3×1 · 1×2 |
| `rug` (tapete) | 3×2 (**não** bloqueia) |

**Construções** (v0.25): cada estabelecimento da vila tem o seu desenho — `clinic` (Casa de Cura: reboco branco, telhado verde-água, o coração com a cruz no frontão, porta de vidro sob a marquise), `lab` (Laboratório: pedra azulada, cúpula de vidro, chaminé com fumaça verde, placa da hélice de DNA) e `shop` (Empório: fachada de loja com a tabuleta, toldo listrado, vitrines e a placa da moeda). As casas (`house`, `bigHouse`) têm 4 estilos — 0 enxaimel com telha de barro, 1 pedra com ardósia e hera, 2 toras com alpendre, 3 taipa com sapê — e não se repetem no mesmo mapa: o estilo sai da ordem da casa no mapa, começando pelo do bioma (`HOME_STYLE_OF`/`objectVariants` em `js/data/world.js`; casa e casarão dividem a sequência). As barracas (`stall`, 4 cores) e as tendas (`tent`, 2) também se alternam. O teste confere que nenhuma construção da vila repete o desenho de outra.

**Praça** (v0.26): o centro da Vila Alvorada é de calçada portuguesa (`o`, que se desfaz em degradê na terra batida do largo em volta) com o mosaico do sol (`r`) e o chafariz (`fountain`: bacia de pedra clara, taça com jatos e o sol dourado no alto) no meio, canteiros (`planter`, 2 estilos que se alternam: árvore de copa redonda com flores rosa e cipreste com flores amarelas) e bancos (`bench`). A **pedreira** (`quarry`: rocha cinza cortada em degraus, veios de cobre, blocos soltos e a picareta cravada) é o lugar do minério na vila.

Nas plantas (`tools/plantas/`), os móveis são `6` vaso, `+` estante, `D` bancada, `7` armas, `-` balcão, `5` leito e `_` tapete; os estabelecimentos são `h` Casa de Cura, `a` Laboratório e `e` Empório; a praça usa `u` chafariz, `n` canteiro e `i` banco, e `q` é a pedreira. A legenda de uma planta pode trocar o que um símbolo é só nela (`"objetos": { "+": "cabinet" }`): é assim que o `+` vira armário de remédios na Casa de Cura e prateleira de mercadorias no Empório, e o `6` vira tanque no Laboratório. Os interiores usam `f`, `t` ou `k` no piso e `x` nas paredes (veja `casa_de_cura.txt`). O chão embaixo de cada objeto é o terreno mais comum em volta; a legenda pode dizer qual é por símbolo (`"chao": { ";": "o", "u": "r" }`): na vila, a caixa de correio, os postes, os canteiros e os bancos ficam na calçada e o chafariz e a estátua em cima do mosaico (sem isso, um empate no "mais comum" pode esticar o mosaico para fora do desenho).

As cercas (`fence`) se ligam sozinhas com as vizinhas. Para criar um tipo novo de terreno ou de objeto, é preciso mudar o código em dois lugares:
- as regras, em `js/data/world.js`;
- o desenho, em `js/worldart.js`.

### Áreas de monstros (estilo Wakfu)

Cada área mantém uma população: os monstros aparecem, passeiam dentro dela e são vistos por todos os jogadores do canal. Quando um jogador toca num monstro, ele fica **em combate** e ninguém mais pega. Se o jogador vence, o monstro some e outro reaparece depois do tempo `respawn`. Se o jogador perde ou foge, o monstro volta a passear.

| campo | o que é |
|---|---|
| `id` | nome único da área no mapa |
| `area` | retângulo `[x0, y0, x1, y1]` (células) |
| `max` | população máxima (1 a 30) |
| `respawn` | `[mínimo, máximo]` em segundos para reaparecer |
| `levels` | `[mínimo, máximo]` (padrão: níveis do bioma). Siga a **escada das regiões** (v0.23): cada região da história tem a sua faixa sem se misturar com as outras (Bosque 1–7, Rio 8–13, Pântano 14–19, Montanha 20–25, Planície 26–31, Vulcão 32–37, Ruínas 38–43, Santuário 44–50 e, desde a v0.32, Colina Nevada 51–58, Laboratório Destruído 59–66, Núcleo da Terra 67–74, O Paraíso 75–82 e O Vazio 83–100; igual a `levels` do bioma em `js/data/biomes.js`), as áreas perto da entrada no começo da faixa e as do fundo no fim; o Soberano fica no topo e os treinadores com equipe escrita dentro da faixa (o teste confere). Lembre que, desde a v0.24, monstro 5 ou mais níveis abaixo do mais fraco da equipe não dá experiência: a escada vai do 1 ao 100 sem buracos para o jogador sempre ter onde subir (no Vazio, a margem, 83–90, é da história e o abismo, 91–100, é o de depois dela). Mexeu? Rode `npm run sim-economia` e `npm run sim-ritmo` |
| `families` | pesos por família, ex. `{ "canine": 30, "bird": 10 }` (padrão: tabela do bioma em `js/data/biomes.js`; o elemento continua vindo do bioma). O peso é multiplicado pela raridade da família (`RARITY` em `js/data/families.js`: comum ×1, incomum ×0,75, rara ×0,2, lendária ×0,05): `"mythic": 20` numa área vale como 4 de um comum, e Deuses aparecem muito pouco mesmo com peso alto |
| `arena` | arena desenhada das lutas desta área (opcional) |
| `packs` | chance (0 a 1) de nascer um **bando** de 3 a 6 da mesma família no lugar de um monstro sozinho (padrão: 0,25). Criaturas Míticas e Deuses andam sempre sozinhos |
| `packSize` | (v0.37) `[mínimo, máximo]` de membros dos bandos desta área, de 3 a 6 (padrão: sorteado de 3 a 6, os pequenos mais comuns). A Ilha dos Desafios usa `[5, 6]` |

**Peixes vivem na água** (v0.29): a família aquática (`aquatic` em `js/data/families.js`, hoje só os Peixes) nasce e passeia só na **água funda** (`w`, sem objeto que bloqueie) de dentro do retângulo da área, e as outras famílias só em terra. Área com peixes precisa ter água dentro do retângulo (senão o servidor recusa o conteúdo); área só de água pode ter só peixes. Da margem, o jogador enfrenta peixes a até 2 células (`ENGAGE_RANGE`); mais longe, só de barco ou com montaria que nada ou voa. Ponha água perto da margem para quem ainda não tem barco (o capítulo 2 pede um peixe antes do barco: eles ficam no canal do rio).

Qual arena cada luta usa, na ordem: arena da área, depois arena do mapa, e por fim uma arena sorteada do bioma. NPC treinador: `arena` do NPC, depois arena do mapa, depois sorteada.

### Progressão pela história: portais fechados e NPCs que aparecem depois

```json
"portals": [{ "x": 19, "y": 29, "w": 3, "h": 1, "to": "ruinas", "tx": 20, "ty": 2, "label": "Ruínas Assombradas",
              "requires": { "quest": "explorador", "state": "done" }, "lockedText": "Um guarda bloqueia o caminho. Termine a missão do Guia." }],
"npcs": [{ "id": "guarda_ruinas", "x": 20, "y": 27, "dir": "s", "if": { "notFlag": "ruinas_abertas" } },
         { "id": "viajante", "x": 22, "y": 18, "dir": "w", "if": { "flag": "ruinas_abertas" } }]
```

- Portal com `requires` aparece **vermelho com cadeado** para quem não cumpre; ao andar até ele, o servidor mostra o `lockedText` e não deixa passar.
- NPC com `if` só aparece (e só conversa) para quem cumpre a condição. Ele **não bloqueia** a célula (para ninguém esbarrar num NPC invisível).
- Tudo é recalculado na hora em que o progresso muda (missão concluída, marcador ligado, item recebido): o portal abre e o NPC aparece sem precisar sair do mapa.
- No editor de mapas, o botão **editar** do portal pergunta o requisito, e o do NPC pergunta a condição (um marcador simples ou a condição em JSON).

## Arenas de batalha (`arenas/<id>.json`)

```json
{ "id": "margem_do_rio", "name": "Margem do Rio", "biome": "river", "bgSeed": 777,
  "zones": [{ "type": "water", "x": 240, "y": 198, "r": 42 }],
  "props": [["reeds", 150, 200], ["rock", 400, 270]] }
```

- As coordenadas são da simulação da luta, e não pixels da tela:
  - a arena vai de x 30 a 450 e de y 62 a 334;
  - as equipes entram no meio de cima e no meio de baixo, então **não** coloque objetos ali (o editor mostra essas faixas em vermelho).
- `biome` define as cores e o fundo. `bgSeed` escolhe a variação do fundo.
- `props` (objetos da arena):
  - obstáculos: `rock`, `bigRock`, `crate`, `tombstone`, `pillar`;
  - cobertura: `bush`, `reeds`, `thornBush` (Arbusto Espinhoso: faz sangrar quem passa);
  - itens de efeito: `crystal`, `fruit`, `mushroom`;
  - especiais: `volcanic` (explode), `rod` (para-raios);
  - seguram tiros: `lowWall` (Mureta: bloqueia tiros, dá para passar por cima), `barricade` (Barricada: 3 tiros e quebra), `sandbags` (Sacos de Areia: 5 golpes e viram areia);
  - quebram em áreas: `waterBarrel` (poça), `oilBarrel` (óleo que pega fogo), `termiteMound` (Cupinzeiro: vira buraco), `hive` (Colmeia: enxame que envenena todos), `sacredUrn` (Ânfora Sagrada: névoa que cura todos);
  - explodem: `powderKeg` (Barril de Pólvora: fogo e reação em cadeia; o chão em chamas também detona), `unstableCrystal` (Cristal Instável: descarga que atordoa);
  - outros: `geyser` (Gêiser: jorra de tempos em tempos), `sporeShroom` (Cogumelo de Esporos: solta esporos em quem encosta), `crackedPillar` (Pilar Rachado: desaba em linha ao quebrar).
- `zones`: `water`, `mud`, `lava`, `storm`, `spring`, `pit` (buraco), `oil` (óleo), `sand` (areia), com raio `r` de 10 a 70. As áreas `puddle`, `swarm`, `mist`, `toxic` e `flames` só aparecem durante a luta (objetos quebrados, explosões) e não podem ser colocadas na arena.
- Golpes em área e explosões também atingem os objetos que reagem; o fogo do chão incendeia arbustos, juncos, caixotes e barricadas e detona a pólvora.
- Para ver uma luta nela: Arena de Testes (modo dev) » "Arena desenhada".

## NPCs (`npcs.json`)

```json
{
  "curandeira": { "name": "Curandeira Amara", "role": "healer", "dialogue": "curandeira",
                  "look": { "skin": 1, "hair": 2, "hairColor": 7, "hat": 5, "hatColor": 0, "outfit": 5, "color": 9, "color2": 2, "eyes": 1 } },
  "morador_1":  { "name": "Jardineira Hana", "lines": ["Bom dia!", "Cuidado com a Cratera Vulcânica!"] },
  "treinador_bosque_0": { "trainer": { "biome": "forest", "idx": 0 }, "dialogue": "treinador" },
  "mestre_ze":  { "name": "Mestre Zé", "dialogue": "treinador", "arena": "margem_do_rio",
                  "trainer": { "team": [{ "family": "canine", "level": 12, "element": "fire" }, { "family": "bird", "level": 11 }] } }
}
```

| campo | o que é |
|---|---|
| `name` | nome mostrado (treinador gerado já vem com nome e título) |
| `look` | aparência (índices das listas de `js/data/avatar.js`); sem ela, é sorteada pela `seed` ou pelo id |
| `role` | papel que libera ações perto do NPC: `healer` (cura), `shop` (loja: comprar e vender), `lab` (mutação), `pvp` (Coliseu), `jobs` (Oficina das Profissões: ferramentas, receitas e a bancada para fabricar), `trainer` |
| `shop` | catálogo deste vendedor (lista de poções e itens com preço, ex.: `["docile", "tonic"]`); sem ele, vende todas as poções e consumíveis |
| `dialogue` | arquivo de `dialogos/`; ou `lines` (falas soltas, uma sorteada por conversa) |
| `trainer` | `{ "biome", "idx" }` para um treinador gerado (0, 1 ou 2 = líder), ou `{ "team": [...] }` para uma equipe escrita (1 a 3 monstros: `family`, `level`, `element` opcional; `"leader": true` para os treinadores importantes, como os antagonistas dos capítulos). A equipe é sempre a mesma para o mesmo NPC. **Dificuldade em curva**: o nível de dificuldade da região (`regionTier`: 0 nas duas primeiras regiões, 3 das Ruínas em diante; +1 para líderes) decide a tática da IA e quanto o treinador planeja: a partir do nível 1 ele compara vários monstros de cada família da lista e fica com a melhor combinação (funções que se completam, elementos que reagem), e a partir do 2 também troca o traço principal por um que combine com a função |
| `arena` | arena da luta contra este treinador (opcional) |

Índices de `look` (listas de `js/data/avatar.js`; a prévia de todos está em `tools/personagens.html`):

| campo | 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 |
|---|---|---|---|---|---|---|---|---|---|---|
| `skin` | mais clara | | | | | mais escura | | | | |
| `hair` | curto | espetado | longo | rabo de cavalo | coque | careca | franja | cacheado | maria-chiquinha | |
| `hairColor` | preto | castanho-escuro | castanho | loiro | ruivo | branco | azul | rosa | | |
| `hat` (acessório) | nenhum | boné | gorro | faixa | chapéu de aba | touca (com cruz) | óculos | elmo | laço | capacete com lanterna\* |
| `hatColor` | branco | vermelho | azul | verde | amarelo | preto | roxo | marrom | | |
| `outfit` | camiseta | jaqueta com mochila | vestido | túnica | jaleco | avental | armadura (com capa) | manto | macacão\* | gibão de couro\* |
| `color` (roupa) | vermelho | azul | verde | amarelo | roxo | turquesa | marrom | branco | preto | rosa |
| `color2` (calça) | azul-escuro | marrom | branco | azul | verde-escuro | preto | | | | |
| `eyes` | escuros | azuis | verdes | castanhos | | | | | | |

\* Opções que só existem como **skin** (Alfaiate, v0.20): `hat` 9 capacete com lanterna, 10 chapéu de palha, 11 capuz, 12 coroa; `outfit` 8 macacão, 9 gibão de couro, 10 traje nobre (`AVATAR_SKIN_OPTS` em `js/data/avatar.js`). O jogador não as escolhe ao criar o personagem; **NPCs podem usá-las**.

Opções novas entram sempre no **fim** das listas (os índices salvos nas contas não podem mudar); opções só de skin ficam depois das normais.

O NPC é colocado num mapa pelo `npcs` do mapa (editor de mapas » NPC), no máximo em um lugar. A célula dele fica bloqueada. Para falar com ele, o jogador precisa estar ao lado (o servidor confere).

## Diálogos (`dialogos/<id>.json`)

```json
{
  "id": "guia",
  "start": [
    { "if": { "quest": "primeiros_passos", "state": "none" }, "node": "boas_vindas" },
    { "node": "fim" }
  ],
  "nodes": {
    "boas_vindas": {
      "text": ["Olá, {player}! Eu sou o {npc}.", "Quer uma missão?"],
      "choices": [
        { "text": "Quero!", "do": [{ "quest": "primeiros_passos" }] },
        { "text": "Onde fica a cura?", "next": "cura" },
        { "text": "Tenho a Pedra Lunar", "if": { "flag": "pedra_lunar" }, "next": "pedra" }
      ]
    },
    "cura": { "text": "A Curandeira fica a oeste da praça.", "next": "boas_vindas" },
    "fim": { "text": "Até mais, {player}!" }
  }
}
```

- **Como a conversa começa.** `start` é o primeiro nó, ou uma lista de `{ "if", "node" }`. Vale a primeira da lista cuja condição for verdadeira; a última pode ficar sem condição, como padrão.
- **Nó.**
  - `text`: uma fala ou uma lista de páginas. `{player}` vira o nome do personagem e `{npc}` o nome do NPC.
  - `choices`: até 6 opções.
  - `next`: nó seguinte, para quando não há opções (aparece "Continuar").
  - `do`: efeitos aplicados ao **entrar** no nó.
- **Opção.** `text`, `if` (só aparece se a condição for verdadeira), `do` (efeitos ao escolher) e `next`. Sem `next`, a conversa termina.

O servidor confere de novo a condição na hora da escolha. O aparelho não consegue escolher uma opção escondida.

**Condições (`if`)**, todas precisam valer:

| condição | verdadeira quando |
|---|---|
| `{ "flag": "x" }` / `{ "notFlag": "x" }` | o marcador `x` está / não está ligado |
| `{ "quest": "id" }` | a missão já começou (ativa ou concluída) |
| `{ "quest": "id", "state": "none" \| "active" \| "done" }` | a missão está nesse estado |
| `{ "quest": "id", "step": 1 }` | a missão está ativa nessa etapa (0 = primeira) |
| `{ "gold": 100 }`, `{ "monsters": 3 }`, `{ "level": 10 }` | tem pelo menos isso de ouro / monstros / nível do melhor monstro |
| `{ "beaten": "npc_id" }` | já venceu aquele NPC treinador |
| `{ "selfBeaten": true }` | já venceu **este** NPC treinador (útil em diálogo compartilhado) |
| `{ "item": "id" }`, `{ "item": "id", "qty": 3 }` | tem o item na bolsa (pelo menos `qty`) |
| `{ "title": "Explorador" }` | já ganhou o título |
| `{ "boss": "rei_do_bosque" }` | já venceu aquele chefe |
| `{ "all": [...] }`, `{ "any": [...] }`, `{ "not": {...} }` | combinações |

**Efeitos (`do`)**, lista aplicada em ordem:

| efeito | faz |
|---|---|
| `{ "flag": "x" }` / `{ "flag": "x", "value": false }` | liga / desliga um marcador da história |
| `{ "quest": "id" }` | começa a missão (se ainda não começou) |
| `{ "gold": 50 }`, `{ "dna": 80 }`, `{ "potion": "docile", "qty": 3 }`, `{ "item": "carta_do_guia", "qty": 1 }` | presente (o `dna` desde a v0.44: a Cientista dá o da primeira lição do Laboratório). **Cada presente de diálogo é dado uma vez só por jogador**; para recompensas repetidas, use missões |
| `{ "take": "carta_do_guia", "qty": 1 }` | o jogador entrega o item ao NPC (use na opção com a condição `item`, para ela só aparecer com o item) |
| `{ "title": "Amigo da Vila" }` | dá um título |
| `{ "heal": true }` | cura toda a equipe |
| `{ "monster": "suporte" }` | entrega um monstro inicial de `mundo.json › starters` (uma vez só por jogador; liga o marcador `inicial_<id>`, útil em condições como `{ "notFlag": "inicial_suporte" }`) |
| `{ "open": "shop" \| "lab" \| "team" \| "pvp" \| "jobs" }` | abre a loja / o laboratório / a equipe / o Coliseu / a Oficina das Profissões (loja, laboratório, Coliseu e Oficina só funcionam perto de NPC com esse papel) |
| `{ "battle": true }` | desafio do NPC treinador (só em diálogo de NPC com `trainer`) |
| `{ "teleport": { "map": "rio", "x": 36, "y": 15 } }` | leva o jogador para outro lugar |

## Missões (`missoes.json`)

```json
{
  "primeiros_passos": {
    "name": "Primeiros passos", "level": 3, "desc": "O Guia quer ver você em ação.", "main": true,
    "steps": [
      { "desc": "Vença 2 monstros selvagens no Bosque", "goal": { "type": "defeat", "count": 2, "map": "bosque", "kind": "wild" } },
      { "desc": "Docilize 1 monstro", "goal": { "type": "docilize", "count": 1 } },
      { "desc": "Volte e fale com o Guia", "goal": { "type": "talk", "npc": "guia" } }
    ],
    "rewards": { "potions": { "docile": 2 }, "flags": ["guia_confia"] }
  }
}
```

- As etapas acontecem **em ordem**: só conta o objetivo da etapa atual.
- `level` (1 a 100, v0.36) é o nível da missão: dele saem a XP, o ouro, o DNA e os cristais do prêmio (ver abaixo). Use o topo da região em que ela acontece (a missão do Soberano do Bosque é 7; a do Vazio, 90). Sem `level`, o servidor usa o topo da região dos mapas das etapas (mapa da etapa, do NPC ou do chefe).
- Quando a última etapa termina, a missão é concluída e a recompensa entra na hora, conferida pelo servidor.
- `main: true` marca a missão como história principal. Ela aparece acompanhada na tela do mundo, e o NPC alvo ganha um "!" no mapa.

| objetivo (`goal.type`) | campos |
|---|---|
| `talk` | `npc`: conversar com ele |
| `defeat` | `count` e, se quiser, `map`, `family`, `element`, `kind` (`wild`, `trainer` ou `boss`) e `boss` (id de um chefe). Conta cada monstro inimigo vencido (no chefe, conta 1 por vitória) |
| `docilize` | `count` e, se quiser, `map`, `family`, `element` |
| `visit` | `map`: entrar no mapa (se o jogador já estiver lá quando a etapa começar, ela conta na hora) |
| `trainer` | `npc`: vencer aquele NPC treinador |
| `collect` | `item` e `count`: ter o item na bolsa (conta o que o jogador tem; se já tiver ao começar a etapa, conta na hora). Com `"consume": true`, os itens são tirados ao cumprir. Vale para recursos das profissões também (a coleta avisa a história) |
| `learn` | `recipe` (id em `JOB_RECIPES`): aprender a receita (usar o pergaminho na bolsa). Se já souber, conta na hora |
| `craft` | `recipe` e `count`: fabricar a receita na bancada (cada fabricação conta) |
| `gather` | `job` (`miner`, `lumberjack`, `farmer`, `fisher`) e `count`: coletar recursos com a profissão (qualquer um) |
| `quest` | `quest`: terminar outra missão (se já estiver terminada, conta na hora). Serve para a história pedir um tutorial, como o capítulo 2 pede `oficina_barco` e os Primeiros passos pedem `lab_tutorial` |
| `do` | `act` e `count` (opcional, 1 por padrão): fazer uma ação do jogo (v0.44, o tutorial de todas as mecânicas). O servidor conta o comando que deu certo, nunca o que o aparelho diz: `shop.buy` (comprar no Empório), `lab.skill`, `lab.mutate`, `lab.gene`, `lab.part`, `lab.trait`, `lab.btrait` (Laboratório), `trait.lock` (trancar um traço), `item.use`, `team.swap`, `team.move`, `daily.claim`, `daily.mission`, `jobs.buy`, `jobs.equip`, `jobs.mount`, `world.travel`, `pvp.defense`, `pvp.fight`, `monster.release` (a lista é `QUEST_ACTS` em `server/story.js`; ação nova entra lá) |

Em `learn`, `craft`, `gather`, `quest` e `do`, `npc` (opcional) diz quem ganha o "!" no mapa enquanto a etapa está valendo (a bancada da Oficina, o Kenji do Empório, a Cientista do Laboratório). Qualquer etapa que já vem cumprida passa na hora, inclusive a primeira, ao começar a missão.

**A seta da missão** (v0.30) sai sozinha do objetivo, sem nada a escrever: `talk`/`trainer` apontam para o NPC, `defeat` com `boss` para o chefe, `craft` para a bancada da Oficina, `collect` de recurso e `gather` para a área da profissão (`areas` em `recursos.json`) ou para o mapa mais perto onde o recurso nasce, `visit`/`defeat`/`docilize` com `map` para o mapa e `quest` para o alvo da outra missão e `do` para o `npc` da etapa ou para o NPC do papel em que a ação se faz (o Empório, o Laboratório, a Oficina, o Coliseu; as ações de qualquer lugar, como trancar um traço, não têm seta). Se o alvo é em outro mapa, a seta aponta para o portal do caminho, só pelos portais que a história já abriu para o jogador (um portal com `requires` ainda fechado fica de fora). `learn` (é na bolsa) não tem seta.

**O tutorial das profissões** (v0.29) é a missão `oficina_barco` ("Ofícios: O Barco de Madeira"), da Artesã Iolanda: o diálogo dá um machado, uma picareta e a Receita: Casco de Barco e começa a missão; as etapas são coletar 2 Galhos de Pinho e 1 Minério de Cobre na vila, aprender a receita, fabricar o casco e entregá-lo a ela (o diálogo de entrega tira o casco), e o prêmio é o Barco de Madeira. Uma receita de missão é marcada com `quest` em `js/data/jobs.js` (não cai de monstros, não está na Oficina e só se fabrica com a missão ativa).

**O prêmio da missão** (v0.36) tem duas partes. A primeira sai do **nível** da missão, sem nada a escrever (`questLevelRewards` em `js/data/items.js`, `ECONOMY.quest`): XP para cada monstro da equipe (uma fração do que falta para o próximo nível naquele nível: metade na principal, um quinto na secundária; com o bônus de quem paga), ouro, DNA e cristais que crescem com o nível — quanto maior o nível, maior o prêmio (a principal do nível 7 dá ~400 de ouro, 56 de DNA e 13 cristais; a do 90, ~6.100, 632 e 51). A segunda é a `rewards` do conteúdo, no formato de **Recompensa** (poções, itens, títulos; ouro, cristais e DNA aqui se **somam** aos do nível, para um prêmio especial), que ainda aceita `flags` (marcadores ligados ao concluir). O Diário mostra o nível e o prêmio inteiro. Mexeu em níveis ou prêmios de missões? Rode `npm run sim-economia` e `npm run sim-ritmo`.

## Chefes (`bosses.json`)

Dois tipos (a história e as regras estão em [HISTORIA.md](HISTORIA.md)):

- **`"regional"` (Soberano):** luta **solo**. Cada jogador tem o seu, guardado até vencê-lo; depois da vitória vem outro, e ele volta em `cooldown` segundos.
- **`"global"`:** só **em grupo** (2 a 6 jogadores, 6 monstros no total divididos entre eles). Um grupo por vez; vencido, volta em `respawn`.

**Criatura única (`"model"`).** Todo chefe da história é uma criatura inteira, feita à mão, **sem a biologia de partes** dos monstros comuns: um dragão é um dragão inteiro, uma serpente marinha é uma serpente inteira. `model` aponta para `BOSS_MODELS` em `js/data/bosses.js` (o id do modelo é o do chefe), que traz:

- o **porte** (`BOSS_PORTES`): todo chefe da história luta no porte **enorme** (tamanho 2,8) e, docilizado, fica com 1,5 (perto dos monstros da equipe, só que grande). Nada de chefe pequeno; `pequeno` (1,5 / 1,25) e `medio` (2,1 / 1,35) ficam no quadro só para conteúdo futuro (um teste confere que os chefes da história são todos enormes);
- o **kit**: 4 habilidades próprias (básica, passiva, especial 1 e 2; `BOSS_ABILITY_DEFS`). Na luta de chefe valem na **versão de chefe** (`bossVer`: mais fortes, de área maior); docilizado, o monstro usa a versão **equilibrada**;
- o **visual**: o modelo 3D (`js/models/bosses.js`, registrado como `boss:<id>`), com paleta e animações próprias (as `colors` do monstro não mudam nada). Uma parte do desenho que não deve virar com o chefe (os anéis da Verdade, v0.32) vai em `overlay` no registro do modelo: a tela a desenha por cima do quadro, a cada vez, pelo tempo (`Models.overlay`, com a metade de trás antes do corpo e a da frente depois), na luta (também no nocaute), no mapa e no gerador; as telas paradas (cartas, fichas, retratos) usam `MonsterSprites.still`, com a camada num instante fixo. `overlayGeo` diz onde ela fica (altura do centro e raio no modelo).

Docilizado, o chefe continua sendo a criatura única: o Laboratório não troca partes nem habilidades dele (as estrelas das partes valem). Chefe novo com modelo novo: acrescente o modelo e o kit em `js/data/bosses.js` (cada habilidade do kit nasce de uma habilidade base, com nome, números e, se quiser, texto próprios; a função da build e o texto da ficha vêm da base quando não há texto próprio) e o desenho em `js/models/bosses.js`. Sem `model`, o chefe usa o formato antigo (monstro de partes; abaixo).

**Um chefe por mapa** (cada chefe é o único da sua área).

**Chefe da água** (`"water": true`, v0.29; a Dama das Águas): a casa (`x`, `y`) é uma célula de água funda a mais de 4 células (`BOSS_RANGE`) de qualquer terra firme, e ele passeia só nessa água longe da margem. A pé ninguém chega até ele nem entra na sala: só de barco ou com montaria que nada ou voa. O servidor confere ao ligar (casa fora da água ou perto demais da margem é erro).

```json
{
  "rei_do_bosque": {
    "name": "Rei do Bosque", "type": "regional", "map": "bosque", "x": 26, "y": 4, "arena": "ninho_do_rei",
    "model": "rei_do_bosque",
    "monster": { "family": "canine", "element": "earth", "level": 6 },
    "hp": 7, "dmg": 0.3, "cc": 0.3,
    "mechanics": [{ "type": "charge", "name": "Uivo Ancestral", "every": 14, "cast": 3.2, "power": 1.3, "first": 8 }],
    "hint": "Carrega um uivo que atinge a equipe toda. Atordoar, petrificar ou silenciar durante a carga interrompe.",
    "capture": 0.08, "cooldown": 600,
    "rewards": { "gold": 150, "items": { "bossToken": 1, "fur": 3 } }
  },
  "hidra_do_brejo": {
    "name": "Hidra do Brejo", "type": "global", "map": "covil_da_hidra", "x": 13, "y": 6, "arena": "toca_da_hidra",
    "model": "hidra_do_brejo",
    "monster": { "family": "mythic", "element": "water", "level": 18, "traits": ["aggressive"] },
    "hp": 10, "dmg": 0.5, "cc": 0.4,
    "mechanics": [{ "type": "regen", "power": 0.02 }, { "type": "pulse", "every": 7, "power": 0.12 }],
    "phases": [{ "below": 0.4, "dmg": 0.7 }],
    "hint": "...", "capture": 0.03, "players": [2, 6], "lobby": 30, "respawn": [600, 1200],
    "rewards": { "gold": 900, "items": { "bossToken": 3 } }
  }
}
```

| campo | o que é |
|---|---|
| `type` | `"regional"` (solo) ou `"global"` (grupo) |
| `map`, `x`, `y` | a casa do chefe (célula livre): ele passeia por perto (até 5 células), na metade da velocidade dos monstros, e para quando alguém vai enfrentá-lo. Quem está perto sente a tela tremer a cada passada. O construtor de mapas atualiza pela marca `{ "chefe": "id" }` da planta |
| `model` | a criatura única (id de `BOSS_MODELS` em `js/data/bosses.js`): modelo, porte e kit de habilidades |
| `monster` (com `model`) | regional: `family`, `level` (1–100) e `element` (opcional; sem ele, sorteado pelo bioma): os atributos são sorteados na faixa da família, a cada Soberano. Global: `family`, `element`, `level` e `traits` (1: o traço natural; desde a v0.43 os traços de batalha se aprendem lutando); os atributos são os da família, 20% acima da média. Nos dois, `size` é opcional (0,7 a 3; sem ele, o do porte). A família dá os atributos (e conta nas missões e no bestiário); partes, habilidades e visual vêm do modelo. O Soberano ainda ganha as cores dele (uma das 6 variações do modelo, em `js/models/bosses.js`, com um toque próprio), sorteadas pelo servidor: modelo novo de Soberano precisa das suas 5 variações além da original (o teste confere); o Global fica com as cores fixas do modelo |
| `monster` (sem `model`) | regional: `family`, `level`, `element` (opcional) e `size` (0,7 a 3); o resto é sorteado. Global: o monstro inteiro: `family`, `element`, `level`, `size`, `parts` (`body`, `head`, `arms`, `legs`: índice da parte na família), `abilities` (`basic`, `passive`, `special1`, `special2`: uma do leque da parte correspondente), `traits` (1: o traço natural) e `colors` (`h`, `h2`, `h3` de 0 a 360; `s`, `l`, `s2`, `l2` de 0 a 1) |
| `hp`, `dmg`, `cc` | vida do chefe = vida do monstro × `hp` (1 a 80); dano × `dmg` (0,1 a 6, vale também para os comportamentos; chefe que depende dos comportamentos costuma ter `dmg` baixo); controles duram (1 − `cc`) do tempo (0 a 0,9) |
| `mechanics` | até 4 comportamentos (tabela abaixo). Pelo menos um no chefe ou numa fase |
| `phases` | até 3 fases: `{ "below": 0.5, "mechanics": [...], "dmg": 1.3 }`. Abaixo daquela fração da vida, troca os comportamentos e/ou o dano |
| `hint` | dica curta de como enfrentar (até 200 letras), mostrada no painel do chefe |
| `capture` | chance de docilizar com a poção especial comum (0 a 1; use valores bem pequenos). Poção Soberana (regional) ou Poção Celeste (global), uma tentativa por vitória; as Garantidas da Loja de Cristais docilizam com certeza, sem olhar a chance (0 continua querendo dizer "não se docila") |
| `cooldown` | só regional: segundos até o jogador poder enfrentar de novo depois de vencer (padrão 600) |
| `players`, `lobby`, `respawn` | só global: `[mínimo, máximo]` de jogadores (2 a 6), espera pelo grupo (5 a 180 s) e `[mínimo, máximo]` em segundos para voltar depois de vencido |
| `rewards` | **Recompensa** de cada vencedor (além disso, o servidor dá DNA pelo nível do chefe e cristais na primeira vitória, também pelo nível dele: `bossDna` e `bossFirstCrystals` em `js/data/items.js`; nas outras vitórias, a chance de cristais pelo nível, `winCrystals`) |
| `arena` | arena desenhada da luta (opcional) |
| `cacada` | Caçada aos Soberanos (v0.33): `{ "hp": 5, "dmg": 0.4 }`, a vida e o dano do chefe na caçada (no nível de `mundo.json › cacada`, contra uma equipe **solo**), no lugar de `hp` e `dmg` (as fases que trocam o dano e os ecos do Canto seguem a mesma proporção). **Obrigatório no Boss Global** (feito para 6 monstros); no Soberano, só se ele ficar fácil ou difícil demais no nível da caçada. Calibre com `node tools/sim-chefes.js 30 --cacada` (as mesmas metas: planejada ~75% no mesmo nível) |

**Comportamentos** (`"name"` opcional em todos, até 30 letras; ver `bossMech` em `js/battle.js`):

| `type` | campos | o que faz | como se responde |
|---|---|---|---|
| `charge` | `every`, `cast`, `power`, `first`, `resist` | a cada `every` s conjura por `cast` s um golpe na equipe toda (`power` × a vida de um monstro do nível do chefe); fora da carga o chefe resiste a controle | **Paralisia**: atordoar, petrificar, apavorar, confundir ou silenciar durante a carga; `resist` (1 a 4) = quantos controles seguidos são precisos |
| `pulse` | `every`, `power`, `first` | onda na equipe toda a cada `every` s | **Cura** (curas nas especiais); escudos ajudam |
| `regen` | `power` | cura `power` da vida do chefe por segundo | **Ferimentos**: sangrando ou envenenado (e 4 s depois) não se cura |
| `shell` | `power` | corta essa fração do dano recebido | **Quebra de defesa**: só com Defesa Reduzida ele fica exposto (controle não abre) |
| `enrage` | `after`, `every`, `step`, `max` | depois de `after` s, +`step` de dano a cada `every` s, até `max` | **Enfraquecimento**: enfraquecido ou cansado, a fúria diminui |
| `thorns` | `power` | quem acerta o chefe corpo a corpo leva de volta `power` do dano (0,05 a 1) | **Tiro**: ataque básico de longe |
| `ethereal` | `power` | o dano físico cai essa fração (0,1 a 0,9); o elemental entra inteiro | **Magia**: ataque básico elemental |
| `noheal` | `every`, `dur`, `power`, `first` | a cada `every` s, Ferida Profunda na equipe por `dur` s, cortando `power` da cura (0,3 a 1; padrão 0,5) | **Purificação** (Purificar, Chuva Curativa) |
| `silence` | `every`, `dur`, `first` | a cada `every` s, a equipe fica silenciada (sem especiais) por `dur` s | **Cura contínua**: cura no ataque básico ou na passiva (Pulso Vital, Aura Curativa) |
| `unstoppable` | — | controles não pegam no chefe (nem para quebrar o golpe carregado) | **Proteção**: escudos, Proteger e Casulo seguram o golpe carregado |
| `hunt` | `every`, `cast`, `power`, `first` | a cada `every` s mira o monstro com menos vida (Provocar não segura; quase nunca é o tanque), salta até ele e golpeia (`power` × a vida de um monstro do nível do chefe) | **Proteção**: Proteger, Troca de Lugar, Casulo, escudos (quem esquiva escapa) |
| `hitshield` (v0.32) | `every`, `hits`, `dur`, `power`, `stun`, `first` | a cada `every` s ergue uma couraça que segura todo o dano e só quebra com `hits` acertos de inimigos em `dur` s (conta golpes, não dano; danos ao longo do tempo, reflexos e respingos não contam). Se não quebrar, a nevasca tira `power` da vida máxima de cada um (0,1 a 0,99; atravessa escudos); quebrada, o chefe fica atordoado `stun` s | **Golpes rápidos**: ataques muito rápidos ou que acertam várias vezes, Acelerar |
| `toxic` (v0.32) | `every`, `power`, `max`, `first` | a arena envenena: a cada `every` s cada inimigo ganha uma dose de Intoxicado (`power` da vida máxima por segundo por dose; até `max` doses); as doses nunca acabam sozinhas | **Purificação**: zera as doses |
| `flee` (v0.32) | `speed` | o chefe foge o tempo todo, `speed` vezes mais rápido, para o ponto da arena mais longe de todos (sem passar no meio deles), e ataca quem chega perto | **Velocidade**: investidas, saltos, Acelerar e deixar Lento |
| `crush` (v0.32) | `every`, `cast`, `power`, `first` | a cada `every` s conjura por `cast` s um golpe num alvo só (`power` × a vida de um monstro do nível do chefe); se derrubar, golpeia de novo na hora o próximo (até 6). Provocado, vai no provocador; senão em quem chama a atenção perto dele (Guardião, Presença Imponente); senão no de menos vida | **Provocação** e um tanque de muita vida |
| `summon` (v0.32) | `every`, `hp`, `dmg`, `first` | a cada `every` s chama o eco de um dos chefes de `summons` (no nível de quem chama, 80% do tamanho, com `hp` e `dmg` × os do chefe original e os comportamentos dele mais fracos, sem `summon`); um eco de cada vez, e ele some quando quem chamou cai | as provas de quem vier |
| `chaos` (v0.32) | `every`, `min`, `max`, `spike`, `huge`, `power`, `cast`, `shield`, `first` | cada conjuração do chefe sorteia o multiplicador do dano dele até a próxima, de `min` a `max`; com menos vida, mais chance (até `spike` com ele quase caindo) de um dano imenso (`huge`). A cada `every` s conjura a ruptura na equipe toda (`power` × a vida de um monstro do nível dele, com o multiplicador sorteado). Contra o dano dele cada ponto de escudo segura `shield` pontos (1 a 6; padrão 3), e a IA ergue escudos quando o multiplicador sorteado passa de 1,8 | **Proteção**: escudos |

Cada chefe da história junta **provas diferentes** (duas ou três, e troca nas fases), para que cada um peça uma equipe diferente: a equipe montada para um chefe perde muito para outro (`npm run sim-chefes` e o diagnóstico da matriz cruzada). `dur` fica menor que `every` e o `cast` da Caçada também.

**Canto dos Ecos** (`summon`, v0.32): o chefe que chama ecos tem a lista `"summons": ["rei_do_bosque", ...]` (1 a 24 ids de outros chefes; nenhum pode ser ele mesmo nem chamar ecos; `summons` só existe com o `summon`). O servidor monta a versão de cada um uma vez, sempre igual (semente fixa por par de chefes: `bossSummonSpecs` em `server/content.js`), e manda na montagem da luta, para o servidor e o aparelho chamarem o mesmo eco. Os comportamentos do eco são os do chefe original (os da primeira fase que tiver), com a força (`power`) vezes o `dmg` do Canto.

As provas da v0.32 foram pedidas pelo dono do jogo, uma para cada chefe do 51 ao 100 (Tigre da Nevasca, Quimera Ômega, Tartaruga-Mundo, Baleia Celeste e A Verdade): não as troque sem falar com ele. Os kits podem mudar à vontade; a prova principal de cada um, não.

Cada prova tem **uma resposta, a função-chave** (em negrito na tabela; `KEY_FUNCTIONS` em `js/data/abilities.js`). Desde a v0.18 cada raça tem uma função primária e uma secundária (`funcs` em cada família de `js/data/families.js`, `RACE_FUNCS`), e as funções-chave dela saem dos leques das partes: são as funções-chave das habilidades que ela pode ter (`ABILITY_KEYS`; `keys` da família); as que faltam são as fraquezas dela. Assim nenhuma raça responde a tudo (só o Humanoide, versátil, chega perto) e cada chefe pede uma mistura diferente de raças; toda prova tem resposta em pelo menos 2 raças (o teste confere). Num chefe, o efeito que responde a uma prova (controle, sangrar ou envenenar, Defesa Reduzida, enfraquecer ou cansar) pega vindo de **qualquer** monstro; fora do golpe carregado o chefe continua resistindo a controle.

| raça | funções (primária · secundária) | funções-chave |
|---|---|---|
| Peixes | Suporte de buffs e debuffs · Toxina (dano fixo) | Purificação, Ferimentos, Quebra de defesa, Enfraquecimento, Golpes rápidos, Velocidade |
| Aves | Atirador crítico · Suporte de velocidade | Quebra de defesa, Tiro, Golpes rápidos, Velocidade |
| Répteis | Lutador com escudos · Venenos | Paralisia, Ferimentos, Tiro, Velocidade, Provocação |
| Caninos | Lutador com roubo de vida · Atordoar e silenciar | Paralisia, Ferimentos, Enfraquecimento, Velocidade |
| Felinos | Assassino crítico · Assassino de velocidade de ataque | Paralisia, Ferimentos, Golpes rápidos, Velocidade |
| Fantasmas | Assassino de dano ao longo do tempo · Medo e lentidão | Paralisia, Ferimentos, Quebra de defesa, Tiro, Magia, Velocidade |
| Aberrações | Tanque · Assassino de tanques | Proteção, Ferimentos, Quebra de defesa, Enfraquecimento, Golpes rápidos, Velocidade, Provocação |
| Elementais | Mago · Suporte de debuffs | Ferimentos, Quebra de defesa, Enfraquecimento, Tiro, Magia |
| Humanoides | Versátil | Paralisia, Cura, Cura contínua, Proteção, Quebra de defesa, Tiro, Magia, Golpes rápidos, Velocidade, Provocação |
| Criaturas Míticas | Atirador crítico · Mago | Paralisia, Ferimentos, Tiro, Magia, Golpes rápidos, Velocidade |
| Deuses | Curandeiro · Tanque | Cura, Cura contínua, Purificação, Proteção, Magia, Velocidade, Provocação |

Habilidade nova que responde a uma prova entra em `ABILITY_KEYS` (e passa a ser força das raças em cujos leques ela estiver); habilidade de chefe (`BOSS_ABILITY_DEFS`) herda as da base, a menos que mude o que ela faz (`keys` na definição).

Na luta de chefe não há Fúria da Arena; se o tempo acabar, o chefe vence. O chefe recebe metade da cura (um quarto sangrando ou queimando). Cada jogador leva **até 3 monstros** da equipe ativa, com a vida que eles têm. Vencer dá experiência (dividida entre os monstros de cada um), a recompensa, conta em `bossWins` e nas missões `defeat` com `kind: "boss"`.

**Equilíbrio:** `npm run sim-chefes` mostra a taxa de vitória de equipes sem planejamento e planejadas com 10 níveis abaixo, no mesmo nível e 10 acima do chefe (metas no começo de `tools/sim-chefes.js`: sem plano ~1/5/15%, planejada ~50/75/99%). Os comportamentos são as provas do chefe (golpe carregado: `resist` diz quantos controles seguidos interrompem; desde a v0.19 eles sentem a diferença de nível como qualquer golpe), e contra chefes a Formação Completa vale 1,5×. Ninguém enfrenta um chefe mais de 10 níveis acima do seu monstro mais fraco que entra na luta (`LEVEL_CAP`): o nível do chefe (`monster.level`) diz a partir de que nível a equipe pode tentar. Deixe o chefe forte nos comportamentos e acerte vida e dano (`hp`, `dmg`) para a equipe planejada vencer ~75% no mesmo nível.

## Itens de história (`itens.json`)

```json
{ "carta_do_guia": { "name": "Carta do Guia", "kind": "quest", "desc": "Uma carta do Guia Elias para a Curandeira." } }
```

`kind`: `quest` (item de história: não vende, não troca), `material` ou `token` (esses dois podem ter `sell`, preço de venda). O id não pode repetir um item do jogo. Use com os efeitos `item`/`take`, a condição `item` e o objetivo `collect`.

O ícone (v0.30, `js/itemicons.js`) vem do id: com `carta` vira um envelope, `coleira` uma coleira com cadeado, `fragmento` um caco brilhando na cor de `color`, `pagina`/`partitura` uma página de partitura e `casco`/`barco` um casco de barco; o resto ganha uma caixa de presente. Item de um tipo novo? Ensine o desenho em `questSpec` (o teste confere que os itens de história não caem na caixa).

## Conquistas (`conquistas.json`)

```json
{
  "cacador": { "name": "Caçador", "desc": "Vença 25 batalhas.", "goal": { "type": "stat", "stat": "wins", "count": 25 },
               "rewards": { "gold": 150 }, "title": "Caçador" },
  "fam_fish": { "name": "Mestre dos Peixes", "desc": "Docilize peixes dos 4 elementos.", "goal": { "type": "familyComplete", "family": "fish" } }
}
```

| `goal.type` | conta |
|---|---|
| `stat` | um contador do jogador (`stat`): `battles`, `wins`, `losses`, `docilized`, `trainerWins`, `bossWins`, `pvpWins`, `pvpLosses`, `questsDone`, `rankedWins`, `rankedLosses` (Ranqueado, v0.50), `goldEarned`, `itemsSold`, `duels`, `trades`, `crystalsEarned`, `crystalsSpent`, `dnaEarned`, `dnaSpent`, `released` (monstros libertados), `mutations`, `upgrades` (melhorias no Laboratório), `marketSales`, `marketBuys`, `gathered` (recursos coletados), `crafted` (itens fabricados), `extracted` (recursos do Caçador) |
| `dexTamed` / `dexFamilies` | combinações família × elemento docilizadas / famílias com pelo menos uma docilizada |
| `familyComplete` | `family` docilizada nos 4 elementos |
| `level` | maior nível que um monstro **treinado pelo jogador** alcançou |
| `monsters`, `trainers`, `quests` | monstros na coleção, treinadores vencidos, missões concluídas |

`rewards` (Recompensa), `title` (título ganho) e `hidden: true` (só aparece depois de ganha). As conquistas são conferidas pelo servidor depois de toda ação que muda o progresso.

## Pacotes pagos (`loja.json`)

Pacotes comprados com dinheiro pela Google Play. O **id** de cada pacote é o id do produto no Play Console (letras minúsculas, números, `_` e `.`). Passo a passo da Play em [PLAY_STORE.md](PLAY_STORE.md).

```json
{
  "pacotes": {
    "cristais_330": { "name": "Bolsa de Cristais", "desc": "300 cristais + 30 de bônus.", "crystals": 300, "bonus": 30, "price": "R$ 24,99" },
    "pacote_inicial": { "name": "Pacote Inicial", "desc": "...", "crystals": 200, "rewards": { "gold": 2100, "dna": 200 }, "once": true, "price": "R$ 9,99" },
    "passe_30_dias": { "name": "Passe de 30 Dias", "desc": "...", "crystals": 300, "pass": { "days": 30, "daily": 30 }, "price": "R$ 26,99" }
  }
}
```

| campo | o que é |
|---|---|
| `name`, `desc` | nome (até 40 letras) e descrição (até 200) |
| `crystals`, `bonus` | cristais do pacote e de bônus (aparecem separados na loja) |
| `rewards` | **Recompensa** extra (ouro, DNA, itens), sem cristais (use `crystals`) e **sem poções**: compra com dinheiro não pode depender de sorte (v0.40, CLAUDE.md), então dê o ouro do preço da loja da vila no lugar (o conferidor recusa poção em pacote e em trilha premium) |
| `once` | `true`: só uma vez por conta (o servidor confere; na Play pode ser um produto comum) |
| `pass` | passe: `days` (1 a 90) e `daily` (cristais por dia, pegos na Loja de Cristais) |
| `seasonPass` | `true`: libera a trilha premium do Passe de Temporada atual (comprado de novo na mesma temporada, vira 150 cristais) |
| `eventPass` | id de um evento de `eventos.json` (v0.31): libera a trilha premium da edição de agora desse evento (comprado de novo na mesma edição, ou fora da data, vira 150 cristais; estorno fecha a trilha) |
| `subscription` | `{ "days": 30 }`: **assinatura** da Play (no Play Console, em Assinaturas, não em Produtos únicos). O servidor confere a validade na Google e as renovações; os benefícios ficam em `ENERGY.sub` e `SUBSCRIPTION` (`js/data/items.js`) |
| `price` | só referência (e o que aparece no modo de teste): o preço de verdade é o do Play Console, na moeda de cada país |
| `value` | (v0.47) quanto o pacote entrega **em reais**, pela conta do [PLAY_STORE.md](PLAY_STORE.md) (decisões, item 5: o cristal pelo preço do Tesouro de Cristais; ouro, DNA e XP pelos Bônus da Loja de Cristais no nível 50; energia e cosméticos pelos da Loja). A Loja mostra o selo "N% de valor" (`value` ÷ preço, para baixo de 10 em 10). Sem `value`, sem esse selo. Mudou o que o pacote dá ou o preço? Refaça a conta (o teste confere os pacotes simples, como o Pacote Inicial e o Passe de 30 Dias) |
| `featured` | (v0.47) a ordem nas **ofertas do canto do mapa** (1 = a primeira; giram até 4, só as que o jogador pode comprar agora). Sem `featured`, o pacote só aparece no canto se estiver em promoção |
| `promo` | (v0.47) uma **promoção de verdade**, com data: `{ "name": "Semana do Tesouro", "start": "AAAA-MM-DD", "days": 7, "extra": { "crystals": 150, "gold": 500 } }`. Quem compra entre `start` (UTC) e `start` + `days` ganha também o `extra` (prêmio no formato de sempre, **sem poção**). Vale a hora da compra na Google Play (o Pix aprovado depois da data ainda ganha); os cristais da promoção entram na compra (um estorno tira também). Durante a promoção, a Loja mostra o selo "Promoção", o prêmio a mais e até quando vale, e o pacote vai para a frente das ofertas do canto |

Os outros selos saem sozinhos, das regras e das compras de verdade: o **bônus** dos pacotes de cristais (`bonus` ÷ `crystals`), o **melhor preço** por cristal, o **mais comprado** (o pacote com mais compradores diferentes nos últimos 30 dias, com pelo menos 3), **1 por conta** (`once`) e quando a oferta **acaba** (o fim do evento, da temporada ou da promoção). Nenhum selo é escrito à mão.

Mudou o que um pacote dá? Crie um produto novo na Play em vez de reaproveitar o id.

## Passe de Temporada (`passe.json`)

```json
{
  "name": "Passe de Temporada", "days": 28, "start": "2026-01-05", "xpPerTier": 100,
  "xp": { "wild": 4, "trainer": 8, "boss": 25, "pvp": 12, "ranked": 20, "quest": 30, "daily": 20 },
  "product": "passe_temporada",
  "tiers": [
    { "free": { "gold": 160 }, "premium": { "gold": 250, "energy": 20 } },
    { "free": { "crystals": 5 }, "premium": { "crystals": 30, "cosmetics": ["auraTemporada"], "titles": ["Campeão da Temporada"] } }
  ]
}
```

| campo | o que é |
|---|---|
| `days`, `start` | a temporada é o calendário: a primeira começa em `start` (AAAA-MM-DD, UTC) e cada uma dura `days` (7 a 120). Na virada, o passe de todos recomeça do zero. **No lançamento**, ponha em `start` o dia da estreia, para a primeira temporada ser a 1 (a data de hoje no arquivo é só para testar). Com o jogo no ar, mudar `start` ou `days` muda o número da temporada e zera o passe de todos |
| `xpPerTier` | pontos por nível |
| `xp` | pontos por vitória na natureza (`wild`), contra treinador (`trainer`), chefe vencido (`boss`), vitória no Coliseu (`pvp`), vitória no Ranqueado (`ranked`, v0.50; só as vitórias com prêmio do dia, até 10), missão concluída (`quest`) e recompensa diária (`daily`) |
| `tiers` | 1 a 100 níveis; cada um com uma **Recompensa** `free` e/ou `premium`. Recompensas aceitam também `cosmetics` (cosméticos de `COSMETICS` em `js/data/items.js`, menos os de assinante). O `premium` é comprado com dinheiro: **sem poções** (v0.40; dê o ouro do preço da loja da vila) |
| `product` | o pacote de `loja.json` com `"seasonPass": true` |

O premium do nível 1 é a **Grande Fênix** (`"items": { "sl_grande_fenix": 1 }`, v0.31). Itens únicos (`exclusive` em `js/data/jobs.js`: a Grande Fênix, o traje e a sela do festival; e as receitas de evento) que o jogador já tem viram **100 cristais** no lugar, em qualquer recompensa.

## Eventos (`eventos.json`, v0.31)

Eventos com data marcada, cada um com a sua trilha de prêmios grátis e premium (regras em `server/events.js`). O primeiro é o **Festival da Pesca** (`"kind": "pesca"`): a Minhoca Dourada cai na coleta de pesca e cada uma é uma fisgada no mini game de pesca (o do Stardew Valley; espécies, números e o próprio jogo em `js/data/events.js`).

```json
{
  "eventos": {
    "festival_pesca": {
      "name": "Festival da Pesca", "kind": "pesca", "desc": "Os lagos estão cheios! ...",
      "start": "2026-10-01", "days": 28, "every": 56,
      "pointsPerTier": 100, "product": "passe_pesca",
      "worm": { "comum": 0.06, "incomum": 0.09, "raro": 0.15, "epico": 0.25, "lendario": 0.5 },
      "tiers": [
        { "free": { "items": { "minhoca_dourada": 2 } }, "premium": { "items": { "minhoca_dourada": 5 }, "energy": 30 } },
        { "free": { "items": { "sk_mestre_pescador": 1, "rc_sela_dama": 1 }, "titles": ["Mestre Pescador"] }, "premium": { "cosmetics": ["auraProfundezas"], "crystals": 40 } }
      ]
    }
  }
}
```

| campo | o que é |
|---|---|
| `name`, `desc` | nome (até 40 letras) e o texto do cartão e do menu (até 400) |
| `kind` | o tipo: `pesca` (Minhoca Dourada e o mini game). Tipo novo entra em `EVENT_KINDS` (`server/content.js`) e ganha o que tem de especial em `server/events.js` e na tela (`js/events.js`) |
| `start`, `days`, `every` | começa em `start` (AAAA-MM-DD, UTC), dura `days` (1 a 120) e, com `every`, volta a cada tantos dias contados do começo (pelo menos a duração). Cada edição recomeça os pontos, os prêmios pegos e o premium. Os eventos que começam nos próximos 30 dias aparecem na lista como "começa em..." |
| `pointsPerTier` | pontos por nível (os pontos vêm do mini game: espécie × qualidade + tesouro) |
| `tiers` | 1 a 100 níveis, cada um com uma **Recompensa** `free` e/ou `premium` (aceitam `cosmetics`, como no passe) |
| `product` | o pacote de `loja.json` com `"eventPass"` igual ao id deste evento (o premium) |
| `worm` | só no `pesca`: chance de achar a minhoca em cada coleta de pesca, pela raridade do recurso coletado (0 a 1) |

Os testes não dependem da data de verdade: copiam o conteúdo com o evento começando hoje.

## Recursos das profissões (`recursos.json`)

```json
{
  "bosque": { "levels": [1, 2], "count": 12, "jobs": { "lumberjack": 4, "farmer": 3, "miner": 2, "fisher": 2 } },
  "vulcao": { "levels": [4, 6], "count": 12, "jobs": { "miner": 6, "farmer": 2, "fisher": 2 } },
  "vila": { "levels": [1, 1], "count": 8, "jobs": { "farmer": 2, "lumberjack": 2, "fisher": 2, "miner": 2 },
    "areas": { "fisher": [[29, 2, 42, 10]], "miner": [[47, 5, 53, 8]], "lumberjack": [[47, 34, 52, 39]], "farmer": [[9, 31, 17, 37]] } }
}
```

| campo | o que é |
|---|---|
| chave | o id do mapa (estabelecimentos, `"private": true`, não têm recursos) |
| `levels` | `[mínimo, máximo]` (1 a 10): o nível de cada recurso é sorteado nessa faixa. Quanto mais longe da vila, maior |
| `count` | quantos recursos ao mesmo tempo em cada canal (1 a 40) |
| `jobs` | peso de cada profissão de coleta no sorteio: `miner`, `lumberjack`, `farmer`, `fisher` (o Caçador não tem recurso no mapa) |
| `areas` | opcional (v0.26): onde cada profissão pode ter recurso, em retângulos `[x0, y0, x1, y1]` (células, com as bordas) dentro do mapa. Só os lugares de dentro valem para aquela profissão; as que não aparecem usam o mapa todo. Serve para pôr cada coleta no lugar que combina com ela (na vila: pesca no lago do píer, minério em volta da pedreira, lenha na clareira das toras e a horta nos caminhos entre os canteiros) e longe da praça |
| `rarities` | opcional (v0.29): pesos das raridades neste mapa no lugar dos normais, ex. `{ "comum": 1 }` (a vila, onde o tutorial das profissões pede Galhos de Pinho e Minério de Cobre, só tem recursos comuns) |

Os **lugares** saem do próprio mapa (`resourceCells` em `server/content.js`): Mineiro em células livres ao lado de pedras, rochedos, pedreiras, cristais, pilares, rochas vulcânicas ou penhascos; Lenhador ao lado de árvores, pinheiros, palmeiras, tocos e toras; Fazendeiro na grama, grama alta, terra e lama; Pescador na água com margem alcançável (e na lava). **Água funda** (água a 2 ou mais células da margem, alcançável pela água) recebe uma parte dos recursos de pesca, só para quem vai de barco ou com montaria que nada ou voa, com raridades melhores. **Ilhas** (terra que só se alcança pela água) também recebem recursos de terra (v0.29). Cada profissão sempre fica com a sua parte dos recursos do mapa, pelos pesos de `jobs`. Nunca perto de portal, NPC ou da chegada, e a pelo menos 3 células um do outro. Com `areas`, só os lugares de dentro dos retângulos daquela profissão. A profissão sem nenhum lugar no mapa fica de fora (aviso ao ligar o servidor).

A raridade (Comum 60%, Incomum 25%, Raro 10%, Épico 4%, Lendário 1%), o tempo de coleta, a energia, quantos jogadores coletam cada recurso e o tempo até outro nascer ficam em `js/data/jobs.js` (`JOB_RARITY`, `JOB_TUNING`). Depois de mexer, rode `npm run sim-profissoes`: ele mostra quantos recursos de cada nível existem ao mesmo tempo em todos os mapas e avisa se algum nível ficou sem recurso. As horas de jogo para levar cada profissão do 1 ao 10 (alvo: ~100 h de graça e ~50 h pagando) ficam em `npm run sim-ritmo`. O XP de cada receita sai sozinho do custo de coletar os ingredientes dela (`recipeXp`): receita nova não precisa de número de XP.

A **bancada** da Oficina é o objeto `workbench` (3×1, símbolo `4` nas plantas de `tools/plantas/`); a fabricação acontece perto do NPC de papel `jobs` (a Artesã Iolanda, na vila).

## Filtro de palavras (`filtro.json`)

`{ "palavras": ["..."] }` — palavras escondidas no chat, sussurros e chat do grupo (viram `***`) e proibidas em nomes de personagem e de monstro. Escreva sem acento e em minúsculas; o servidor também pega maiúsculas, acentos, letras repetidas ("poooorra"), plural e números no lugar de letras ("p0rr4"). Palavras que só **contêm** um palavrão não são afetadas.

## Conteúdo provisório

O conteúdo atual foi gerado por `tools/gerar-mundo.js` só para o jogo ficar jogável:
- uma vila, 8 regiões e 24 treinadores;
- Guia, Curandeira, Vendedor, Cientista e a Mestra do Coliseu, mais 2 moradores;
- 3 missões e 2 arenas de exemplo;
- (escritos à mão) o Rei do Bosque (`bosses.json`), 32 conquistas, 1 item de história e a lista do filtro.

Tudo tem `"placeholder": true`. Na criação do mundo de verdade:
- troque os arquivos à vontade (o gerador **não** sobrescreve arquivos existentes; só com `--forcar`);
- ao substituir algo, apague o `"placeholder": true` para o aviso PROVISÓRIO sumir.

## Receita: região nova

1. Editor de mapas » **Novo**. Escolha o bioma, pinte os terrenos, coloque objetos e marque a **Chegada**.
2. Desenhe as **áreas de monstros** (arraste um retângulo) e defina população, níveis e famílias.
3. Ligue os mapas pelos dois lados:
   - crie um **portal** do mapa novo para um mapa existente;
   - no mapa existente, crie um portal de volta.
4. Cadastre os NPCs em `npcs.json` (e os diálogos em `dialogos/`) e coloque-os no mapa pelo editor.
5. **Salvar no projeto**. Depois, no jogo, **Menu » Teleportar (dev)** e teste.
6. Bioma novo (região nova)? Ele ganha as **três músicas** (v0.37) em `js/songs.js`: a do mapa (`<bioma>`), a da luta (`<bioma>/luta`) e a do chefe (`<bioma>/chefe`), no formato do começo de `js/music.js` (o teste confere que existem, que os compassos fecham e que a melodia não choca com os acordes). Um mapa que deve tocar a música de outra área usa o campo `music`.
7. `npm test` antes do commit.

## Ilha dos Desafios (v0.37)

A ilha (`mapas/ilha_dos_desafios.json`, planta `tools/plantas/ilha_dos_desafios.txt`) é um mapa `"private": true, "challenge": true`: só grupos de 2 ou mais jogadores, uma cópia por grupo, todo monstro num bando do nível 100 (áreas com `"levels": [100, 100]`, `"packs": 1`, `"packSize": [5, 6]` e só famílias que andam em bando), a música `desafios` e a arena `arena_da_ilha`. Chega-se pelo diálogo da **Capitã Marisol** (`npcs.json › barqueira`, no píer do lago da vila), com o efeito `{ "teleport": { "map": "ilha_dos_desafios", "x": 21, "y": 26 } }` (o servidor recusa quem não está num grupo de 2 ou mais); o primeiro portal da ilha é o barco de volta (também usado para mandar de volta quem fica sem grupo lá). Para mudar os bandos, mexa nas áreas da planta e rode `node tools/construir-mapas.js ilha_dos_desafios`; para a força deles, `CHALLENGE` em `js/battle.js` (e `npm run sim-estrategia`); para o custo e o prêmio, `ENERGY.cost.challenge` e `ECONOMY.challenge` em `js/data/items.js`.
