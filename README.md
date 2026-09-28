# Beast Arena — versão inicial para testes (v0.5 · versão mobile)

Auto battler / gerenciador de equipes tático com monstros gerados por partes do corpo.
Protótipo jogável feito a partir do documento `Beast Arena.txt` e da referência visual `Modelo Visual.mp4`.
Desde a v0.5 o jogo é pensado primeiro para **celular** (em pé ou deitado) e pode ser **instalado como app** que funciona sem internet — no computador continua igual.

## Como abrir

- **No computador: dê dois cliques em `index.html`** (Chrome, Edge ou Firefox). Não precisa instalar nada nem de servidor.
- **No celular:** veja [Como jogar no celular](#como-jogar-no-celular) abaixo.
- Funciona offline: as fontes agora vêm embutidas no projeto (`fonts/`).
- O progresso fica salvo **no aparelho** (localStorage do navegador). Outro navegador/aparelho começa do zero. Para zerar: *Menu → Apagar progresso*.

### Controles na batalha

O jogador não controla a luta — só escolhe quem vai lutar. Durante a batalha, abaixo da arena:
**Pausar** · velocidade **1x/2x/4x** · **Detalhes** (próxima habilidade e energia de cada monstro) · **Pular** (resolve a luta na hora).
No teclado: `Espaço` pausa · `1`/`2`/`3` velocidade · `D` detalhes.

## Como jogar no celular

**Só para testar (mesma rede Wi-Fi):** na pasta do projeto, rode `python -m http.server 8000` (ou `npx serve`) no computador e abra `http://IP-DO-COMPUTADOR:8000` no navegador do celular. O jogo funciona completo, mas **não instala** — os navegadores só instalam apps servidos por HTTPS.

**Como app instalado (tela cheia, ícone na tela inicial, funciona sem internet):** publique a pasta em um site HTTPS. Por exemplo: [Netlify Drop](https://app.netlify.com/drop) (arrastar a pasta), Cloudflare Pages ou GitHub Pages (este repositório é privado; o Pages em repositório privado exige plano pago do GitHub). Depois, no celular:

- **Android (Chrome):** abra o site e toque em *Instalar app* (tela inicial do jogo ou *Mais → Instalar app*).
- **iPhone/iPad (Safari):** *Compartilhar → Adicionar à Tela de Início* (o jogo mostra essas instruções no botão *Instalar app*).

**Ao publicar uma versão nova, mude `VERSION` em `sw.js`** (ex.: `beast-arena-v0.5.1`). O app instalado baixa a versão nova em segundo plano e passa a usá-la na próxima vez que for aberto. `node tools/test.js` confere se o `sw.js` guarda todos os arquivos que o jogo carrega.

## O que dá para testar

| Área | Onde |
|---|---|
| Ciclo principal: explorar → vencer → docilizar → evoluir | Novo jogo → Mapa → Explorar |
| Batalhas contra treinadores (1 a 3 monstros) | Mapa → Treinadores (3 por local) |
| Docilização com poções (e revanche a 15% da vida quando o monstro recusa) | Após vencer um selvagem |
| Equipe ativa (até 3) e reserva | Equipe |
| Troca de partes do corpo | Mutação |
| Balanceamento: montar equipes filtradas, assistir e simular 100–200 lutas | **Arena de Testes** (também na tela inicial) |

## Regras do documento e como foram implementadas

| Documento | Implementação |
|---|---|
| Equipe de 1 a 3 contra NPC de 1 a 3 ou **um** selvagem | Pré-batalha escolhe 1–3; selvagem é sempre 1; treinadores têm 1–3 |
| Batalha automática; jogador só escolhe os monstros | IA por traço em tempo real (`js/battle.js`) |
| Terreno muda objetos e espaços interativos | 8 locais, 12 tipos de objeto (pedras/caixotes arremessáveis, abóboras que curam, cristais e cogumelos de energia, arbustos/juncos que protegem de projéteis, rochas vulcânicas que explodem, para-raios, lápides, pilares) e 5 zonas (água, lama, lava, campo elétrico, fonte curativa) |
| Traços Agressivo, Defensivo, Agitado, Cuidador "e por aí vai" | Os 4 + **Covarde, Estrategista e Protetor**. Medido em simulação: Agitado usa o cenário ~2x mais; Defensivo esquiva ~12x mais que o Agressivo; Agressivo faz mais ataques básicos e luta mais perto; Estrategista guarda energia |
| Vínculos Companheiros (5x mais ações em conjunto em momentos-chave) e Apaixonados (se um cai, o outro se enfurece) | Surgem após lutarem juntos várias vezes (ver abaixo) |
| Atributos (vida, energia, energia/s, vel. de conjuração, vel. de ataque, vel. de movimento, elemento, força, defesa, defesa elemental, peso, tamanho, criticidade) | Todos existem e afetam a batalha |
| Energia: ao atingir o custo da habilidade planejada, ela é usada; mover/usar cenário não gasta | Sim; o ataque básico gasta um pouco de energia e o traço decide se vale gastar ou esperar |
| Vel. de conjuração reduz só o tempo até disparar | Sim (não altera duração de efeitos) |
| Tamanho: maior recebe e causa mais crítico; influencia o peso; aparece no visual | Sim (o modelo do sprite é escalado pelo tamanho) |
| Crítico: +25% de dano e efeito especial por habilidade | Sim; cada habilidade descreve o seu efeito crítico na ficha |
| 4 habilidades: básico, passiva e 2 especiais, definidas pelas partes do corpo | Braços → básico · Corpo → passiva · Cabeça → especial · Pernas/cauda → especial |
| 4 elementos e 6 interações | Todas as 6 reações (tabela abaixo) |
| Docilização (não "captura") após vencer; poções; recusa → volta ao combate com 15% da vida; repetir até conseguir ou acabarem as poções | Sim |
| Geração: atributos e habilidades variam dentro do leque; mesma biologia pode ter habilidades diferentes | Cada parte oferece 2 habilidades possíveis; atributos sorteados dentro da faixa da família |
| Famílias com 5 corpos, 5 cabeças, 5 braços, 5 pernas e 4 partes especiais (definem o elemento) | **11 famílias** (Peixes, Aves, Répteis, Caninos, Felinos, Fantasmas, Deuses, Aberrações, Elementais, Humanoides, Criaturas Míticas) = 264 partes, 2.500 combinações de biologia por família. **O corpo é a base do monstro**: cada um dos 5 corpos tem silhueta e esqueleto próprios (tabela abaixo) e as outras partes se encaixam nele |
| Loja de mutação para trocar partes | Sim |
| Níveis 1–100; atributos nunca passam do teto da família (ex.: teto 50% e +0,25%/nível ⇒ nível 1 no máx. 25%) | Sim — é exatamente o teto de Defesa das Criaturas Míticas, e há teste automático para isso |
| Spawn por local (peixe de fogo impossível no rio; nenhum peixe na montanha) | Sim, e testado com 20.000 sorteios |

### Reações elementais

Golpes elementais deixam marcas: Água → **Molhado**, Eletricidade → **Eletrizado**, Terra → **Enlameado** (Fogo não deixa marca; ele "detona").

| Reação | Documento |
|---|---|
| Eletrocutar | Eletricidade em Molhado: dano elétrico em dobro |
| Vapor Exaustivo | Fogo em Molhado: Cansado (−30% movimento, ataque e recarga de energia) |
| Magma | Fogo em alvo com Terra: dobro de dano, ao longo de 4 s |
| Petrificar | Água em alvo com Terra: petrificado (não age) por 2 s |
| Sobrecarga | Fogo em Eletrizado: silenciado (sem especiais) por 3 s |
| Fratura | Eletricidade em alvo com Terra: defesas reduzidas pela metade por 5 s |

## Interpretações e acréscimos (decisões minhas — revisem!)

O documento deixava estes pontos em aberto; escolhi o seguinte para o protótipo funcionar. Tudo é fácil de mudar nos arquivos de dados.

1. **Elemento das habilidades**: habilidades "elementais" usam o elemento do próprio monstro (ex.: *Sopro* vira *Sopro Flamejante* num monstro de Fogo); habilidades físicas não têm elemento.
2. **Magma**: todo o dano (2x) vai para a queimadura de 4 s, nada é instantâneo. Se houver mais de uma marca, todas as reações possíveis disparam; o golpe que reagiu não deixa a própria marca.
3. **Chance de docilização** = docilidade do monstro × eficácia da poção (Dócil 65%, Serena 85%, Harmonia 100%). A docilidade depende da raridade da família e cai um pouco com o nível.
4. **Vínculos**: podem surgir a partir de 6 batalhas lutando juntos (35% de chance por batalha, 50/50 entre os dois tipos). Momento-chave = alvo abaixo de 50% da vida, um aliado abaixo de 30% ou o alvo conjurando um especial. Chance de ataque conjunto: 6% normal, 30% para Companheiros (5x). Enfurecido: +35% de dano, +25% vel. de ataque e +20% de movimento até o fim da luta.
5. **Fúria da Arena** (não está no documento): após 50 s o dano cresce 5% por segundo, e aos 200 s vence quem tem mais vida — evita lutas infinitas entre monstros muito defensivos.
6. **Economia e progressão** (não estão no documento): monstro inicial à escolha (nível 5), ouro por vitória, loja de poções, cura grátis na Base, 3 treinadores por local, XP dividido entre quem lutou (levar menos monstros = mais XP para cada).
7. **Tamanho**: de 0,7x a 1,5x; cada 0,1 de tamanho acima de 1,0 dá +1% de chance de crítico causado e +1% de recebido (abaixo de 1,0, o inverso).
8. **Arte**: todos os monstros, objetos e cenários são **pixel art procedural** (gerada por código a partir das partes do corpo). A referência de estilo foi o vídeo, mas nenhum personagem de outra franquia foi usado. Detalhes na seção *Arte* abaixo.

### Corpos (bases) de cada família

Cada corpo é uma base completamente diferente; a passiva do monstro sai do corpo.

| Família | Corpos (bases) |
|---|---|
| Peixes | Peixe · Enguia · Polvo · Tubarão · Baleia |
| Aves | Pássaro · Pinguim · Avestruz · Águia · Beija-flor (paira no ar) |
| Répteis | Lagarto · Tartaruga · Serpente (enrolada, cabeça erguida) · Crocodilo · Dinossauro (bípede) |
| Caninos | Lobo · Buldogue · Galgo · Felpudo (bola de pelo) · Lobisomem (bípede) |
| Felinos | Gato · Leão · Guepardo · Esfinge (sentada) · Gatuno (bípede) |
| Fantasmas | Lençol · Névoa · Armadura Vazia · Esqueleto · Espectro Serpente |
| Deuses | Divino (túnica) · Colosso · Seráfico (orbe com anéis) · Árvore Sagrada · Estelar |
| Aberrações | Massa Pulsante · Aranha · Verme · Gosma · Olho Gigante (flutua) |
| Elementais | Núcleo Orbital · Golem · Vórtice · Monólito · Aglomerado de Cristais |
| Humanoides | Aventureiro · Anão · Ogro · Goblin · Centauro |
| Criaturas Míticas | Dragão · Grifo · Unicórnio · Quimera (cabeça de cabra nas costas) · Fênix (bípede) |

As outras partes se adaptam à base: no polvo a "cauda" define o estilo dos tentáculos; na baleia a cauda vira nadadeira horizontal; na serpente os "braços" viram bracinhos no pescoço; no lobisomem e no gatuno as patas dianteiras viram braços. Os nomes e as passivas dos corpos antigos mudaram — saves antigos continuam funcionando (a passiva é ajustada ao novo corpo ao carregar).

## Arte (v0.2)

O estilo foi refeito para ficar próximo do `Modelo Visual.mp4` (paleta amostrada dos pixels do vídeo):

- **Monstros**: cada monstro vira um pequeno modelo 3D montado a partir das partes do corpo (`js/models/`) e é "fotografado" em pixel art pela Forja (`js/forge.js`): contorno preto, sombreamento em faixas (estilo "toon"), olhos desenhados pixel a pixel. Por isso há **6 direções** (frente, costas e lado, para os dois lados) e várias poses (ver *Estilo das criaturas e animações*).
- **Arena** em 288×216 pixels (pixels grandes, como no vídeo): grama em manchas suaves com tufos, caminhos de terra de borda irregular, **sombra salpicada das copas** entrando pelas bordas, mata com folhas e troncos nas laterais, poças em "degraus" com ondinhas. Cada local tem a sua versão (pântano, montanha com rochedos, cratera com lava, ruínas com tijolos e musgo, santuário com nuvens...).
- **Objetos** sem contorno preto, com musgo e capim na base: arbustos densos (alguns com olhinhos), pedras facetadas (o material muda por local: basalto na cratera, mármore no santuário), caixotes de tábuas, cristais, abóboras.
- **HUD** translúcido azul-petróleo com barras de vida verde-água (salmão para o lado inimigo); números de dano em fonte pixel pequena; treinadores "chibi" de boné nas bordas.
- A tela inicial (clareira com monstros), as cartas e fichas (monstro sobre um pedaço de grama) e as miniaturas do mapa usam a mesma arte.
- `tools/gerador.html` é uma tabela para gerar vários monstros (filtros por família, corpo e elemento; modo "um de cada corpo" mostra as 55 bases). `tools/galeria.html` mostra as partes de cada família, as 6 vistas e sorteios.

Consequência na jogabilidade: como os sprites ficaram maiores, o raio de colisão dos monstros passou de 7 + 4,5×tamanho para **8,5 + 5×tamanho** e os raios dos objetos foram ajustados ao tamanho da nova arte (`js/data/biomes.js`). Os 80 testes continuam passando e 300 lutas simuladas rodam sem erros (duração média ≈ 20 s); os números de balanceamento abaixo foram medidos antes dessa mudança.

## Estilo das criaturas e animações (v0.3)

**Estilo "criatura de jogo"** (na linha de Pokémon, Palworld e Temtem, sem copiar nenhum personagem): as 55 bases saíram do visual realista e ganharam proporções *chibi* — cabeça bem maior, corpo mais curto e redondo, pernas curtas e grossas, focinho e bico curtos.

- **Olhos fofos**: maiores e mais baixos na cara, com íris colorida (8 cores sorteadas pelo monstro), brilho branco e contorno; bocas pequenas (sorriso, "boquinha de gato", presinhas). Olhos de fenda ficaram só para as cabeças que combinam (Capuz de Naja, Mandíbula de Crocodilo, Cabeça de Pantera).
- **Segunda cor de marcação**: nadadeiras, penas das asas e da cauda, cristas, jubas, listras, espinhos e membranas usam uma cor que combina com a cor do corpo (ex.: corpo azul → marcações douradas).
- As partes continuam se encaixando na base; nada mudou na jogabilidade (tamanho de colisão, atributos e habilidades são os mesmos).

**Animações** (antes eram só 2 quadros de passo, uma pose de ataque e um balanço de 1 pixel):

| Momento | Como fica |
|---|---|
| Parado | respira (o corpo achata e volta, mais rápido quando enfurecido/acelerado, mais lento quando cansado) e pisca de vez em quando |
| Andando | ciclo de 4 quadros (passo, passagem com o corpo esticado, passo, passagem) na velocidade do deslocamento, para os pés não "patinarem" |
| Ataque | estica e avança na direção do alvo, depois assenta (achata) e volta |
| Conjurando especial | concentra e depois se prepara para o golpe (inclina para trás, achatado), tremendo quando está para soltar |
| Recebendo dano | pisca em branco, encolhe com os olhos fechados e recua para longe de quem bateu |
| Atordoado | olhos fechados, cambaleando |
| Pulo / recuo / arremessado | estica no ar e achata ao pousar; arremessado e o golpe giratório passam por todas as direções |
| Nocaute | sobressalto, tomba de lado com os olhos fechados, quica e perde a cor |

Como funciona: a Forja agora faz *squash & stretch* (achatar/esticar o modelo a partir do chão, com luz, contorno e olhos corretos) e cada pose é um quadro próprio (11 poses × 6 direções). Só a pose parada é desenhada na hora; as outras são feitas aos poucos em segundo plano (~4 ms por quadro de tela) sem travar a luta. O gerador (`tools/gerador.html`) tem um seletor de **Animação** para ver cada uma em loop.

## Partes do corpo e partes de elemento (v0.4)

Antes, a parte especial (a que define o elemento) era só um enfeite pequeno e igual em todas as famílias, e várias cabeças, braços e pernas diferiam em 1–2 pixels. Agora:

- **Cada uma das 44 partes especiais tem uma peça própria, grande e fiel ao nome**, com cores fixas do elemento: fogo saturado (laranja/dourado), água "brilhante" azul com espuma, amarelo elétrico com faíscas e pedra/terra/musgo/cristal.
- **Cabeças, braços e pernas mudam a silhueta ou a cor**. Exemplos: caninos (orelhonas de raposa, orelhas caídas do farejador, moicano e pintas da hiena, coleira de cravos do buldogue); humanoides (faixas nos punhos, lâminas, mãos de luz com orbes, bíceps enormes, luvas com adaga; meias listradas, calça larga, tornozeleiras com asinhas, joelheiras, botas pesadas).

| Família | Água | Eletricidade | Fogo | Terra |
|---|---|---|---|---|
| Peixes | Barbatana de Bolhas: grande barbatana d'água com bolhas subindo | Antenas Voltaicas: duas antenas com bulbos luminosos | Crista Flamejante: crista de chamas ao longo das costas | Placas de Rocha: placas de rocha e musgo no dorso |
| Aves | Plumas Gotejantes: plumas d'água caídas com gotas | Crista Relampejante: crista de raios, asas eletrizadas | Penas de Brasa: crista, pontas das asas e cauda em chamas | Plumagem de Pedra: peitoral de pedra, crista de pedras |
| Répteis | Vela Aquática: vela alta de água no dorso | Espinhos Condutores: espinhos de metal com pontas elétricas | Chifres de Magma: chifres de rocha vulcânica em chamas | Placas de Granito: placas altas alternadas no dorso |
| Caninos | Pelagem Orvalhada: gola de nadadeiras d'água e orvalho | Pelos Estáticos: tufos em zigue-zague, raio na cauda | Juba Flamejante: juba de chamas em volta da cabeça | Couraça de Barro: elmo e placas de pedra com musgo |
| Felinos | Pelagem Aquática: barbatanas nas orelhas, vela d'água, cauda-nadadeira | Juba Elétrica: juba de espetos elétricos | Manchas Ígneas: manchas de brasa, orelhas e cauda em chamas | Manchas de Pedra: placas de pedra no corpo |
| Fantasmas | Lágrimas Fantasmas: riachos de lágrimas e gotas | Aura Estática: anel elétrico com raios | Fogo-Fátuo: chamas-fantasma orbitando, coroa de fogo | Poeira Tumular: lápide flutuante e poeira |
| Deuses | Cálice das Marés: cálice transbordando e anel d'água | Coroa de Raios: coroa de raios | Halo Solar: disco de sol com raios de fogo | Orbe Terrestre: pequeno planeta com anel de pedras |
| Aberrações | Bolsas de Muco: bolsas d'água translúcidas | Nódulos Elétricos: nódulos luminosos com raios | Glândulas de Fogo: glândulas em brasa soltando chamas | Crostas Minerais: cristais e crostas de pedra |
| Elementais | Essência Aquática: crista de onda e bolhas orbitando | Essência Voltaica: anel elétrico, raios e topo em zigue-zague | Essência Ígnea: coroa de chamas e brasas | Essência Telúrica: pedras orbitando e cristais |
| Humanoides | Amuleto das Águas: amuleto, capa e anel d'água | Luvas Voltaicas: manoplas elétricas enormes | Tatuagens Ígneas: tatuagens luminosas e cabelo em chamas | Braceletes de Pedra: braceletes e ombreiras de rocha |
| Míticas | Pérola do Oceano: pérola na testa e barbatanas d'água | Chifres de Tempestade: chifres em forma de raio | Coração de Magma: núcleo de magma no peito e crista de fogo | Escamas de Montanha: coroa e chifres de pedra com neve |

Custo: o quadro médio ficou ~18% mais caro de renderizar (as peças novas somam primitivas); a fila de segundo plano absorve isso.

## Versão mobile (v0.5)

Antes, no celular, a barra de 8 botões ocupava ~20% da tela, a arena ficava em 288 px de largura e o registro tomava o resto. Agora:

| Área | Como ficou |
|---|---|
| Navegação | Cabeçalho compacto (logo, ouro, total de poções) e **barra de abas embaixo**: Mapa · Equipe · Loja · Mutação · Mais. Em *Mais*: curar na Base, Arena de Testes, Como jogar, Instalar app, Tela cheia, salvar e apagar progresso. No computador a barra de botões do topo continua |
| Batalha em pé | Arena na **largura toda da tela**, botões grandes logo abaixo e abas **Lutadores / Registro** ocupando o resto; sem cabeçalho nem abas durante a luta |
| Batalha deitado | Arena na **altura toda** e controles/painel ao lado — gire o celular para ver a arena maior |
| Janelas | No celular viram **folhas que sobem da borda de baixo** (ficha do monstro, docilização, resultado, menu) |
| Toque | Botões com pelo menos ~44 px, sem zoom de toque duplo, efeitos de *hover* só com mouse, botões **Lutar!/Fugir** fixos no pé da tela na pré-batalha, atributos da ficha em duas linhas |
| Mapa | Equipe em 3 cartas pequenas; os detalhes de cada local (monstros e cenário) ficam recolhidos em *Monstros e cenário* |
| Mutação | A escolha do monstro vira uma fileira que rola para o lado; escolher uma parte não joga a tela para o topo |
| Botão voltar (Android) | Fecha a janela aberta ou volta ao Mapa; no Mapa, um segundo toque sai do jogo; durante a luta ele não abandona a batalha |
| Telas com entalhe | Respeita as áreas seguras (entalhe da câmera, barra de gestos) em pé e deitado |
| App instalável (PWA) | `manifest.webmanifest`, ícones gerados com a arte do jogo (`icons/`, feitos por `tools/icones.html`), `sw.js` guarda o jogo no aparelho para abrir rápido e **jogar sem internet** |

**Durante a luta não dá mais para sair pelo menu** (no computador os botões do topo somem enquanto a luta acontece): antes era possível abandonar uma luta perdida pela barra de cima, sem perder nada. Para terminar na hora, use *Pular*.

**Desempenho** (medido com a CPU 4x mais lenta, parecido com um celular intermediário): abrir o Mapa travava ~2,3 s (as 8 miniaturas eram desenhadas de uma vez) e agora abre em ~0,07 s — as miniaturas aparecem uma a uma logo depois; começar uma luta 3v3 levava ~1,1 s e agora ~0,5 s (na hora só é desenhada a vista inicial de cada monstro; o resto vai para a fila de segundo plano). A luta continua a 60 quadros por segundo (mediana).

Verificado com a emulação de aparelhos do Chromium (Pixel 7 em pé e deitado, iPhone SE, Galaxy S9+ e iPad Mini): nenhuma tela passa da largura da tela, a arena cabe inteira e o botão voltar funciona. O service worker foi testado sem internet num servidor local (título, mapa e uma luta inteira). Ainda falta testar em aparelhos de verdade, principalmente no Safari do iPhone.

## Pontos de balanceamento observados (para discutirmos)

Medido com `node tools/sim.js` e a Arena de Testes:

- Duração (mediana): 1v1 ≈ 21 s, 3v3 ≈ 29 s; 10–13% das lutas chegam à Fúria da Arena (20% quando os dois lados são defensivos/cuidadores).
- **3 contra 1 selvagem vence ~100% das vezes** (o documento prevê equipe de até 3 contra um selvagem). A divisão de XP compensa um pouco, mas talvez selvagens precisem ser mais fortes (ex.: "alfa").
- Famílias raras (Deuses, Criaturas Míticas) vencem bem mais — é intencional, mas o tamanho da vantagem é para discutir.
- Monstro 3 níveis abaixo vence ~32% dos 1v1.

## Limitações conhecidas desta versão

- Sem som/música e sem vibração.
- Instalar como app exige o jogo publicado em um site HTTPS (aberto com duplo clique ou pela rede local ele funciona, mas não instala).
- Em brigas corpo a corpo com 6 monstros ainda há sobreposição. A queda do nocaute gira o sprite (os pixels ficam serrilhados durante a queda, ~0,3 s).
- A fonte dos botões (Press Start 2P) desenha mal maiúsculas acentuadas (ex.: "Í", "É" em nomes de monstros).
- Todos os locais já vêm liberados (bom para testar; não há progressão por história).
- O save é só local (por aparelho/navegador); não há nuvem nem troca de aparelho.
- Dicas que aparecem ao passar o mouse (ex.: descrição do traço no card) não existem no toque; no celular a explicação completa está na ficha do monstro.

## Estrutura

```
index.html            abre o jogo
manifest.webmanifest  dados do app instalável (nome, cores, ícones)
sw.js                 service worker: guarda o jogo no aparelho (offline); mude VERSION a cada publicação
css/style.css         interface (computador e celular: barra de abas, folhas, batalha em pé/deitado)
fonts/                fontes Press Start 2P e VT323 (licença OFL) e fonts.css com elas embutidas
icons/                ícones do app (gerados por tools/icones.html)
js/util.js            RNG com semente, matemática, cores
js/data/*.js          dados: elementos/reações, traços, habilidades, famílias e partes, locais, itens
js/monster.js         geração procedural, atributos por nível, XP, mutação, encontros
js/battle.js          motor da batalha automática + IA (não depende do navegador)
js/forge.js           Forja: renderiza modelos 3D simples direto em pixel art (contorno, sombras, olhos)
js/models.js          núcleo dos modelos: paletas, olhos, encaixes das partes e registro das famílias
js/models/*.js        uma família por arquivo: as 5 bases (corpos), cabeças/braços/pernas e as 4 partes de elemento
js/sprites.js         quadros dos monstros (6 vistas × 11 poses) com cache e fila de segundo plano
js/scenery.js         cenário pintado: chão, sombras, bordas, objetos, zonas e treinadores
js/render.js          desenho da arena: monstros (máquina de estados da animação), efeitos e HUD
js/font.js            fonte pixel da arena (normal e pequena)
js/ui.js, js/battleview.js, js/game.js, js/main.js   telas e fluxo do jogo (ui.js: ícones, folhas e botão voltar)
js/pwa.js             instalação (botão Instalar, instruções do iPhone), service worker e tela cheia
tools/test.js         testes das regras do documento e do app instalável (node tools/test.js)
tools/sim.js          simulação em massa para balanceamento (node tools/sim.js 300 10)
tools/gerador.html    tabela para gerar vários monstros, comparar as bases e ver as animações (abrir no navegador)
tools/galeria.html    galeria de sprites por parte, vistas e poses (abrir no navegador)
tools/icones.html     gera os ícones do app com a arte do jogo (abrir no navegador e baixar)
tools/fontes.js       gera fonts/fonts.css a partir dos .woff2 (node tools/fontes.js)
```

Para ajustar números (vida, custos, chances, tetos por família, spawn por local), edite os arquivos em `js/data/`.
