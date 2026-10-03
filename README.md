# Beast Arena — versão para testes (v0.36 · recompensas pelo nível e a curva de XP nova)

Auto battler / gerenciador de equipes tático com monstros gerados por partes do corpo.
Protótipo jogável feito a partir do documento `Beast Arena.txt` e da referência visual `Modelo Visual.mp4`.

**Na v0.36 a experiência, o ouro, os cristais e o DNA passaram a depender do nível.** Quanto maior o nível do monstro enfrentado ou da missão, maiores e mais raras as recompensas: o ouro e o DNA de cada vitória crescem com o nível do inimigo (um Alfa do 1 dá 28 de ouro e 4 de DNA; do 50, 349 e 20; do 99, 910 e 40), qualquer vitória a partir do nível 6 pode dar **cristais**, com mais chance quanto maior o nível (~14% contra um Alfa do 90; contra treinador, o dobro; contra chefe já vencido, o triplo), os achados ficam melhores (o Tônico dá lugar ao Elixir e à Semente da Vida e, do 20 em diante, caem poções, a Harmonia do 50) e **cada missão tem um nível** que decide o prêmio (XP para a equipe, ouro, DNA e cristais). A **curva de XP** foi refeita pelas horas batalhando pedidas: 1→20 em ~2 h, 20→40 em ~4 h, 40→60 em ~6 h, 60→80 em ~10 h, 80→90 em ~15 h e 90→100 em ~30 h — o 1→2 sai numa vitória e o 90→91 pede ~77 vitórias contra Alfas do 90 (o 99→100, ~265). E **docilizar vai só até o 90**: um monstro do 91 ao 100 vem no 90, com os atributos do 90, e o resto se sobe farmando. Detalhes em [Recompensas pelo nível e a curva de XP nova (v0.36)](#recompensas-pelo-nível-e-a-curva-de-xp-nova-v036).

**Na v0.35 a Caçada aos Soberanos ficou igual para todos e ganhou o seu lugar na aba Eventos.** O chefe do dia agora é **o mesmo para todos os jogadores** (o mesmo Soberano, com as mesmas cores; cada um continua caçando sozinho, com até 3 monstros): o sorteio de cada ciclo de 17 dias é um só para o servidor inteiro, então dá para combinar estratégias com os amigos. E, depois de vencer A Verdade pela primeira vez, a caçada fica **para sempre na aba Eventos** (menu do canto do mapa › Eventos), em primeiro, com um **banner animado do chefe de hoje**: cada um dos 17 chefes tem a sua cena em pixel art (a lua cheia atrás do Rei Espectral, o eclipse atrás do Arauto, o núcleo da terra atrás da Tartaruga-Mundo, chuva e raios no Pico da Tormenta, aurora e nevasca na Colina Nevada, lava rachada no Vulcão...) com o próprio chefe animado (respirando, batendo as asas, os anéis de A Verdade girando), o nível e o tipo. O cartão abre o painel da caçada (que também ganhou o banner) e o aviso do menu acende enquanto a caçada de hoje não foi feita. Detalhes em [A Caçada na aba Eventos (v0.35)](#a-caçada-na-aba-eventos-v035).

**Na v0.34 os selvagens ficaram mais fortes e docilizar passou a depender do nível.** Os monstros dos mapas estavam fracos demais: no mesmo nível, uma equipe sem plano vencia ~77% das vezes e uma planejada ~90%. Agora o **Alfa e os bandos têm 30% a mais** (vida ×1,3 e dano ×1,14) e o Alfa vale mesmo por 3 monstros: no mesmo nível, 3 monstros sem plano vencem ~54% e uma equipe planejada ~76% (o Bosque e o Rio continuam um pouco mais fáceis; das Ruínas em diante, mais difíceis). E a **docilização pesa pela diferença de nível com o seu monstro mais forte na luta**: no mesmo nível a chance vale **×1,6**, cada nível abaixo soma 0,1 (até **×2,2**) e **cada nível acima corta a chance pela metade**. No começo do jogo, com a Poção Dócil, um monstro comum do seu nível passa de ~29% para ~46% de chance; 5 níveis acima da sua equipe, cai para ~1,4%: ninguém pula etapas docilizando monstros fortes demais. A escolha da equipe, a lista do bando e a janela de docilizar mostram a conta. Detalhes em [Selvagens mais fortes e docilização pelo nível (v0.34)](#selvagens-mais-fortes-e-docilização-pelo-nível-v034).

**Na v0.33 a Caçada aos Soberanos virou diária, o treinador anda na hora e quem voa passa por cima de tudo.** Depois de vencer **A Verdade** pela primeira vez, abre a **Caçada aos Soberanos**: todo dia um chefe do vale (qualquer um dos 11 Soberanos ou dos 6 Bosses Globais, sorteado pelo servidor para você) volta no **nível 90**, só para você. Vá até o mapa dele (o Diário mostra qual é e a seta dourada leva até lá), escolha até 3 monstros e cace: cada tentativa gasta **60 de energia** e é **um chefe por dia** (perder não acaba a caçada; vencer, sim). O prêmio é o da caçada (4.000 de ouro, 30 cristais e 5 insígnias) com os materiais do chefe, XP, DNA, receita e o que o Caçador extrai, e dá para **docilizá-lo com a poção especial: ele vem já no nível 90**. Os Bosses Globais, feitos para grupos, ganharam uma versão com menos vida e menos dano para a caçada solo, e todos os chefes foram calibrados no nível 90 (`node tools/sim-chefes.js 30 --cacada`). A missão antiga (vencer os 8 Soberanos de novo) saiu; o título "Lenda do Vale" agora vem com 30 caçadas, e há conquistas para a primeira e para caçar todos os 17. **O treinador não atrasa mais:** antes ele só começava a andar quando a resposta do servidor chegava (a ida e a volta pela rede, 100 a 300 ms no celular) e, ao soltar o joystick, ainda andava mais um pouco; agora o aparelho calcula o mesmo caminho que o servidor e anda na hora, e segue o caminho do servidor quando ele chega, sem voltar nem pular (quem decide continua sendo o servidor). E com uma **montaria que voa** (Grifo, Fênix e Grande Fênix) dá para **voar por cima de árvores, pedras, casas, penhascos, lava e nuvens**: voando, ela passa por cima de tudo e pode parar no ar em cima de um obstáculo; descer ali pousa no chão livre do lado. Detalhes em [Caçada aos Soberanos diária, passo na hora e voo (v0.33)](#caçada-aos-soberanos-diária-passo-na-hora-e-voo-v033).

**Na v0.32.1 montar ficou simples.** Antes era preciso equipar a sela na Bolsa e depois montar em outra tela (Profissões › Equipamento). Agora **"Montar"** numa sela da Bolsa já equipa e monta, e um **botão da montaria** no canto do mapa, ao lado do menu, monta e desce com um toque (sem sela equipada e com mais de uma na bolsa, ele pergunta em qual montar). Descer deixa a sela equipada para o próximo toque. O tutorial ganhou a dica "Sua montaria", que aponta o botão, e a do barco, as falas da Artesã Iolanda e do Mateo e a ficha do Barco de Madeira ensinam o caminho novo; dicas cujo destaque fica embaixo de uma janela aberta (como a Recompensa diária) agora esperam a janela fechar.

**Na v0.32 a história dobrou e o mundo vai até o nível 100.** Depois que o Sino volta a tocar, a canção dele volta do oeste ao contrário, e a segunda parte da história, **A Canção Verdadeira** (capítulos 9 a 13), leva o jogador atrás do Doutor Mortimer por **cinco terras novas**: a **Colina Nevada** (51–58), o **Laboratório Destruído** (59–66), o **Núcleo da Terra** (67–74), **O Paraíso** (75–82) e **O Vazio** (83–100), com NPCs, diálogos, missões, treinadores, arenas e recursos de profissão próprios. São **cinco chefes novos**, cada um com uma prova pedida pelo dono do jogo e mais épico que o anterior: o **Tigre da Nevasca** e a **Couraça de Gelo**, que só quebra com muitos golpes rápidos (senão a nevasca leva 99% da vida de todos); a **Quimera Ômega**, que foge o tempo todo numa câmara cujo ar envenena sem parar; a **Tartaruga-Mundo**, cujo golpe quase mata um alvo e, se derrubar, repete na hora no próximo (Provocar salva); a **Baleia Celeste**, Boss Global com muita vida que chama os **ecos dos outros chefes** para lutar com ela; e, no fim, **A Verdade** (nível 90, em grupo): um olho gigante que flutua no meio de **anéis que giram cada um para um lado, longe do olho**, e que não mudam de rumo quando ela vira (só o olho vira); cada golpe dela tem um dano sorteado e, quanto menos vida ela tem, maior a chance de um dano imenso: só escudos seguram. A história agora leva ~37 h de jogo de graça (o dobro), e levar uma equipe do 1 ao 100 continua levando ~70 h (~37 h pagando). Detalhes em [A Canção Verdadeira: do 51 ao 100 (v0.32)](#a-canção-verdadeira-do-51-ao-100-v032).

**Na v0.31 chegou o primeiro evento: o Festival da Pesca.** Pescando no mapa (a coleta do Pescador) dá para achar a **Minhoca Dourada** — bem mais fácil nos recursos raros — e cada minhoca é uma fisgada no **mini game de pesca, a mesma mecânica do Stardew Valley**: segure para subir a barra verde (ela tem peso, inércia e quica nas pontas), mantenha o peixe dentro dela até a medida encher, cuide do baú do tesouro que aparece às vezes e não deixe a medida esvaziar. São 12 espécies, cada uma com o seu jeito de nadar (misto, dardo, suave, que afunda, que flutua) e a sua dificuldade; quanto melhor o peixe (espécie, tamanho com que chega e pescaria perfeita), mais pontos na **trilha do festival**, grátis e premium como a do passe. No fim da trilha: o **Traje do Mestre Pescador** (colete cheio de bolsos e chapéu de pescador) e a **receita da sela da Dama das Águas**, a serpente marinha que nada, para Domador nível 1, sem requisito. Tudo com visual próprio (cena do pôr do sol no lago com bandeirinhas, píer e peixes pulando, a moldura de madeira do mini game, a coleção com as silhuetas que faltam) e um **calipso animado** de trilha sonora. O mapa ganhou um **botão de menu** no canto que abre **Eventos, Chat, Emotes e Log** e um **joystick**, que vem ligado desde o começo (v0.31.1), no centro do pé da tela, logo acima da aba Diário, e vai para onde você quiser (Configurações › Mudar posição). E o prêmio premium do nível 1 do Passe de Temporada agora é a **Grande Fênix**, montaria exclusiva que voa e é a mais rápida do jogo. Detalhes em [Festival da Pesca, eventos, Grande Fênix e joystick (v0.31)](#festival-da-pesca-eventos-grande-fênix-e-joystick-v031).

**Na v0.30 os itens ganharam cara e as missões, direção.** Todo item do jogo tem um **ícone em pixel art** (poções em frascos próprios, cada recurso pela categoria e pela cor do nível, ferramentas pelo metal, receitas com o pergaminho no canto, comidas pelo prato, joias pelo metal e pela gema), com a moldura na cor da raridade, em todas as listas: bolsa, Empório, Oficina, fabricação, equipamento, Loja de Cristais, Mercado, troca, correio, prêmios de missão, conquista, diária e luta. Selas e trajes mostram **a montaria e você vestido** antes de comprar. O **Passe de Temporada** foi redesenhado: nível e barra em destaque, o próximo prêmio, **como subir de nível** (quantos pontos cada atividade dá e quantas vezes por nível), o que o premium soma, **"Pegar tudo"** e a trilha com os ícones, que abre no nível de agora; cada vitória mostra os pontos ganhos. A **aura** comprada já entra em uso e aparece embaixo de você no mapa e dos seus monstros nas lutas (antes ficava guardada e quase não se via). As 6 profissões de fabricação ganharam **10 receitas cada** (60 no total), todas com efeito de verdade: pratos de dois atributos e caldos que revivem a equipe, frascos de energia e elixires de XP, ouro e DNA, joias de dois efeitos, petiscos que ajudam a docilizar e tintas para os monstros, 10 trajes novos e ferramentas reforçadas e de mestre. E a missão acompanhada ganhou uma **seta dourada** no mapa: em cima do alvo quando ele está à vista, na borda da tela quando não, e, se o alvo é em outro mapa, para o portal do caminho. Detalhes em [Ícones, passe, receitas e a seta das missões (v0.30)](#ícones-passe-receitas-e-a-seta-das-missões-v030).

**Na v0.29 a água virou lugar de verdade.** Montaria que **nada ou voa** anda na água funda (Tartaruga, Peixe-Voador e Dragão nadam; Grifo e Fênix voam por cima, e paradas sobre a água continuam no ar). Os **Peixes só aparecem na água**: nascem e passeiam na água funda das áreas, aparecem nadando (meio corpo embaixo d'água, com anéis em volta) e, perto da margem, dá para enfrentá-los da margem; longe dela, só pela água. A **Dama das Águas mora no meio do Lago Cristalino**, longe de qualquer margem. Para chegar até ela vem o **Barco de Madeira**, a montaria da nova missão-tutorial das profissões: a Artesã Iolanda ensina a coletar (machado e picareta), aprender uma receita e fabricar o casco na bancada, e entrega o barco no fim. O capítulo 2 pede o barco antes da Dama. Os mapas de água cresceram sem ser refeitos: o **Rio Cristalino** ganhou o Lago Cristalino ao norte (48x34 virou 48x50, com uma ilha e uma ilhota de pedra) e o **Pântano Sombrio** a Lagoa Escura a leste (44x34 virou 62x34, com passarela, tablado de lama e ilhotas). Detalhes em [Água, Barco de Madeira e o tutorial das profissões (v0.29)](#água-barco-de-madeira-e-o-tutorial-das-profissões-v029).

**Na v0.28.2 duas partes de baixo trocaram por outras que combinam mais com a raça.** As Pernas de Pedra dos elementais viraram **Raízes Elementais**: raízes do próprio elemento penduradas embaixo do corpo (lava com veios de fogo e a gota em brasa, fios d'água pingando espuma, raios que se ramificam e raízes de pedra com cristais na ponta), que balançam juntas no andar. O Pedestal dos deuses virou a **Lótus Sagrada**: o deus flutua sobre uma flor de lótus de três anéis de pétalas rosadas, com o miolo de ouro, duas folhas redondas e o brilho divino embaixo. As habilidades das duas partes continuam as mesmas. Detalhes em [Ajustes da v0.28.2](#ajustes-da-v0282).

**Na v0.28.1 vieram os ajustes pedidos depois da v0.28.** O **Corpo de Serpente** dos répteis rasteja como a Dama das Águas (o corpo todo no chão em S, com a onda correndo até a cauda, e a frente erguida como uma naja), o Espectro Serpente dos fantasmas deu lugar à **Noiva Fantasma** (corpete com botões de pérola, gola alta de renda, mangas bufantes, saia em sino com babados e o véu esvoaçando atrás), que encaixa com todas as cabeças, braços e partes de baixo, a **Árvore Sagrada** virou um **ente (Treant)** (tronco de casca como torso, rosto com testa pesada, olhos acesos e barba de musgo, galhada com tufos de folhas, braços de galho e raízes) e **todos os elementais flutuam**: as Pernas de Pedra viraram blocos soltos presos pela luz do elemento (e, na v0.28.2, Raízes Elementais), a Base Sólida virou uma ilha de pedra flutuando, e o andar é uma onda no ar (o corpo sobe e desce e as partes balançam juntas), sem passadas. Detalhes em [Ajustes da v0.28.1](#ajustes-da-v0281).

**Na v0.28 várias raças e seis chefes ganharam visual novo, e quem tem mãos bate e conjura com as mãos.** Golpe e conjuração deixaram de parecer cabeçada ou mordida: a mão da frente vai até o alvo na altura do peito (o ombro avança junto) e a outra recua; na conjuração as duas vêm para a frente, abertas, com a luz do elemento entre elas (Réptil de braços, Lobisomem, Gatuno, fantasmas, deuses, humanoides, aberrações com garras, pinças e seringas, elementais e os chefes de mãos). Os **Deuses** viraram anjos de verdade: o Corpo Divino é um anjo guerreiro no estilo da Kayle (couraça de ouro, asas de lâminas brancas e a espada de luz nos Braços Dourados), o Colosso é um titã caído no estilo do Aatrox (armadura escura, núcleo aceso e asas de membrana), o Seráfico é o anjo bíblico (um olho gigante dentro de anéis de ouro cheios de olhinhos, com seis asas), a Árvore Sagrada ganhou rosto (e virou um ente na v0.28.1) e o Estelar é um anjo caído no estilo da Morgana (céu noturno no manto e asas rasgadas do vazio). As **Aberrações** são experiências de laboratório que deram errado (retalhos de carne costurados, parafusos, frascos e mangueiras de mutagênico verde, a aranha com o abdômen num pote de vidro, a gosma que fugiu do béquer quebrado). Os **Elementais** são o próprio elemento (bola de fogo de carinha malvada, aglomerado de bolhas d'água, bola de plasma, asteroide, golem de magma, de água, de metal ou de pedra, tornado de fogo, tromba d'água, redemoinho de areia, nuvem de trovões, obelisco de obsidiana, pilar de gelo, torre de tesla, menir e os cristais). Também mudaram o **Corpo de Serpente** (uma naja de verdade; rasteja desde a v0.28.1), o **Lobo** e o **Buldogue**, o **Gato**, o **Guepardo** (com a Cabeça de Pantera) e a **Esfinge**, os **cinco corpos de fantasma**, um retrabalho leve dos **Humanoides** e das cabeças dos **Míticos**, e os chefes **Titã de Basalto**, **Arauto do Eclipse**, **Hidra do Brejo**, **Guardiã da Alvorada** (que agora voa e é no estilo da Kayle, com a espada de fogo), **Rei Espectral** e **Senhor das Brasas**. Detalhes em [Visual novo das raças e dos chefes (v0.28)](#visual-novo-das-raças-e-dos-chefes-v028).

**Na v0.27 os monstros que voam batem as asas como os de verdade.** Antes, a asa era uma placa dura girando em volta de um ponto (no Dragão da Tormenta e na Fúria dos Céus o cotovelo e o punho só subiam e desciam, e os ossos esticavam e encolhiam) e o corpo ficava parado no ar. Agora cada asa tem **ombro, cotovelo e punho, com os ossos sempre do mesmo tamanho**, e a batida tem **6 quadros** (eram 3): no alto as asas ficam quase em pé e abertas; descem esticadas, varrendo para a frente, com a ponta entortando para cima pela resistência do ar; embaixo ficam abaixo do corpo e à frente; e sobem **dobradas em Z** (o punho vai na frente e a mão vem arrastada), abrindo de novo só no alto. **O corpo acompanha:** sobe no fim da descida, afunda na subida e empina de leve; a cabeça fica mais parada que o corpo e a cauda vem atrasada. Vale para as aves que voam, os míticos alados (asa de dragão com dedos e membrana, emplumada e rúnica), o deus de Asas Seráficas (as asas saíram das mãos e foram para as costas), os dois chefes alados (a Fúria dos Céus agora voa de corpo deitado, garras recolhidas e cabeça de nível) e as montarias aladas (Grifo e Fênix). Detalhes em [Batida de asa de verdade (v0.27)](#batida-de-asa-de-verdade-v027).

**Na v0.26 a vila cresceu, o centro virou uma praça e a vila ganhou coleta de nível 1 em lugares próprios.** O mapa passou de 44×34 para **56×44 células** para tudo ganhar espaço: cada canto virou um bairro (a Casa de Cura e duas casas a noroeste, a horta e o rio a oeste, o lago no norte, o Empório com as barracas na rua do bosque e o Laboratório logo acima, a pedreira no nordeste, a Oficina e o Coliseu a sudeste) e agora são **4 casas de moradores, uma de cada estilo**. O retângulo de calçamento cinza com o poço no meio deu lugar a uma **calçada portuguesa** (pedrinhas claras com a onda preta, que na beira se desfazem em degradê na terra batida em volta, sem borda reta), com um **mosaico do Sol** de 16 raios no meio, o **chafariz** em cima dele (bacia redonda, taça com jatos e o sol dourado no alto), a estátua, **4 canteiros** com árvores e flores, **4 bancos** e os postes; o Guia Elias fica na frente do chafariz e o poço foi para a horta. A coleta da vila passou de 5 recursos soltos (sem minério) para **8 ao mesmo tempo, todos de nível 1, sorteados com o mesmo peso entre as 4 profissões (em média 2 de cada) e cada um no lugar que combina com ele**: pesca no lago (que ganhou um píer), minério em volta de uma **pedreira** nova no canto nordeste (rocha cortada em degraus com veios de cobre), lenha na clareira das toras ao sul do Coliseu e plantação nos caminhos da horta. Nada nasce na praça nem nas estradas. Detalhes em [Praça da vila e coleta de nível 1 (v0.26)](#praça-da-vila-e-coleta-de-nível-1-v026).

**Na v0.25 cada construção da vila tem a sua cara.** A **Casa de Cura** virou uma clínica branca de telhado verde-água, com o coração com a cruz no frontão, porta de vidro sob a marquise, janelas de arco com floreiras e canteiros de ervas; o **Laboratório** é de pedra azulada com frisos de cobre, cúpula de vidro com algo crescendo lá dentro, chaminé soltando fumaça verde, antena, a placa da hélice de DNA e uma escotilha de líquido borbulhando; o **Empório** tem fachada de loja com a tabuleta pintada (moeda, poção e saco), toldo listrado sobre vitrines cheias, a placa da moeda pendurada e um barril de maçãs na porta. As **casas dos moradores** ganharam 4 estilos (enxaimel com telha de barro, pedra com ardósia e hera, cabana de toras com alpendre e taipa com sapê) que nunca se repetem no mesmo mapa e combinam com o bioma, e as duas barracas de feira ficaram de cores diferentes. Por dentro também: azulejo, leitos e armários de remédios na Casa de Cura; piso de aço, paredes de chapa com cano de cobre e tanques de cultivo no Laboratório; prateleiras de poções, sacos de grão e queijos no Empório. Detalhes em [Vila com construções próprias (v0.25)](#vila-com-construções-próprias-v025).

**Na v0.24 a experiência depende da diferença de nível.** Cada vitória compara o nível de cada inimigo com o do **monstro mais fraco da sua equipe que lutou**: cada nível que o inimigo estiver abaixo dele tira 20% da experiência (**5 ou mais abaixo: nenhuma**); acima, a experiência vem inteira até 5 níveis e **cai 10% por nível** depois disso (uma equipe de nível mínimo 10 contra um monstro de nível 16 ganha 10% a menos; no teto das lutas, 10 acima, a metade). Vale para selvagens (cada monstro do bando conta), treinadores e chefes (no Boss Global, para cada jogador com os monstros que ele levou); ouro, DNA e itens não mudam. A tela avisa antes da luta (escolha da equipe e painel do chefe), explica no resultado e, **no mapa, o nível aparece em cinza** quando aquele monstro não dá experiência a nenhum monstro da sua equipe (e apagado quando dá menos). Com o conteúdo de agora (selvagens até o 50) a experiência acaba perto do **nível 55** (~25 h de jogo de graça); o Arauto do Eclipse (56, em grupo) ainda rende até o 60. O alvo do 1 ao 100 (~70 h de graça e ~35 h pagando) passa a depender das regiões acima do 50: com a escada continuando no ritmo da história, a curva de agora dá ~79 h e ~41 h. Detalhes em [Experiência pela diferença de nível (v0.24)](#experiência-pela-diferença-de-nível-v024).

**Na v0.23 as regiões viraram uma escada do nível 1 ao 50.** Antes as faixas se misturavam (bosque 1–6, rio 3–8, pântano 5–10... santuário 20–30) e a história acabava no 30. Agora cada região começa no nível em que a anterior termina: **Bosque 1–7, Rio 8–13, Pântano 14–19, Montanha 20–25, Planície 26–31, Vulcão 32–37, Ruínas 38–43 e Santuário 44–50**, com as áreas da entrada no nível de quem chega, as do fundo de 4 a 6 níveis acima e o **Soberano no topo** (7, 13, 19, 25, 31, 37, 43 e 50). Os treinadores acompanham a região, e os **Bosses Globais** ficam um pouco acima de quem acabou de abri-los (Hidra 34, Titã 46, Dragão 52 e o Arauto do Eclipse, o desafio final, 56). A história leva **do 1 ao 50 em ~19 h de jogo** de graça (~11 h pagando): é o mesmo tempo em que o 50 chegava antes, só que agora todo de conteúdo, sem farmar o Santuário. O 1→100 continua em ~70 h de graça e ~36 h pagando (a curva de XP pede mais depois do 50), e ouro e DNA por nível foram ajustados para a história mais longa não inflar a economia. Detalhes em [Progressão até o nível 50 (v0.23)](#progressão-até-o-nível-50-v023).

**Na v0.22 as montarias ficaram únicas e a coleta ganhou animação.** As 12 selas trazem criaturas próprias (Lobo Cinzento, Lagarto Corredor, Ave Corredora, Lince, Tartaruga do Rio, Lobo Alfa, Tigre de Guerra, Peixe-Voador, Grifo, Dragão Celeste, Unicórnio e Fênix), com o treinador sentado na sela, passo próprio de cada uma, nado e voo; cada profissão tem o seu golpe (picareta, machado, enxada, vara de pesca) com partículas e sons, e o bumerangue do Caçador passa pelos monstros vencidos no fim da luta. Detalhes em [Montarias únicas e animações de coleta (v0.22)](#montarias-únicas-e-animações-de-coleta-v022).

**Na v0.21 o ritmo de progressão foi medido e ajustado.** Levar um monstro do nível 1 ao 100 leva umas **70 horas de jogo** para quem joga de graça (uma semana de ~10 h por dia) e umas **35 horas** para quem tem o **Passe de Temporada premium e a assinatura**, que agora dão **+50% de experiência cada** (juntos, o dobro) para os monstros e para as profissões. Uma profissão do nível 1 ao 10 leva umas **100 horas** de graça e **50 horas** pagando. Para isso: a curva de XP ficou mais longa depois da história (do nível 30 em diante), a experiência dividida castiga menos a equipe (sozinho 100%; com 3 monstros, 75% para cada, antes 41%), a revanche contra treinador dá metade da experiência, o XP das profissões cresce mais a cada nível, cada receita rende o XP de coletar os ingredientes dela e a energia de coleta não sobe mais com o nível. **A história continua com o mesmo ritmo** (~12 h de jogo). Tudo medido pelo novo `npm run sim-ritmo`. Detalhes em [Ritmo de progressão (v0.21)](#ritmo-de-progressão-v021).

**Na v0.20 chegaram as profissões.** Todo treinador pode aprender as **11 profissões** e levar cada uma do nível 1 ao 10. As de **coleta** — Mineiro (picareta), Lenhador (machado), Fazendeiro (enxada) e Pescador (vara de pesca) — pegam os **recursos que nascem pelos mapas** (cada canal tem os seus; quanto mais longe da vila, maior o nível): toque num recurso e espere de 1 a 60 segundos, conforme a raridade (Comum, Incomum, Raro, Épico e Lendário) e o nível; cada recurso gasta um pouco de energia, aceita alguns jogadores diferentes e, coletado por completo, dá lugar a outro 30 segundos depois. O **Caçador** (bumerangue) extrai couro, lã, carne, ossos e pelagens de cada selvagem vencido, docilizado ou não. As de **fabricação** — Cozinheiro (comidas que curam, revivem ou dão bônus nas lutas que não são PvP), Fabricante de Poções (as poções de docilização, inclusive duas que só ele faz), Joalheiro (anéis e colares: mais docilidade, regeneração fora da luta, coleta mais rápida...), Domador (**selas: a montaria aparece no mapa, corre mais e algumas nadam na água funda**), Alfaiate (**skins** com roupas novas) e Ferreiro (as ferramentas de todo mundo) — fazem receitas na **bancada da Oficina das Profissões**, nova na vila (Artesã Iolanda). Ferramenta e receita só até o nível da profissão; uma ferramenta de nível N coleta até o nível N. Tudo das profissões pode ser vendido, trocado e negociado no **Mercado de Jogadores**, que ganhou a aba *Itens*. Detalhes em [Profissões (v0.20)](#profissões-v020).

**Na v0.19 o nível pesa igual em toda luta.** Para cada nível de diferença entre dois monstros, quem está acima causa **+10% de dano** e quem está abaixo, **−5%** (até 10 níveis: no máximo o dobro e a metade), na natureza, contra treinadores e chefes, no Coliseu e no duelo, e também nos golpes dos chefes e nos danos ao longo do tempo. E **ninguém enfrenta um monstro mais de 10 níveis acima do seu monstro mais fraco**: no mapa o nível de quem está fora do alcance aparece em vermelho, a escolha da equipe marca *FRACO DEMAIS* quem não pode entrar, e o servidor confere em toda luta. O **duelo** virou convite: toque em qualquer jogador do mapa (não precisa chegar perto) e desafie; o duelo não dá XP nem mexe na vida dos monstros, a **vitória aparece no chat de todos** e fica guardado o **placar** de vitórias e derrotas contra cada jogador (no convite, no fim do duelo e no perfil). E quem não quer ser incomodado liga o **Não perturbe** nas Configurações: sem convites de duelo nem sussurros. Detalhes em [Diferença de nível, teto das lutas e duelos (v0.19)](#diferença-de-nível-teto-das-lutas-e-duelos-v019).

**Na v0.18 cada raça tem uma função primária e uma secundária.** Os Peixes são suporte de buffs e debuffs (conjuram e recuperam energia muito rápido, mas curam pouco) e aplicam a **Toxina**, um dano fixo que se acumula e no fim da luta pesa muito; as Aves são atiradoras de crítico e aceleram a equipe; os Répteis lutam com escudos em si mesmos e envenenam pela vida atual; os Caninos roubam vida e atordoam e silenciam; os Felinos são assassinos de crítico e de velocidade de ataque; os Fantasmas matam aos poucos com dano ao longo do tempo e espalham medo e lentidão; os Deuses curam e seguram a linha; as Aberrações são tanques que derrubam tanques; os Elementais são magos que enfraquecem; os Míticos atiram e conjuram; e os Humanoides fazem um pouco de tudo. São **27 habilidades novas** para essas funções. **Todo monstro aplica efeitos nos chefes** (acabou a regra de só quem leva a função-chave). **Os traços ditam a IA**: o traço principal é o cérebro do monstro (o Estrategista sempre interrompe quem conjura, o Protetor fica entre o aliado frágil e a ameaça, o Vingativo persegue quem derrubou um amigo...). Na luta há uma aba **Estatísticas** (quem causou mais dano, quem curou mais, quem recebeu mais...), e **o nome da habilidade não aparece mais sobre a cabeça**: cada habilidade tem o seu **visual próprio**, pelo tipo e pelo elemento (o sopro de fogo solta chamas em cone; o de água, um jorro; o elétrico, raios), e as reações e os Ataques Combinados também. E dá para **ver cada habilidade em ação antes de escolher ou comprar**: o botão *Ver em ação* da ficha abre uma mini-luta com o próprio monstro usando a habilidade, e o Laboratório mostra a habilidade nova em ação antes de pagar o DNA. Detalhes em [Raças com função primária e secundária, traços que ditam a IA e o visual de cada habilidade (v0.18)](#raças-com-função-primária-e-secundária-traços-que-ditam-a-ia-e-o-visual-de-cada-habilidade-v018).

**Na v0.17 nenhuma habilidade é igual entre raças.** Cada raça tem a sua versão de cada habilidade (498 versões), com o nome da raça e a biologia dela na mecânica — a Investida Lupina caça o ferido, a Investida Abissal conjura rápido, a Investida Primordial vira dano elemental, a Investida Divina cura o aliado mais ferido. **Curas e escudos ganharam categorias**: a cura de alvo único é a maior, a cura em vários alvos dá um pouco menos em cada um, o escudo de alvo único é quase o dobro de uma cura mas some em alguns segundos, e o escudo em área (a nova **Redoma**) é menor; no geral as curas ficaram mais fracas. **Buffs e debuffs pesam mais** (Defesa Reduzida, Enfraquecido, Marcado, Acelerado, Enfurecido...), e **dá para ver qual habilidade foi usada**: o nome aparecia num balão sobre quem usa, com cor e ícone da categoria (na v0.18 o balão deu lugar ao visual da própria habilidade), e cura, escudo, buff e debuff têm efeitos próprios. A **energia** segue a conta dos jogos chineses (240 por dia, custos menores, recarga paga de preço crescente e **missões diárias** que dão o dobro da energia base), e cada **Soberano** nasce com as suas cores (6 variações por criatura, com um toque próprio), iguais no mapa, na luta e depois de docilizado. Chefes e selvagens recalibrados. Detalhes em [Habilidades únicas por raça, curas e escudos por categoria e energia nova (v0.17)](#habilidades-únicas-por-raça-curas-e-escudos-por-categoria-e-energia-nova-v017).

**Na v0.16 cada chefe pede uma equipe diferente.** Os chefes ganharam 6 provas novas — **Espinhos** (quem bate de perto apanha de volta), **Forma Etérea** (o dano físico quase não entra), **Miasma** (a cura da equipe cai muito), **Silêncio** (sem especiais), **Imparável** (nem o golpe carregado se interrompe) e **Caçada** (salta em quem tem menos vida, passando por cima do tanque) — e cada prova tem **uma resposta, a função-chave** (Paralisia, Cura, Cura contínua, Purificação, Proteção, Ferimentos, Quebra de defesa, Enfraquecimento, Tiro e Magia). Cada **raça tem só 3 a 5 funções-chave**; as outras são as fraquezas dela (os Peixes curam, purificam e enfraquecem, mas não paralisam, não protegem, não ferem e não quebram defesa), então nenhuma raça resolve tudo e cada chefe pede uma mistura diferente de raças. Chefes **resistem a controle fora do golpe carregado** e só sentem o efeito de uma prova vindo de quem tem a função-chave: atordoar e silenciar não resolvem mais todos os chefes, e um crítico que sangra ou uma reação de elemento não viram atalho. A ficha do monstro, o painel do chefe e o diário mostram forças, fraquezas e o que falta na equipe. As curas foram reequilibradas: antes só a Luz Curativa segurava um chefe, agora a Canção Serena, a Chuva Curativa, o Renovar e a Barreira têm cada uma o seu papel. Também nesta versão: **monstros voadores voam** (asas batendo, sombra no chão), a **Dama das Águas** virou uma serpente inteira rastejando, as **poças embaixo dos chefes** sumiram e a **morte** ganhou animação de verdade (o monstro desaba; o chefe tem uma queda cinematográfica). Detalhes em [Chefes que pedem equipes diferentes, voo e morte nova (v0.16)](#chefes-que-pedem-equipes-diferentes-voo-e-morte-nova-v016).

**Na v0.15 os chefes viraram criaturas únicas.** Os 12 chefes agora são criaturas inteiras, feitas à mão, sem a biologia de partes: o Dragão da Tormenta é um dragão completo, a Dama das Águas uma serpente marinha, a Hidra tem cinco pescoços, o Colosso e o Titã são gigantes de pedra. Todos lutam no **porte enorme**, com animações próprias e um **kit de 4 habilidades** só dele; a luta de chefe ganhou apresentação, barra de chefe com as fases e aviso no golpe carregado, as passadas fazem a tela tremer e o chefe só pisca quando recebe um efeito (não a cada golpe). Docilizado, o chefe fica bem menor, com as versões equilibradas das habilidades, e o Laboratório não muda o corpo dele. Também nesta versão: **estrelas das partes** (1★ a 5★ por tipo de parte, com DNA), **fichas de habilidade** no estilo dos MOBAs (alcance e área em px, conjuração, empurrões e a regra de escala), o **painel de atributos** em ícones com a faixa da raça (também na docilização, com tamanho e peso em números) e o arquétipo dos **Peixes** (rápidos, com pouca Força e pouco Elemento). Detalhes em [Chefes únicos, estrelas das partes e fichas (v0.15)](#chefes-únicos-estrelas-das-partes-e-fichas-v015).

**Na v0.14 as lutas ficaram muito mais variadas.** São **29 habilidades novas** (131 no total): dano em área (Lança-chamas contínuo, Chuva Elemental, Marca Explosiva, Onda, Terremoto), habilidades que **mexem no cenário** (o Terremoto arremessa as pedras e caixotes por perto, o Desmoronamento deixa pedras no chão, o Jardim Vital faz brotar abóboras, o Totem Elemental atira sozinho), curas novas (Chuva Curativa, Doação de Vida, Casulo, Coração Generoso), efeitos negativos (Confundir, Praga contagiosa, Nuvem de Esporos com Ferida Profunda, Estrepes, Teia) e **roubo de vida** (Mordida Vampírica, Toque Vampírico, Ceifar, Sede de Sangue, Pacto de Sangue). As habilidades de área **deixam o chão com o efeito do elemento** — o Lança-chamas faz o chão pegar fogo e incendeia arbustos — e os chãos reagem entre si (fogo na água vira vapor, terra na água vira areia movediça, eletricidade numa poça eletrifica a poça inteira). O cenário ganhou **14 objetos novos**: mureta e barricada que seguram tiros, sacos de areia e barris que quebram em áreas (areia, poça, óleo que pega fogo), barril de pólvora e cristal instável que explodem em cadeia, cupinzeiro que vira buraco, colmeia, ânfora sagrada, gêiser, cogumelo de esporos, pilar rachado que desaba e arbusto espinhoso — e a IA atira nos barris perto dos inimigos. E os selvagens agora também andam em **bandos** de 3 a 6 com um líder (com a mesma dificuldade do Alfa, só um jeito diferente de lutar), que aparecem no mapa como o líder com dois companheiros agrupados e uma pegada com o tamanho do bando. Detalhes em [Habilidades novas, cenário vivo e bandos (v0.14)](#habilidades-novas-cenário-vivo-e-bandos-v014).

**Na v0.13 a build ficou livre e a dificuldade ganhou metas claras.** A **função** (Tanque, Suporte, Atacante, Atirador, Controlador) não vem mais do corpo nem dá atributos: ela sai da **build** — as habilidades que você escolhe no leque de cada parte (no Laboratório, sem sorteio), os traços e os reforços de DNA. Um corpo de Tartaruga pode virar tanque, suporte ou atacante; 29 partes ganharam opções de outras funções para toda família conseguir montar qualquer papel. **Esquivar ficou especial**: só esquiva quem tem biologia, traço ou habilidade para isso, e a velocidade pesa. E a dificuldade foi calibrada para as metas do projeto (selvagens: 60/75/95% sem plano e 75/95/99% planejado; chefes: 1/5/15% sem plano e 50/75/99% planejado, com 10 níveis abaixo, no mesmo nível e 10 acima), com uma vantagem por diferença de nível e a Formação valendo o dobro contra chefes. Detalhes em [Build livre, esquiva e dificuldade (v0.13)](#build-livre-esquiva-e-dificuldade-v013).

**Na v0.12 chegaram a energia e as compras novas.** A **energia** limita só as atividades especiais: cada Soberano gasta 20, cada Boss Global 30 e cada luta no Coliseu 10 (no lugar das entradas diárias). Explorar, lutar na natureza e contra treinadores e seguir a história nunca gastam. Ela volta sozinha (1 a cada 6 min, até 100) e também vem da recompensa diária, do passe e da Recarga de Energia (cristais). Novidades para comprar: **Passe de Temporada** (30 níveis com trilha grátis e premium, pontos por jogar), **Assinatura mensal** pela Google Play (energia máxima 150 e recuperação mais rápida, viagem rápida grátis, cristais na diária e o Nome de Assinante), **cosméticos** (cor do nome no mundo e aura dos monstros nas lutas) e **viagem rápida** para lugares já visitados. Tudo conferido pelo servidor. Detalhes em [Energia, passe e assinatura (v0.12)](#energia-passe-e-assinatura-v012).

**Na v0.11 o combate ficou estratégico: planejar a equipe vale mais que subir de nível.** Cada monstro tem uma **função** (Tanque, Suporte, Atacante, Atirador ou Controlador, definida pelo corpo), e tanque + suporte + dano na mesma equipe formam a **Formação Completa**. São 16 traços com efeitos de verdade, 102 habilidades bem diferentes entre si (provocar, proteger um aliado, muralhas, ganchos, armadilhas, vórtices, contra-golpes, espelhos, esquivas...), 9 reações elementais, **ressonância** entre monstros do mesmo elemento e **ataques combinados** entre elementos diferentes. O tamanho muda a velocidade, a esquiva ficou visível e controles repetidos rendem menos. O monstro selvagem virou um **Alfa**, que vale por 3 monstros de jogador e ganha comportamentos novos a cada região, e selvagens e treinadores lutam com mais tática nas regiões avançadas. Todo jogador começa com os mesmos **3 monstros iniciais** (tanque, atacante e suporte), entregues pelo tutorial. Criaturas Míticas e Deuses ficaram bem mais raros, os NPCs principais atendem em **estabelecimentos** onde só o seu grupo aparece, e os **chefes andam pelo mapa** (a tela treme quando passam perto). Detalhes em [Combate estratégico (v0.11)](#combate-estratégico-v011).

**Na v0.10 o jogo ganhou a economia completa e ficou pronto para a Google Play.** Três moedas: ouro, **DNA** (mutação e melhorias no Laboratório: atributos, traços e habilidades) e **cristais** (a moeda especial, que acelera: Loja de Cristais, trocas e o **Mercado de Jogadores**, onde ouro, DNA e monstros são vendidos por cristais com preços decididos pelos próprios jogadores). Os cristais também vêm em pacotes comprados pela **Google Play**, conferidos pelo servidor. As recompensas das lutas foram rebalanceadas com um simulador, o jogo ganhou um **tutorial** com dicas na hora certa, e os personagens ganharam nomes internacionais. Detalhes em [Economia, tutorial e Google Play (v0.10)](#economia-tutorial-e-google-play-v010) e em [PLAY_STORE.md](PLAY_STORE.md).

**Na v0.9 o mundo ficou de verdade.** A história inteira do Vale da Alvorada (prólogo e 8 capítulos, com missões secundárias), os mapas definitivos da vila e das 8 regiões, 71 NPCs com falas, 30 arenas, e os **chefes** com comportamentos que pedem estratégia: os 8 **Soberanos** (Bosses Regionais, solo) e 4 **Bosses Globais** em covis próprios (só em grupo). Chefes podem ser docilizados, mas só com poções especiais e com chance bem baixa. Detalhes em [O mundo (v0.9)](#o-mundo-v09) e na bíblia do mundo, [HISTORIA.md](HISTORIA.md).

**Na v0.8 o jogo ganhou todos os sistemas base de um MMO**: bolsa com itens que caem dos monstros, loja que compra e vende, bestiário, conquistas e títulos, recompensa diária, correio, amigos, sussurros, grupos, troca e duelo entre jogadores, o **Coliseu** (PvP com ranking e temporadas), os chefes, portais e NPCs que dependem da história, moderação com filtro de palavras e punições, segurança da conta (trocar senha, código de recuperação, apagar conta), cópias de segurança do banco, sons e músicas. Tudo decidido pelo servidor. Detalhes na seção [Sistemas base (v0.8)](#sistemas-base-v08).

**Na v0.7 o mundo virou compartilhado, como num MMO.** Você cria o seu personagem, anda pelos mapas tocando no chão e vê os outros jogadores, com chat e emotes. Os monstros aparecem e passeiam pelos mapas no estilo Wakfu, e os NPCs têm conversas e missões. As batalhas continuam sendo só suas. A base está pronta para a próxima fase: criar os mapas, as arenas, o personagem, os NPCs e a história. O guia do formato e dos editores está em [CONTEUDO.md](CONTEUDO.md).

**Desde a v0.6 o Beast Arena é um jogo online** e nunca roda sem internet. O **servidor é a autoridade**: ele gera os monstros, decide as lutas, as docilizações e as recompensas e guarda o progresso de cada conta. O aparelho só mostra e pede. Isso impede trapaças e é a base para o MMO, o PvP e o ranking. A arquitetura e o roteiro MMO (mundo compartilhado, spawns estilo Wakfu, Bosses Regionais) estão em [ARQUITETURA.md](ARQUITETURA.md).

O jogo foi pensado primeiro para **celular**, em pé ou deitado (v0.5), e pode ser instalado como app; no computador continua igual.

## Como rodar

Precisa do **Node.js 22.5 ou mais novo** (usa o SQLite que vem no Node). A única dependência é o `ws` (WebSocket do mundo em tempo real).

```
npm install        uma vez (instala o ws)
npm start          servidor em http://localhost:8080
npm run dev        o mesmo, com a Arena de Testes, os editores de mapa/arena e as ferramentas (tools/)
npm test           8 baterias: regras e conteúdo, servidor, sistemas (bolsa, social, troca, dicas...), MMO (Coliseu, chefes, moderação), a história completa, a economia (DNA, cristais, mercado, compras), as profissões e os eventos (Festival da Pesca)
npm run sim-chefes taxa de vitória contra cada chefe (equipe sem plano, planejada e planejada com 10 níveis a mais)
npm run sim-estrategia  equipe planejada x equipes sem plano ou mal montadas com mais nível, o Alfa e a tática da IA
npm run sim-economia  o que um jogador ganha e gasta (XP, ouro, DNA, cristais) capítulo a capítulo da história
npm run sim-ritmo  horas batalhando do monstro em cada faixa de nível (1→20 ... 90→100) e da profissão do 1 ao 10, de graça e pagando (alvos 2/4/6/10/15/30 h e 100/50 h)
npm run sim-profissoes  energia, coletas e fabricações de cada nível das profissões e os recursos de cada mapa
npm run admin      administração pelo terminal (cargos, punições, correio, cópia do banco): node tools/admin.js
```

Também dá para usar Docker: `docker build -t beast-arena .` e `docker run -p 8080:8080 -v beast-dados:/app/data beast-arena`.

Abra http://localhost:8080 e crie uma conta. O progresso fica no servidor, no arquivo `data/beast-arena.db` (fora do Git). Abrir o `index.html` com duplo clique não funciona mais: o jogo mostra uma tela explicando que precisa do servidor.

Opções: `--port=8080`, `--host=0.0.0.0`, `--db=caminho.db`, `--content=pasta`, `--trust-proxy` (quando estiver atrás de um proxy HTTPS), `--admins=usuario1,usuario2` (contas que viram administradoras) e `--backups=pasta` (cópias do banco; padrão `data/backups`). Também dá para usar as variáveis `PORT`, `HOST`, `DB_PATH`, `CONTENT_DIR`, `TRUST_PROXY=1`, `ADMIN_USERS`, `BACKUP_DIR` e `BACKUP_KEEP` (quantas cópias guardar; padrão 7). `GET /api/health` responde se o servidor está no ar (versão, jogadores online).

**Google Play (app e compras):** as variáveis `PLAY_PACKAGE`, `PLAY_SERVICE_ACCOUNT_FILE`, `ANDROID_PACKAGE`, `ANDROID_CERT_SHA256` e `STORE_TEST=1` estão explicadas em [PLAY_STORE.md](PLAY_STORE.md). Sem elas, as compras ficam desligadas (no `npm run dev` elas são simuladas, sem dinheiro).

**Primeiro administrador:** rode com `ADMIN_USERS=seu_usuario` (vale para a conta que já existe ou que for criada com esse nome) ou use `node tools/admin.js papel seu_usuario admin`. A equipe vê *Mais › Moderação* no jogo e os comandos `/mod` no chat.

**Cópias de segurança:** o servidor copia o banco uma vez por dia para `data/backups/` (guarda as 7 mais recentes). Para uma cópia na hora: `node tools/admin.js backup`. Para restaurar, desligue o servidor e copie o arquivo por cima de `data/beast-arena.db` (apague os arquivos `-wal` e `-shm`).

### Controles no mundo

- **Joystick (ligado desde o começo, v0.31.1):** fica no centro do pé da tela, logo acima da aba Diário. Arraste para andar nas 8 direções (desliza pelas paredes na diagonal e para ao soltar ou ao voltar o dedo para o meio). Desde a v0.33 o treinador começa a andar e para na hora, sem esperar a resposta do servidor. O lugar é seu: em *Mais › Configurações › Mudar posição* (e sempre que você liga o joystick) o mapa escurece e você arrasta o joystick, ou toca onde quer que ele fique, com os atalhos Esquerda, Centro e Direita; Pronto guarda neste aparelho, Cancelar volta ao lugar de antes. Ele nunca sai do mapa nem cobre o botão do menu e o alto da tela, e o chat do canto se ajeita para não ficar embaixo dele.
- **Tocar no chão (com o joystick desligado em Configurações):** anda até lá, na hora: o aparelho calcula o mesmo caminho que o servidor e o servidor confere. Com o joystick ligado, NPCs, monstros, recursos e jogadores continuam no toque.
- **Tocar num NPC:** vai até ele e conversa.
- **Tocar num monstro:** vai até ele e começa o encontro.
- **Tocar num jogador:** perfil, sussurro, convite para o grupo, troca, duelo, amizade, acenar, bloquear e denunciar.
- **Tocar num chefe (coroa):** painel do chefe, com os comportamentos dele e como responder. Soberano: escolha até 3 monstros e enfrente na hora. Boss Global: só em grupo; entre na sala do grupo.
- **Menu do canto (v0.31):** o botão no canto de baixo à direita abre **Eventos** (a lista dos eventos de agora; tocar num abre o menu dele), **Chat**, **Emotes** e **Log**. Um quadradinho vermelho avisa quando um evento tem prêmio para pegar ou minhoca para pescar. No chat: `/w nome mensagem` (sussurro), `/r mensagem` (responder), `/g mensagem` (grupo), `/ajuda`. O botão **Canal** troca de cópia do mapa.
- **Botão da montaria (v0.32.1):** ao lado do menu do canto, aparece quando você tem uma sela. Um toque monta, outro desce; sem sela equipada e com mais de uma na bolsa, ele pergunta em qual montar. Na Bolsa, "Montar" numa sela já equipa e monta (troca a de antes). Montado numa sela que voa, você passa por cima dos obstáculos (v0.33).
- **Caçada aos Soberanos (v0.33, depois de vencer A Verdade):** na aba Eventos (v0.35: em primeiro, com o banner do chefe de hoje, o mesmo para todos) e no Diário, o chefe de hoje (nível 90), com "Seguir a seta" e "Caçar"; no mapa dele, o painel da caçada (ou o painel do chefe) escolhe até 3 monstros.
- **Abas:** Mundo · Equipe (Monstros, Bolsa) · Diário (Missões, Bestiário, Conquistas) · Social (Amigos, Grupo, Correio) · Mais (recompensa diária, Loja de Cristais, Mercado de Jogadores, Coliseu, visual, configurações, conta, moderação).
- **Cabeçalho:** ouro, DNA, cristais e poções. Tocar nos cristais abre a Loja de Cristais.
- **No computador:** setas/WASD andam como o joystick (segurar anda sem parar, soltar para na próxima célula) e Enter abre o chat.
- **Mais » Voltar à vila:** leva de volta à vila. A Curandeira atende na Casa de Cura (a casa branca com o coração na fachada).

### Controles na batalha

O jogador não controla a luta — só escolhe quem vai lutar. Durante a batalha, abaixo da arena:
**Pausar** · velocidade **1x/2x/4x** · **Detalhes** (próxima habilidade e energia de cada monstro) · **Pular** (mostra o resultado na hora; o servidor já decidiu a luta).
Na aba **Lutadores**, sua equipe e os inimigos ficam lado a lado, só com o que muda na luta: o que cada monstro está fazendo (conjurando ou a próxima especial) e os status em ícones (os mesmos da arena); tocar num monstro mostra o nome e o tempo de cada status. Vida e energia ficam nas barras da arena.
No teclado: `Espaço` pausa · `1`/`2`/`3` velocidade · `D` detalhes.

## Como jogar no celular

**Na mesma rede Wi-Fi:** rode `npm start` no computador e abra `http://IP-DO-COMPUTADOR:8080` no navegador do celular. O jogo funciona completo. Ele não instala como app porque os navegadores só instalam sites com HTTPS.

**Como app instalado** (ícone na tela inicial, tela cheia): publique o servidor com HTTPS, por exemplo Render, Fly.io, Railway ou uma VPS com Caddy/nginx. Use `--trust-proxy` e um disco persistente para a pasta `data/`. Depois, no celular:

- **Android (Chrome):** abra o site e toque em *Instalar app* (tela inicial do jogo ou *Mais → Instalar app*).
- **iPhone/iPad (Safari):** *Compartilhar → Adicionar à Tela de Início* (o jogo mostra essas instruções no botão *Instalar app*).

O app instalado continua precisando de internet. Sem conexão, ele mostra um aviso em vez do jogo.

## O que dá para testar

| Área | Onde |
|---|---|
| Criar personagem (nome único, cabelo, acessório, roupa, cores) | Criar conta → Crie seu personagem (e depois *Mais → Meu visual*) |
| Mundo compartilhado: andar, ver os outros, chat, emotes, canais, portais entre mapas | Mundo (abra em duas abas/aparelhos com contas diferentes para ver um ao outro) |
| Monstros no mapa (aparecem, passeiam, ficam "em combate", reaparecem) | Saia da vila para qualquer região e toque num monstro |
| Bandos (3 a 6 com um líder) e a escolha de quem docilizar | No mapa, o monstro com dois companheiros e a pegada ao lado do nível |
| Funções das raças (primária e secundária) e as forças contra os chefes | Ficha do monstro; *Diário › Bestiário › Funções das raças* |
| O jeito de lutar de cada traço (a IA) | Ficha do monstro (no traço: "Jeito de lutar"); Laboratório › Traços |
| Estatísticas da luta (dano, cura, escudo, dano ao longo do tempo, controle, interrupções, abates) | Aba *Estatísticas* durante a luta; botão *Estatísticas* nos resultados |
| Visual de cada habilidade, das reações e dos Ataques Combinados | Qualquer luta |
| Ver uma habilidade em ação antes de escolher ou comprar | Botão *Ver em ação* na ficha de qualquer habilidade (ficha do monstro, Mercado, docilização); Laboratório › Build, ao escolher outra habilidade do leque ou a da parte nova |
| Habilidades novas, chão com efeitos e objetos novos do cenário | Qualquer luta (arenas das regiões e do Coliseu); no Laboratório, os leques de cada parte |
| NPCs: Curandeira (cura), Vendedor (loja), Cientista (Laboratório), Mestra do Coliseu, Guia (história e missões), moradores | Vila Alvorada; os quatro primeiros dentro dos estabelecimentos (portas das casas e do Coliseu), onde só o seu grupo aparece |
| Missões e diário | Converse com o Guia → aba Missões |
| Batalhas contra treinadores (1 a 3 monstros) | 3 treinadores NPC em cada região |
| Docilização com poções (e revanche a 15% da vida quando o monstro recusa) | Após vencer um selvagem |
| Equipe ativa (até 3) e reserva | Equipe |
| Laboratório com DNA: mutação (troca de partes), atributos, traços e habilidades | Cientista Nadia (vila) |
| Loja de Cristais: bônus de XP/ouro/DNA, cura, poções especiais, Tinta de Monstro, extrato | Tocar nos cristais do cabeçalho ou *Mais › Loja de Cristais* |
| Mercado de Jogadores: vender e pedir ouro, DNA e monstros por cristais | *Mais › Mercado de Jogadores* (depois do prólogo) |
| Pacotes de cristais (compra simulada no `npm run dev`; de verdade só no app da Play) | Loja de Cristais › Comprar |
| Energia (chefes e Coliseu), Recarga de Energia | Cabeçalho (toque no raio) · Loja de Cristais › Atalhos |
| Passe de Temporada (grátis e premium) | Menu › Passe de Temporada |
| Assinatura mensal e Passe premium (simulados no `npm run dev`) | Loja de Cristais › Comprar |
| Cosméticos: cor do nome e aura dos monstros | Loja de Cristais › Visual |
| Montaria: montar e descer com um toque | Bolsa › Selas › Montar; depois o botão da montaria no canto do mapa (ao lado do menu) |
| Voar por cima dos obstáculos (Grifo, Fênix, Grande Fênix) | Montado numa sela que voa, ande ou toque além de árvores, pedras, casas e penhascos |
| Caçada aos Soberanos (um chefe por dia, nível 90, o mesmo para todos) | Depois de vencer A Verdade: menu do canto do mapa › Eventos (o banner do chefe de hoje) ou Diário › Missões › Caçada aos Soberanos; no mapa do chefe, Caçar |
| Docilizar pela diferença de nível (v0.34) | Toque num selvagem: a escolha da equipe mostra quanto vale docilizar depois; vencendo, a janela de docilizar mostra o nível e a chance de cada poção |
| Viagem rápida | Menu › Viagem rápida |
| Tutorial (dicas na hora certa) e *Como jogar* em abas | Ao jogar pela primeira vez; *Mais › Configurações › Rever as dicas*; *Mais › Como jogar* |
| Editores de mapa e de arena, prévias de mapas e personagens | `npm run dev` → `http://localhost:8080/tools/editor-mapas.html` (ver [CONTEUDO.md](CONTEUDO.md)) |
| Balanceamento: montar equipes filtradas, assistir e simular 100–200 lutas no servidor | **Arena de Testes** (só com `npm run dev`; também na tela inicial) |
| Contas: criar, entrar, sair; o progresso fica na conta | Tela inicial |
| Bolsa (consumíveis, materiais, insígnias), usar Tônico/Elixir/Semente da Vida | Equipe › Bolsa |
| Vender materiais e comprar consumíveis | Vendedor Kenji (vila) › Loja › Comprar / Vender |
| Bestiário, conquistas e títulos | Diário › Bestiário / Conquistas |
| Recompensa diária (sequência de 7 dias) | Abre sozinha ao entrar; depois em Mais |
| Correio (cartas com anexos: prêmios, presentes, avisos) | Social › Correio |
| Amigos, bloqueio, denúncia, perfil | Social › Amigos, ou tocando em outro jogador |
| Sussurro, grupo (até 4) e chat do grupo | Tocando em outro jogador; chat com /w, /r e /g |
| Troca (monstros, ouro, cristais, DNA, poções, itens; dois aparelhos perto) | Tocando em outro jogador |
| Duelo com qualquer jogador do mapa, placar contra cada jogador e a vitória no chat de todos | Tocando em outro jogador › *Desafiar para duelo*, ou *Social › Neste mapa* (todos os jogadores do mapa, até os fora da tela); placar no perfil |
| Não perturbe (sem convites de duelo nem sussurros) | *Mais › Configurações › Social* |
| Diferença de nível e teto das lutas (nível em vermelho no mapa, *FRACO DEMAIS* na escolha da equipe) | Qualquer região com monstros bem mais fortes que a sua equipe (Santuário com a equipe inicial) |
| Experiência pela diferença de nível (aviso na escolha da equipe e no painel do chefe, explicação no resultado, nível em cinza no mapa) | Volte com uma equipe forte a uma região do começo (Bosque) |
| Construções com cara própria (Casa de Cura, Laboratório, Empório, casas em 4 estilos) e os interiores de cada uma | Vila Alvorada: ande pela vila e entre nos estabelecimentos; `tools/mapas.html` mostra todos os mapas |
| Coliseu: defesa, oponentes, lutas, ranking, histórico com replay | Mestra Soraya (vila) ou Mais › Coliseu |
| Soberanos (Bosses Regionais, solo) | Um em cada região: do Rei do Bosque à Guardiã da Alvorada e, nas terras novas (v0.32), o Tigre da Nevasca, a Quimera Ômega e a Tartaruga-Mundo |
| Bosses Globais (só em grupo) | Nos covis: Toca da Hidra, Caldeira do Titã, Pico da Tormenta e Véu do Eclipse; na história (v0.32): a Baleia Celeste no Paraíso e A Verdade no Vazio |
| Docilizar um chefe | Logo depois de vencer, com a Poção Soberana ou a Poção Celeste (loja da vila) |
| Portais e NPCs que dependem da história | Conteúdo: `requires` nos portais e `if` nos NPCs ([CONTEUDO.md](CONTEUDO.md)) |
| Moderação (denúncias, silenciar, suspender, renomear, anúncios) | Mais › Moderação (conta com cargo de moderador/admin) e `/mod` no chat |
| Trocar senha, código de recuperação, apagar conta, "esqueci a senha" | Mais › Conta e segurança; tela de Entrar |
| Som, música e vibração | Mais › Configurações |

## Regras do documento e como foram implementadas

| Documento | Implementação |
|---|---|
| Equipe de 1 a 3 contra NPC de 1 a 3 ou **um** selvagem | Pré-batalha escolhe 1–3; selvagem é sempre 1 (um **Alfa**, que vale por 3 monstros de jogador); treinadores têm 1–3 |
| Batalha automática; jogador só escolhe os monstros | IA por traço em tempo real (`js/battle.js`) |
| Terreno muda objetos e espaços interativos | 8 locais, 12 tipos de objeto (pedras/caixotes arremessáveis, abóboras que curam, cristais e cogumelos de energia, arbustos/juncos que protegem de projéteis, rochas vulcânicas que explodem, para-raios, lápides, pilares) e 5 zonas (água, lama, lava, campo elétrico, fonte curativa) |
| Traços Agressivo, Defensivo, Agitado, Cuidador "e por aí vai" | **16 traços** (os 4 + Covarde, Estrategista, Protetor, Líder, Caçador, Teimoso, Vingativo, Solitário, Brincalhão, Paciente, Impetuoso e Resiliente), cada um com efeito nos números e um jeito próprio de lutar; o principal rende 50% mais quando combina com a função do monstro |
| Vínculos Companheiros (5x mais ações em conjunto em momentos-chave) e Apaixonados (se um cai, o outro se enfurece) | Surgem após lutarem juntos várias vezes (ver abaixo) |
| Atributos (vida, energia, energia/s, vel. de conjuração, vel. de ataque, vel. de movimento, elemento, força, defesa, defesa elemental, peso, tamanho, criticidade) | Todos existem e afetam a batalha |
| Energia: ao atingir o custo da habilidade planejada, ela é usada; mover/usar cenário não gasta | Sim; o ataque básico gasta um pouco de energia e o traço decide se vale gastar ou esperar |
| Vel. de conjuração reduz só o tempo até disparar | Sim (não altera duração de efeitos) |
| Tamanho: maior recebe e causa mais crítico; influencia o peso; aparece no visual | Sim (o modelo do sprite é escalado pelo tamanho) |
| Crítico: +25% de dano e efeito especial por habilidade | Sim; cada habilidade descreve o seu efeito crítico na ficha |
| 4 habilidades: básico, passiva e 2 especiais, definidas pelas partes do corpo | Braços → básico · Corpo → passiva · Cabeça → especial · Pernas/cauda → especial |
| 4 elementos e 6 interações | Todas as 6 reações (tabela abaixo) |
| Docilização (não "captura") após vencer; poções; recusa → volta ao combate com 15% da vida; repetir até conseguir ou acabarem as poções | Sim — o sorteio e a revanche acontecem no servidor |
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
| Curto-Circuito (v0.11) | Água em Eletrizado: atordoa por um instante |
| Atoleiro (v0.11) | Terra em Molhado: prende e deixa Lento |
| Aterramento (v0.11) | Terra em Eletrizado: rouba energia do alvo para quem golpeou |

Desde a v0.11 as reações também têm efeitos extras (Eletrocutar salta para quem está perto, a pedra do Petrificar estilhaça no golpe seguinte, o Magma deixa uma poça de lava, o Vapor cega e a Sobrecarga explode em volta), e dois monstros de elementos diferentes atacando juntos criam um **ataque combinado** em área (ver [Combate estratégico (v0.11)](#combate-estratégico-v011)).

## Interpretações e acréscimos (decisões minhas — revisem!)

O documento deixava estes pontos em aberto; escolhi o seguinte para o protótipo funcionar. Tudo é fácil de mudar nos arquivos de dados.

1. **Elemento das habilidades**: habilidades "elementais" usam o elemento do próprio monstro (ex.: *Sopro* vira *Sopro Flamejante* num monstro de Fogo); habilidades físicas não têm elemento.
2. **Magma**: todo o dano (2x) vai para a queimadura de 4 s, nada é instantâneo. Se houver mais de uma marca, todas as reações possíveis disparam; o golpe que reagiu não deixa a própria marca.
3. **Chance de docilização** = docilidade do monstro × eficácia da poção (Dócil 65%, Serena 85%, Harmonia 100%). A docilidade depende da raridade da família e cai um pouco com o nível.
4. **Vínculos**: podem surgir a partir de 6 batalhas lutando juntos (35% de chance por batalha, 50/50 entre os dois tipos). Momento-chave = alvo abaixo de 50% da vida, um aliado abaixo de 30% ou o alvo conjurando um especial. Chance de ataque conjunto (v0.11): 12% normal, 30% em momentos-chave (também com o alvo atordoado ou Marcado), 5x para Companheiros; a tática da IA muda um pouco essa chance. Enfurecido: +35% de dano, +25% vel. de ataque e +20% de movimento até o fim da luta.
5. **Fúria da Arena** (não está no documento): após 50 s o dano cresce 5% por segundo, e aos 200 s vence quem tem mais vida — evita lutas infinitas entre monstros muito defensivos.
6. **Economia e progressão** (não estão no documento): os mesmos 3 monstros iniciais para todos (nível 5; tanque, atacante e suporte, entregues pelo tutorial), ouro por vitória, loja de poções, cura grátis na Base, 3 treinadores por local, XP dividido entre quem lutou (levar menos monstros = um pouco mais de XP para cada).
7. **Tamanho**: de 0,7x a 1,5x; cada 0,1 de tamanho acima de 1,0 dá +1% de chance de crítico causado e +1% de recebido (abaixo de 1,0, o inverso).
8. **Arte**: todos os monstros, objetos e cenários são **pixel art procedural** (gerada por código a partir das partes do corpo). A referência de estilo foi o vídeo, mas nenhum personagem de outra franquia foi usado. Detalhes na seção *Arte* abaixo.

### Corpos (bases) de cada família

Cada corpo é uma base completamente diferente; a passiva do monstro sai do corpo.

| Família | Corpos (bases) |
|---|---|
| Peixes | Peixe · Enguia · Polvo · Tubarão · Baleia |
| Aves | Pássaro · Pinguim · Avestruz · Águia · Beija-flor (paira no ar) |
| Répteis | Lagarto · Tartaruga · Serpente (rasteja em S, cabeça erguida) · Crocodilo · Dinossauro (bípede) |
| Caninos | Lobo · Buldogue · Galgo · Felpudo (bola de pelo) · Lobisomem (bípede) |
| Felinos | Gato · Leão · Guepardo · Esfinge (sentada) · Gatuno (bípede) |
| Fantasmas | Lençol · Névoa · Armadura Vazia · Esqueleto · Noiva Fantasma |
| Deuses | Divino (túnica) · Colosso · Seráfico (orbe com anéis) · Árvore Sagrada (ente) · Estelar |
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
- `tools/gerador.html` é um catálogo para gerar vários monstros (filtros por família, corpo e elemento; modo "um de cada corpo" mostra as 55 bases), cada um em cartão com frente, lado animado e costas, e serve no celular. Na família **Chefes** aparecem os 12 chefes como o servidor os monta (família, elemento, nível e tamanho de `conteudo/bosses.json`), nas cores originais, em Soberanos sorteados ou com todas as 6 variações de cor de cada Soberano, no tamanho docilizado ou no da luta. `tools/galeria.html` mostra as partes de cada família, as 6 vistas e sorteios.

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

## Personagem e NPCs (visual)

O personagem do jogador e os NPCs usam o mesmo boneco (`js/avatar.js`), feito pela mesma Forja dos monstros e no mesmo estilo *chibi*:

- **Rosto de verdade:** cabeça grande com olhos de brilho (a cor da íris vem da opção de olhos), boquinha e bochechas rosadas. A câmera do personagem é mais de frente que a dos monstros (15° contra 27°), para o rosto aparecer; a pele tem sombras suaves no próprio tom.
- **Braços e pernas individuais:** coxa e canela, braço e antebraço, com joelho e cotovelo que dobram; vão entre as pernas, braços afastados do tronco e contorno entre as partes.
- **Caminhada em 4 poses:** passada larga (pernas em "V"), joelho que sobe na passagem e braço balançando ao contrário da perna. Parado, o personagem respira (da cintura para cima desce exatamente 1 pixel, sem nada mudar de formato) e pisca, cada um num ritmo, para não piscarem juntos.
- **Roupas compridas** (vestido, túnica, jaleco, avental, manto) terminam acima do joelho: as duas pernas sempre aparecem separadas.
- **Câmera do mundo** acompanha o jogador pixel a pixel: andando (inclusive na diagonal), o personagem fica parado na tela e só o mundo rola, sem tremer.
- **Opções novas** (acrescentadas no fim das listas, então as contas salvas continuam valendo): cabelos franja, cacheado e maria-chiquinha; acessórios touca, óculos, elmo e laço; roupas jaleco, avental, armadura (com capa) e manto. A jaqueta ganhou mochila de aventureiro.
- **NPCs com cara de profissão:** Curandeira de touca com cruz e avental, Cientista de jaleco e óculos, Vendedor de avental e boné, Guia de chapéu de aba com mochila, Mestra do Coliseu de armadura e capa, moradores com visual próprio.
- **Retrato de busto** (cabeça e ombros, ampliado) nas conversas com NPCs.

Prévia de todas as opções, direções e poses: `tools/personagens.html` (modo dev).

## Recompensas pelo nível e a curva de XP nova (v0.36)

Três pedidos do dono do jogo: as recompensas crescerem (e ficarem mais raras) com o nível do monstro enfrentado e da missão; os primeiros níveis bem mais fáceis e o fim (90→100) com muito farm, nas horas pedidas; e docilizar só até o 90.

| O quê | Como ficou |
|---|---|
| **Ouro e DNA pelo nível do inimigo** | `battleGold`/`battleDna` em `js/data/items.js`: polinômios do nível (base + por nível + por nível², `levelPoly`; `ECONOMY.goldWild`, `goldTrainer`, `dnaWild`). O Alfa vale ×2 (`wildAlphaMult`), o treinador soma inimigo por inimigo (DNA ×1,5) e a revanche paga metade. Um Alfa: nível 1 → 28 de ouro e 4 de DNA (antes 35 e 6) · 20 → 124 e 10 (antes 130 e 10) · 50 → 349 e 20 (antes 280 e 16) · 80 → 664 e 30 (antes 430 e 22) · 99 → 910 e 40 (antes 525 e 26) |
| **Cristais nas vitórias** | Antes vinham só da primeira vitória contra cada chefe, das missões, das conquistas e da diária. Agora qualquer vitória pode dar cristais, com a chance pelo nível do inimigo (`winCrystals`/`ECONOMY.crystalWin`): nenhuma até o 5, depois +0,16% por nível (nível 20 ~2,4%, 50 ~7%, 90 ~14%, 99 ~15%), 2 cristais do 50 em diante (3 no 100), ×2 contra treinador e ×3 contra chefe já vencido (A Verdade: ~41%); a revanche de treinador corta a chance pela metade. Sorteado no servidor, vai para o extrato com o motivo "vitória (nível N)" e aparece no resultado ("Achou cristais!"). A primeira vitória contra cada chefe também paga pelo nível dele (`bossFirstCrystals`): o Rei do Bosque 13 (antes 20), a Guardiã 30, a Tartaruga-Mundo 40; a Hidra 50 (antes 60), A Verdade 84 |
| **Achados melhores e mais raros** | `dropRates(nível)`, usado em `progress.drops`: os materiais da família continuam (75%); essências de 8% (nível 1) a 28% (99); consumíveis de 4% a 16%, e o Tônico dá lugar ao Elixir e à Semente da Vida (no 1: ~70% Tônico, 25% Elixir e 5% Semente; no 90: ~12%, 56% e 32%); do 20 em diante pode cair uma poção (Serena; Harmonia do 50 em diante), com chance que cresce até ~5,5% no 99 e vem no resultado (`rewards.dropPotions`) |
| **Missões pelo nível** | Cada missão tem `level` em `conteudo/missoes.json`: as principais no topo da região do capítulo (prólogo 1 e 3, Bosque 7, Rio 13 ... O Paraíso 82, O Vazio 90; a da Oficina 10) e as secundárias no nível da região em que acontecem (3 a 43). O prêmio sai do nível (`questLevelRewards`): XP para cada monstro da equipe (metade do que falta para o próximo nível naquele nível na principal, um quinto na secundária; com o bônus de quem paga) e ouro, DNA e cristais que crescem com ele (principal: nível 7 → 395 de ouro, 56 de DNA e 13 cristais; nível 43 → 2.375, 272 e 29; nível 90 → 6.130, 632 e 51). O conteúdo continua dando poções, itens, títulos e marcadores (o ouro, o DNA e os cristais fixos que estavam lá saíram; se uma missão quiser um prêmio especial, eles se somam). O Diário mostra "Nível N" e o prêmio inteiro, e o fim da missão avisa "+N XP para cada monstro da equipe" |
| **Curva de XP pelas horas** | `xpToNext(nível)` = vitórias por nível × a XP de vencer um Alfa do mesmo nível com a equipe de 3 (`xpCurve.wins`, nós ligados em linha reta: `xpWinsAt`; `alphaWinXp` em `js/monster.js`). Calibrada com `npm run sim-ritmo`, em horas **batalhando**, de graça: 1→20 2,0 h · 20→40 4,0 h · 40→60 6,0 h · 60→80 10,1 h · 80→90 15,1 h · 90→100 29,9 h (67 h de lutas; com o tempo de andar e conversar da história, 71 h de jogo; a história leva ao 88 em 39 h). Pagando (passe + assinatura): 1,5 · 2,1 · 3,0 · 4,8 · 7,1 · 15,0 h (33 h) |
| Vitórias por nível (contra um Alfa do mesmo nível) | Nível 1: 1 · 5: 1,5 · 20: 3,2 · 40: 7 · 60: 7,3 · 80: 16 · 85: 46 · 90: 77 · 95: 181 · 99: 265. Antes: ~7 no começo, ~9 no meio e de 121 a 198 do 90 em diante |
| **Docilizar até o 90** | `CAPTURE_MAX_LEVEL` = 90 (`capturedLevel` em `js/monster.js`, compartilhado): o docilizado do 91 ao 100 (os selvagens do abismo do Vazio ou um chefe) vem no 90, com a XP zerada e os atributos do 90 (os atributos saem do nível), e o resto se sobe farmando. A janela de docilizar avisa ("vem no 90") e mostra os atributos com que ele vem; a escolha da equipe e a ajuda também explicam. A Caçada já docilizava no 90 |
| Economia da história (`npm run sim-economia`, até o 88) | Ouro: ~523 mil no fim (antes ~291 mil). DNA: ~28 mil, 123% do que custa melhorar tudo numa equipe de 3 (antes ~18,5 mil, 81%). Cristais grátis: ~1.450 (antes ~1.020; ~140 deles das lutas). Farmando do 90 ao 100: ~18 cristais, ~52 mil de ouro e ~2.300 de DNA por hora |

**Decisões minhas (revisem):** "horas batalhando" é o tempo das lutas (selvagens, treinadores, chefes e docilizar) no modelo do `sim-ritmo`, sem o de andar e conversar pela história — somando tudo, o 1→100 continua em ~71 h de jogo; a curva é medida contra um Alfa do mesmo nível com a equipe de 3 (sozinho ou com a XP de bandos e treinadores, sobe um pouco mais rápido); o ouro do começo ficou um pouco menor que antes (28 contra 35 no nível 1), porque os primeiros níveis passam bem mais rápido e as missões do começo já pagam mais (a Poção Dócil continua ao alcance desde a primeira vitória); a XP de missão é uma fração do próximo nível no nível da missão (metade, na principal): quem está no nível dela sobe meio nível, e quem ficou para trás recupera um pouco mais; os cristais das lutas ficaram em ~1/10 dos cristais grátis da história, para não desvalorizar a Loja de Cristais; o teto de docilização vale também para chefes.

Testes novos: `tools/test.js` (ouro, DNA, cristais e achados crescem com o nível; poções só do 20 em diante; missões pagam mais pelo nível, a principal mais que a secundária; toda missão tem nível e os capítulos sobem um a um até o 90; nenhuma missão com ouro, DNA ou cristais fixos; docilizado nunca passa do 90; servidor e tela com a mesma regra; resultado e Diário mostram o que é novo); `tools/test-economia.js` (vitória no abismo do Vazio com ouro e DNA pelo nível, os cristais e as poções do resultado no progresso, docilizado do 91+ no 90 com a XP zerada e os atributos do 90; a curva: os primeiros níveis em poucas vitórias e muito farm do 90 em diante); `tools/test-server.js` (o prêmio de "Primeiros passos" pelo nível, com a XP para a equipe; o ouro dos bandos pelo nível do inimigo). E uma correção em `tools/test-historia.js`: às vezes a equipe perdia para um bando forte numa luta "para abrir vaga" e, toda nocauteada, nenhum encontro seguinte começava (o teste ficava parado); agora ele cura antes de cada encontro e não insiste no monstro que venceu.

## A Caçada na aba Eventos (v0.35)

Três pedidos do dono do jogo.

| O quê | Como ficou |
|---|---|
| **O mesmo chefe para todos** | O sorteio da caçada não usa mais a conta: cada ciclo de 17 dias passa pelos 17 chefes (os 11 Soberanos e os 6 Bosses Globais) numa ordem embaralhada que é a mesma para o servidor inteiro, e o Soberano do dia é o mesmo monstro (partes, atributos e cores) para todo mundo. O resto não muda: cada jogador caça sozinho, com até 3 monstros, no mapa do chefe; um por dia, 60 de energia por tentativa, docilizado no nível 90 |
| **Na aba Eventos, para sempre** | Depois de vencer A Verdade pela primeira vez, a caçada aparece em primeiro na lista de eventos (menu do canto do mapa › Eventos), todo dia, sem data para acabar. O cartão mostra o chefe de hoje, o tipo e o mapa, a energia por tentativa e quanto falta para trocar de chefe (ou "feita hoje"); tocar abre o painel da caçada (o mesmo do Diário). O aviso do menu do canto acende enquanto a caçada de hoje não foi feita. Quem ainda não venceu A Verdade não vê nada |
| **O banner do chefe de hoje** | Pixel art animada, ampliada por número inteiro como as outras artes. Cada chefe tem a sua cena (`HuntArt.THEMES` em `js/huntart.js`): o céu, o astro, a paisagem, o chão, as partículas e os efeitos da terra dele — vaga-lumes e pinheiros no Bosque, a lua no lago da Dama, névoa e bolhas de lodo no Pântano, poeira ao pôr do sol na Montanha, chuva e raios na Planície e no Pico da Tormenta, brasas e lava rachada no Vulcão, na Caldeira do Titã e no Núcleo da Terra, a lua cheia atrás do Rei Espectral, o sol nascendo atrás da Guardiã, olhos no escuro da Toca da Hidra, o eclipse atrás do Arauto, aurora e nevasca na Colina Nevada, luzes falhando no Laboratório Destruído, ilhas no céu do Paraíso e as fendas do Vazio. O chefe aparece ele mesmo, com o modelo da luta e do mapa, num tamanho que cabe no banner (quem voa, com a batida de asa inteira), com um contorno de luz na cor da cena, respirando ou batendo as asas (os anéis de A Verdade giram). À esquerda: o título, "Chefe de hoje", o nome, o nível 90 e "Soberano"/"Boss Global"; "Feita hoje" aparece no canto quando a caçada do dia acabou. O painel da caçada abre com o mesmo banner |

**Decisões minhas (revisem):** a caçada fica em primeiro na lista de eventos, antes dos eventos com data marcada; o aviso do menu do canto acende com a caçada de hoje por fazer (como acende com prêmio para pegar); o banner não mostra o mapa (ele fica no cartão, embaixo do banner) para o nome e o nível caberem grandes no celular; cada ciclo de 17 dias embaralha a ordem de novo (anotar um ciclo não revela o seguinte), mas dentro de um ciclo dá para saber quais chefes ainda faltam, porque nenhum se repete.

Testes novos: `tools/test.js` (todo chefe tem a sua cena e nenhuma sobra, as cenas só usam o que existe e não se repetem, o banner de cada chefe sai inteiro em duas larguras e em vários instantes, com o nome completo, o nível e "feita hoje" só quando feita, e nenhum texto sai do banner); `tools/test-mmo.js` (o chefe do dia é o mesmo para todos, o mesmo monstro com as mesmas cores; a caçada fora da aba Eventos antes de vencer A Verdade e, depois, em primeiro, com o chefe do painel, uma vez só e com os outros eventos lá; quem não venceu A Verdade não a vê; feita hoje, continua lá).

## Selvagens mais fortes e docilização pelo nível (v0.34)

Dois pedidos do dono do jogo: os selvagens estavam fracos e fáceis de vencer, e docilizar monstros de nível mais alto que a equipe servia para pular etapas da história (enquanto docilizar no começo do jogo era difícil demais).

| O quê | Como ficou |
|---|---|
| **Alfa e bandos 30% mais fortes** | `ALPHA` (vida 2,85 → 3,7; dano 1,28 → 1,46) e `PACK` (cada tamanho de bando, vida ×1,3 e dano ×1,14) em `js/battle.js`. Os comportamentos de cada região (fúria, escudo, onda de choque; uivo, cerco, emboscada) não mudaram. Treinadores, chefes, Coliseu e duelos também não |
| Metas novas (`tools/sim-estrategia.js`) | O Alfa vale mesmo por 3 monstros: no mesmo nível, 3 monstros sem plano vencem ~50% (como contra outra equipe sem plano) e uma equipe planejada ~80%; com 10 níveis a mais, ~95% e ~99%; com 10 a menos, o nível decide |
| Medido (200 lutas por caso, regiões 1 e 2) | Alfa: sem plano 54% no mesmo nível (antes 77%), planejada 75,5% (antes 90%); com 5 níveis a menos, 19% e 31,5% (antes 29% e 50%); com 5 a mais, 88,5% e 96%. Bando: sem plano 52% (antes 73%), planejada 79,5% (antes 91,5%). O Bosque e o Rio (região 0) ficaram em 62% e 87% (antes 79% e 94%); das Ruínas em diante (região 3), 37% e 77% (antes 64% e 87%). As lutas duram uns 5 segundos a mais |
| **Docilizar pela diferença de nível** | Só selvagens (chefe tem a regra dele). O selvagem é comparado ao monstro de nível mais alto de quem lutou (o nível do começo da luta): no mesmo nível a chance vale ×1,6; cada nível abaixo soma 0,1, até ×2,2; cada nível acima corta pela metade (1 acima ×0,8; 2 acima ×0,4; 3 acima ×0,2; 5 acima ×0,05). Chance final = docilidade × nível × eficácia da poção × (1 + joias, montaria e petisco), até 99% (`tameLevelMult`/`tameChance` em `js/monster.js`, a mesma conta no servidor e na tela) |
| Exemplos (monstro comum, docilidade ~45%) | Poção Dócil: mesmo nível ~46% (antes ~29%), 5 abaixo ~60%, 1 acima ~23%, 3 acima ~6%, 5 acima ~1,4%. Poção Harmonia no mesmo nível: ~71% (antes ~44%) |
| Na tela | A escolha da equipe mostra, com quem vai lutar, quanto vale docilizar depois (verde: mais fácil; vermelho: mais difícil); a lista do bando mostra a docilidade de cada um contra o seu mais forte; a janela de docilizar mostra o nível, o multiplicador e a regra, e as chances de cada poção já com ele; se o monstro recusar, o aviso diz qual era a chance (o servidor devolve a que usou). Ajuda, dica do tutorial e ficha (Docilidade) explicam a regra |

**Decisões minhas (revisem):** a referência é o monstro **mais forte** de quem lutou (quem já tem um monstro daquele nível não está pulando etapa); a meta nova dos selvagens é "o Alfa vale por 3 monstros" (50% sem plano, 80% planejada no mesmo nível); a experiência por vitória não mudou, então, com mais derrotas, o ritmo real pode ficar um pouco mais lento que o do `sim-ritmo` (que conta só o tempo das vitórias).

Testes novos: `tools/test.js` (a regra: mesmo nível ×1,6, abaixo até ×2,2, acima pela metade, nunca sobe com o nível, teto de 99%, e servidor e tela com a mesma conta a partir do mais forte da luta); `tools/test-server.js` (a chance que o servidor usa e devolve é a da regra, com a equipe da luta).

## Caçada aos Soberanos diária, passo na hora e voo (v0.33)

Três pedidos do dono do jogo.

| O quê | Como ficou |
|---|---|
| **Caçada aos Soberanos (diária)** | Abre quando você vence **A Verdade** pela primeira vez (`mundo.json › cacada.unlock`). Todo dia (o dia vira à meia-noite UTC) o servidor sorteia **um chefe para você**, entre todos os 17 (os 11 Soberanos e os 6 Bosses Globais): a cada 17 dias passam todos, numa ordem só sua. O chefe do dia volta no **nível 90**, só para você; o Soberano do dia é sempre o mesmo monstro (cores e atributos sorteados para o dia) |
| Onde e como | No mapa do chefe (o Diário mostra o chefe, o mapa e o prêmio; "Seguir a seta" põe a seta dourada nele). Você enfrenta **sozinho, com até 3 monstros** da equipe ativa (cada um no máximo 10 níveis abaixo do chefe, então a partir do 80). Cada tentativa gasta **60 de energia**; perder não acaba a caçada (dá para tentar de novo), vencer acaba: **um chefe por dia** |
| Prêmio | 4.000 de ouro, 30 cristais e 5 Insígnias de Chefe (`cacada.rewards`) mais os materiais do próprio chefe, a XP de um chefe do nível 90 (pela diferença de nível com o seu monstro mais fraco, como sempre), DNA, receitas, o Caçador e os pontos do passe. Primeira vitória contra um chefe ainda dá os cristais de primeira vitória |
| Docilizar | Depois de vencer, uma tentativa com a **Poção Soberana** (Soberano) ou a **Celeste** (Global): o chefe docilizado **já vem no nível 90**. Boss Global continua único (quem já tem não docila de novo, mas leva o prêmio) |
| Equilíbrio | Os chefes lutam com a vida e o dano de `cacada` em `bosses.json` (obrigatório nos Bosses Globais, que eram para 6 monstros; os ecos da Baleia e as fases que trocam o dano vão na mesma proporção). Calibrados no nível 90 para a equipe solo planejada vencer ~75% no mesmo nível (`node tools/sim-chefes.js 30 --cacada`; tabela em [HISTORIA.md](HISTORIA.md)): na média dos 17, a planejada vence 75% no mesmo nível e 98% com 10 níveis a mais, e a sorteada 15,5% no mesmo nível. O Dragão, a Hidra e o Arauto ficaram com mais vida e menos dano que a primeira conta: com lutas curtas as provas nem apareciam e a equipe sorteada vencia quase tanto quanto a planejada |
| O que saiu | A missão "Caçada aos Soberanos" de antes (vencer os 8 Soberanos de novo): quem estava no meio dela fica sem ela; quem terminou continua com ela e com o título. "Lenda do Vale" agora é a conquista de 30 caçadas; "Caçador de Soberanos" é a da primeira e "Bestiário Vivo" a de caçar os 17 |
| O Guia Elias | No epílogo avisa que os chefes acordam mais fortes; depois, "Quero um desafio de verdade!" explica a caçada |
| **Passo na hora** | Antes, tocar no chão ou empurrar o joystick só fazia o treinador andar quando a resposta do servidor voltava (100 a 300 ms com a internet do celular; medido no Chromium com atraso simulado: 180 ms com 60 ms de cada lado, 290 ms com 120 ms), e ao soltar o joystick ele ainda andava até 2 células. Agora o aparelho calcula o mesmo caminho que o servidor (o mesmo A*, `js/path.js`, com a mesma grade) e começa a andar na hora (o primeiro passo sai em menos de um quadro); quando o caminho do servidor chega, ele segue dali, da célula em que já está, sem voltar nem pular. Soltar para na célula para onde já está indo. As setas/WASD andam como o joystick |
| Quem decide continua sendo o servidor | O pedido leva um número que volta com o caminho: resposta a um pedido já trocado por outro fica de lado; se o servidor recusa, ele manda onde o treinador está e a tela vai para lá. Pedido cedo demais não se perde mais (antes era ignorado e o treinador podia parar no meio do caminho): espera a vez. Conversa, coleta, encontros e portais conferem a posição do servidor (a conversa olha 300 ms à frente, porque a tela chega um pouco antes) |
| **Voar por cima dos obstáculos** | Montado numa sela que voa (**Grifo, Fênix e Grande Fênix**), o treinador passa por cima de árvores, pedras, casas, cercas, penhascos, lava, lodo, nuvens e abismo, sem sair do mapa (só os NPCs continuam no caminho; dentro das casas ninguém voa). Voando, a montaria é desenhada por cima de tudo; parada em cima de um obstáculo continua no ar, batendo as asas, sem sombra. Descer (ou trocar por uma sela que não voa) em cima de um obstáculo pousa no chão livre mais perto, a até 2 células; longe de qualquer chão é recusado ("chegue perto de um chão livre") |

**Decisões minhas (revisem):** a caçada é no mapa do chefe (para a seta e a viagem fazerem parte da caçada); perder não acaba o dia (cada tentativa gasta 60 de energia); o sorteio é por ciclo (nada se repete até passarem todos) e não fica guardado; os Soberanos também têm `cacada` quando o nível 90 os deixava fáceis ou difíceis demais; o prêmio da caçada é o mesmo para todo chefe (mais os materiais dele); quem voa passa por cima até de paredes em ruínas e do céu do Santuário, mas não por cima dos NPCs.

Testes novos: `tools/test.js` (a previsão do passo: anda antes da resposta, segue o caminho do servidor sem voltar, ignora resposta velha, volta quando o servidor recusa, e o servidor e o aparelho usam o mesmo A*; voando, passa por cima da pedra); `tools/test-server.js` (o número do pedido volta no caminho, recusa manda o lugar de verdade, pedido cedo demais espera a vez e vale); `tools/test-profissoes.js` (Grifo: caminho até em cima do obstáculo, parado no ar, desce e pousa ao lado; longe do chão, descer, trocar e guardar são recusados); `tools/test-mmo.js` (a caçada: fechada antes da Verdade, o mesmo chefe o dia todo, o ciclo passa pelos 17, cada conta com a sua ordem, longe do mapa recusa, fracos demais e sem energia recusam, a luta no nível 90 com a vida e o dano da caçada, reproduzida igual no aparelho, 60 de energia, prêmio e conquista, um chefe por dia, docilizado no nível 90); `tools/test-historia.js` (vencida A Verdade, a caçada aparece no diário).

## A Canção Verdadeira: do 51 ao 100 (v0.32)

| O quê | Como ficou |
|---|---|
| A história | Capítulos 9 a 13 (`cap9_colina` a `cap13_vazio` em `conteudo/missoes.json`; enredo, personagens e regiões em [HISTORIA.md](HISTORIA.md)). O Guia oferece o 9 depois do epílogo do Sino; a ponte de nuvens do oeste do Santuário desce até a Colina Nevada. Cada capítulo é oferecido por quem fecha o anterior (Halvard, Yara, Kira, Elias) e o 13 termina com o epílogo na praça da vila. NPCs novos: a Guia das Neves Astrid, o Mestre Halvard, o Guarda Bram, a Doutora Yara, a Vigia Oksana, a Mineira Zola, o Capataz Krell, a Oráculo Nayeli e o Guardião Ilan; a Kira, o Guia Elias e o Doutor Mortimer voltam |
| Terras novas | Colina Nevada (neve, lago congelado em que se anda, observatório da Ordem), Laboratório Destruído (prédios em ruínas, tanques quebrados e poças de lodo tóxico), Núcleo da Terra (galerias com rios de lava, cristais e a perfuratriz), O Paraíso (jardins sobre as nuvens) e O Vazio (ilhas soltas sobre o abismo). Cada uma tem bioma próprio (chão, borda, objetos e cores; `js/data/biomes.js`), arenas da região e do chefe, 3 treinadores gerados com títulos próprios e recursos das profissões (níveis 8 a 10). Terrenos novos: gelo (anda), lodo tóxico e abismo (não andam) |
| Escada até o 100 | As áreas seguem a escada sem buracos: 51–58, 59–66, 67–74, 75–82 e 83–100 (no Vazio, a margem e as ilhas até o 90 são da história e o abismo, 91–100, é o farm de depois). A curva de XP (`ECONOMY.xpCurve`) foi refeita: a parte do meio para de crescer no 50 e a do fim começa no 87, para a história dobrar (~37 h de graça, ~21 h pagando; antes ~19 h) e o 1 → 100 continuar em ~70 h de graça e ~37 h pagando (`npm run sim-ritmo`) |
| Tigre da Nevasca (Soberano, 58) | Tigre-dentes-de-sabre de neve com cristais de gelo nas costas. **Couraça de Gelo**: segura todo o dano e só quebra com 20 acertos em 9 s (com metade da vida, 24): conta golpes, não dano. Se não quebrar, a **Nevasca Absoluta** tira 99% da vida de todos (atravessa escudos); quebrada, ele fica atordoado. Resposta: **Golpes rápidos** (função-chave nova) |
| Quimera Ômega (Soberano, 66) | Leão, bode e serpente remendados com tubos e tanques de líquido mutagênico. **Ar Tóxico**: a câmara dá uma dose de Intoxicado em todos a cada 1,8 s (1,2 s na segunda fase), que nunca acaba sozinha; **Fuga**: ela corre o tempo todo para o canto mais longe. Respostas: **Purificação** (zera as doses) e **Velocidade** (função-chave nova: investidas, saltos, Acelerar, Lentidão) |
| Tartaruga-Mundo (Soberano, 74) | Tartaruga colossal com um vulcão no casco. **Erupção do Casco**: conjura um golpe que quase mata um alvo só (o de menos vida) e, se derrubar, golpeia o próximo na hora. Provocada, mira o provocador. Resposta: **Provocação** (função-chave nova) e um tanque de muita vida |
| Baleia Celeste (Boss Global, 84) | Baleia do céu com constelações na pele e um halo. Muita vida e pouco dano, mas o **Canto dos Ecos** chama a versão fraca de um dos outros 15 chefes (um de cada vez, com as provas dele; some quando ela cai): a equipe precisa responder a muitas provas. Chefe do capítulo 12, em grupo |
| A Verdade (Boss Global, 90) | O olho gigante dos anéis, a final (capítulo 13, em grupo). **Verdade Caótica**: cada conjuração sorteia o dano dela, de muito pouco a mais que o dobro, e, quanto menos vida, maior a chance de um golpe imenso (de 5× a 9× o dano dela); de tempos em tempos a verdade se rompe na equipe toda. Três fases (60% e 25% da vida). Resposta: **Proteção**: contra ela cada escudo segura o triplo, e os monstros com escudo o erguem quando ela anuncia um golpe forte (o multiplicador aparece em cima dela) |
| Os anéis | Quatro anéis com eixo, sentido e velocidade próprios, o menor longe do olho, desenhados a cada quadro por cima do modelo (`overlay` no registro, `js/models/bosses.js`): giram pelo tempo e não pela vista, então o olho vira de lado ou de costas e os anéis seguem no mesmo rumo. Na luta, no mapa, no nocaute (caem com o olho e se apagam), nas fichas e no gerador |
| Docilizados | Como os outros chefes: bem menores, com as versões equilibradas das habilidades do kit (as versões de chefe só valem na luta contra ele). Os Soberanos novos têm 6 variações de cores cada (Tigre: neve, aurora, noturno, âmbar, sombra, prata real; Quimera: mutagênica, tóxica, ferrugem, albina, carmesim, voltaica; Tartaruga: brasa, jade, obsidiana, arenito, glacial, musgosa) |
| Funções-chave | Três novas: **Golpes rápidos** (`rajada`), **Velocidade** (`velocidade`) e **Provocação** (`provocacao`), vindas das habilidades que já existiam (Garras Velozes, Bicada, Rajada de Golpes, Investida, Voo Rasante, Provocar, Presença Imponente, Guardião...). A Purificação passou a responder também ao ar tóxico e a Proteção ao caos. O painel do chefe mostra o que falta na equipe, como sempre |
| Lutas de antes | As lutas comuns, os bandos e os 12 chefes de antes saem idênticos bit a bit (impressão digital de 108 lutas com semente fixa); as regras novas só valem com as provas novas |

## Festival da Pesca, eventos, Grande Fênix e joystick (v0.31)

| O quê | Como ficou |
|---|---|
| Eventos | `conteudo/eventos.json` (formato em `CONTEUDO.md`): cada evento tem data de começo, duração e, com `every`, volta a cada tantos dias; cada edição recomeça a trilha (pontos, prêmios e premium). O servidor (`server/events.js`) decide tudo: comandos `events.list`, `event.info`, `event.claim`, `event.claimAll` e os da pesca. O primeiro é o **Festival da Pesca**: 28 dias a partir de 1/10/2026, volta a cada 56 |
| Lista e menu | Menu do canto do mapa › **Eventos**: um cartão por evento (cena animada, quanto tempo falta, seu nível, minhocas e prêmios para pegar). O menu do festival tem a cena do pôr do sol no lago (bandeirinhas, píer com lanterna, o pescador, peixes pulando e o título ondulando), o nível e a barra, o botão **PESCAR!** com as minhocas, o prêmio final em destaque (você vestido com o traje e a Dama das Águas), a trilha grátis/premium, a **Coleção** (as 12 espécies; as que faltam ficam em silhueta) e **Como jogar** |
| Minhoca Dourada | Cai na **coleta de pesca** enquanto o festival acontece, pela raridade do recurso: comum 6%, incomum 9%, raro 15%, épico 25%, lendário 50%. Também vem na trilha (e muito no premium). Presa à conta |
| Mini game (Stardew) | Os números do original (`js/data/events.js`, o mesmo arquivo no servidor e no aparelho): coluna de 568, barra de 96 + 8 por nível de Pescador, gravidade 0,25 (apertado sobe, solto cai), 60% com o peixe dentro, quique de 2/3, medida que começa em 30% e enche 0,2% por quadro com o peixe dentro e esvazia 0,3% fora, peixe que encolhe 1 cm a cada 800 ms fora, baú do tesouro em 15% das fisgadas (aparece de 1 a 3 s, enche 1,35% dentro da barra e perde 1% fora). Os peixes escolhem alvos e aceleram pela dificuldade e pelo jeito (misto, dardo com saltos, suave, afunda, flutua), como no original. 90 s sem decidir: a linha arrebenta |
| Conferido no servidor | Pescar gasta a minhoca e o servidor sorteia a fisgada (espécie pela raridade — comum 50, incomum 27, raro 14, épico 7, lendário 2 —, tamanho, tesouro e a semente). O aparelho joga com essa semente em quadros fixos de 1/60 s e manda **só em que quadros o dedo apertou e soltou**; o servidor joga de novo (`fishGameRun`), recusa quem termina antes do tempo do jogo e decide se pescou, o tamanho, a qualidade e os pontos. Fisgada aberta que ficou para trás (o app fechou) vira fuga |
| Pontos | Espécie (10 a 200: as raras valem muito mais) × qualidade: Normal ×1, Prata ×1,25, Ouro ×1,5, Irídio ×2. A qualidade vem do tamanho com que o peixe chega (fora da barra ele encolhe) e sobe mais uma se a pescaria foi perfeita (sem sair da barra). Tesouro: +25 pontos e um prêmio (ouro, minhoca, cristais ou DNA) |
| Trilha | 20 níveis de 100 pontos. Grátis: minhocas, ouro, energia, poções, DNA, cristais e, no nível 20, o **Traje do Mestre Pescador** (colete cáqui com bolsos e isca, chapéu de pescador com boia: +6% de coleta e +5% de XP de profissão) e a **receita da Sela da Dama das Águas** (Domador nível 1, ingredientes de nível 1: sem requisito mínimo; a sela nada na água funda, rasteja em terra, +45% de velocidade e bônus de coleta) e o título "Mestre Pescador". Premium (produto `passe_pesca`, R$ 9,99 de referência): 33 minhocas, 130 cristais, energia, DNA, poções Harmonia, Soberana e Celeste, o **Nome das Marés**, a **Aura das Profundezas** e o título "Lenda dos Lagos". Prêmio único que você já tem (traje, receita, sela) vira 100 cristais |
| Resultado | Cartão com o peixe (ícone da espécie), tamanho, qualidade, "Perfeito!", "Novo recorde!", a conta dos pontos, o prêmio do tesouro e a barra da trilha; "Pescar de novo" direto |
| Música e sons | Calipso animado de 152 bpm (baixo saltitante, melodia de steel drum com a oitava de cima, acordes no contratempo, bumbo, palma, chimbal e cowbell) nos menus e no mini game; sons da fisgada, do molinete (clica com o peixe na barra), do quique da barra, do baú aparecendo e abrindo, do peixe pescado e do que escapou, e da minhoca achada |
| Grande Fênix | O prêmio premium do **nível 1 do Passe de Temporada**: a fênix ancestral (modelo próprio em `js/models/mounts.js`: penas douradas, asas largas com as pontas em fogo azul, coroa de três plumas de fogo com auréola e cauda de sete plumas), que voa por cima da água e é a mais rápida do jogo (+80% de velocidade, +10% de XP de profissão e de materiais, +5% de coleta, +4% de docilidade). Destaque no topo do passe; presa à conta; quem já tem recebe 100 cristais no lugar |
| Menu do canto e joystick | Os botões Log, ":)" e Chat viraram um botão só, que abre Eventos, Chat, Emotes e Log (com o aviso de evento). Joystick (preferência deste aparelho): pede ao servidor trechos curtos na direção do dedo e renova antes de acabar; quem decide o caminho continua sendo o servidor. Desde a v0.31.1 vem ligado, no centro do pé da tela acima da aba Diário, e o jogador escolhe o lugar dele (editor no próprio mapa, ao ligar e em Configurações › Mudar posição) |

## Ícones, passe, receitas e a seta das missões (v0.30)

| O quê | Como ficou |
|---|---|
| Ícones dos itens | `js/itemicons.js`: 88 modelos de 16x16 desenhados à mão (frascos, minério, pepita, gemas, galhos, tora, resina, cerne, trigo, legumes, ervas, fios, flores, couro, lã, carne, osso, pelagem, peixes, algas, pérolas, ferramentas, comidas, joias, sela, traje, barco, carta, coleira, fragmentos, página...) pintados com as cores de cada item, com contorno escuro e ampliados por número inteiro. Cada recurso tem o desenho da categoria e a cor do nível (o metal de cada nível, a madeira, a gema, o peixe); receita = o que ela faz + um pergaminho no canto; lendários brilham. Moldura na cor da raridade (incomum verde, raro azul, épico roxo, lendário dourado) |
| Onde aparecem | Bolsa, Empório (comprar e vender), Oficina, fabricação (os ingredientes também), equipamento, Loja de Cristais (cada oferta), Mercado, troca, correio, recompensa diária, prêmios de missão, conquista e chefe, resultado das lutas (materiais, Caçador, receita) e a escolha da poção na docilização. Prêmios viram fichinhas com ícone ("+50 ouro", "2x Poção Dócil") |
| Prévias | Receita de sela mostra a montaria; receita de traje (e o traje na bolsa) mostra você vestido com ele. A aura na Loja de Cristais aparece animada embaixo do seu monstro |
| Itens comprados | Conferidos um a um. A aura não funcionava na prática: a compra só guardava (era preciso equipar em outra tela) e o anel era de 1 pixel. Agora a compra já usa, o anel brilha com faíscas subindo (na luta e embaixo do treinador no mapa, que todos veem) e o prêmio de aura do passe também entra em uso sozinho |
| Passe de Temporada | Cabeçalho com o nível, a barra até o próximo e o tempo que falta; o próximo prêmio das duas trilhas; "Como subir de nível" com cada atividade, os pontos e quantas vezes ela leva a um nível (missão +30, chefe +25, diária +20, Coliseu +12, treinador +8, natureza +4; 100 por nível); o que o premium soma na temporada (cristais, DNA, energia, poções, a Aura da Temporada animada e o título); "Pegar tudo" (comando `pass.claimAll`); a trilha com ícones, que abre no nível de agora e mostra o que está pronto para pegar. Vitórias contra selvagens, treinadores e chefes mostram os pontos ganhos e quanto falta; missão concluída e recompensa diária também avisam |
| Cozinheiro (+10) | Pão de Ervas e Sopa de Raízes (curam a equipe), Espetinho Apimentado, Guisado da Coragem, Peixe ao Molho Arcano, Torta do Viajante e Banquete Elemental (dois atributos nas próximas lutas), Caldo Restaurador, Sopa dos Heróis e Ceia da Aurora (revivem a equipe toda com 25%, 50% e a vida cheia) |
| Fabricante de Poções (+10) | Gota, Frasco e Elixir de Energia (+15, +30 e +50 de energia: os ingredientes custam mais energia para coletar do que o frasco devolve, então é guardar, não ganhar) e os elixires de vitórias: Tônico do Saber, Essência do Saber e Elixir dos Sábios (XP), Tônico e Essência da Fortuna (ouro), Tônico e Essência Genética (DNA). Um elixir mais fraco não entra com um bônus mais forte valendo |
| Joalheiro (+10) | Joias de dois efeitos (e o primeiro anel de velocidade no mapa): Anel do Viajante, Colar do Coletor, Anel do Domador, Colar da Sorte, Anel do Mestre, Colar do Pastor, Anel do Caçador, Colar do Vento, Anel do Guardião e Colar do Sábio |
| Domador (+10) | Petiscos (Crocante, de Carne Seca, Recheado, Gourmet e do Domador): +5% a +20% de docilidade nas próximas 3 a 5 tentativas contra selvagens (soma com as joias; a docilização mostra o petisco em uso). Tintas Vermelha, Verde, Azul, Roxa e Dourada: pintam a cor principal de um monstro (a mesma conta da Tinta de Monstro da Loja de Cristais; criaturas únicas não mudam) |
| Alfaiate (+10) | Jaleco do Alquimista, Avental do Cozinheiro, Armadura de Treino, Vestido de Festa, Túnica do Domador, Jaqueta de Explorador, Manto do Erudito, Armadura do Guardião, Gibão do Mestre Caçador e Traje Celestial, cada um com o seu visual e efeito |
| Ferreiro (+10) | Ferramenta reforçada (nível 4: coleta 8% mais rápida) e de mestre (nível 8: 12% mais rápida e +6% de XP da profissão) para as 5 profissões de coleta (o bumerangue do Caçador ganha XP). A melhor ferramenta que alcança o recurso entra sozinha |
| Ritmo | As receitas novas não mudaram o ritmo: XP de fabricação = o de coletar os ingredientes. `sim-profissoes` e `sim-ritmo` continuam nos alvos (profissão do 1 ao 10 em ~101 h de graça e ~51 h pagando; monstro do 1 ao 100 em 79 h e 41 h) |
| Seta das missões | O servidor calcula, para a missão acompanhada, o próximo ponto a partir do mapa em que o jogador está (`quests.log` › `guide`): o NPC, o chefe, a bancada ou a área de coleta, se é neste mapa; senão, o portal do caminho até lá (só pelos portais que a história já abriu para ele). No mapa, uma seta dourada pula em cima do ponto quando ele está à vista; fora de vista, fica na borda apontando, com o nome e a distância. O quadro da missão diz "Siga a seta: ..." |

## Água, Barco de Madeira e o tutorial das profissões (v0.29)

| O quê | Como ficou |
|---|---|
| Andar na água funda | Só montado numa sela que atravessa a água: o **Barco de Madeira** navega, a **Tartaruga do Rio**, o **Peixe-Voador** e o **Dragão Celeste** nadam e o **Grifo** e a **Fênix** voam por cima. Sem ela, quem toca na água ou num alvo do outro lado recebe "Só dá para chegar ... pela água: só de barco ou com uma montaria que nada ou voa". Troncos mortos e pedras na água bloqueiam o barco; vitórias-régias e juncos não. Na água não dá para descer nem trocar por uma sela que não entra nela (volte à margem antes) |
| Barco de Madeira | Barquinho a remo de tábuas (borda clara, faixa azul, banco, dois remos e uma lanterna baixa na proa). Só aparece na água: lá o treinador senta e rema (os remos entram na água na frente, varrem para trás e voltam por cima; parado, os remos descansam e o casco balança); em terra o treinador anda a pé, sem ganhar velocidade. Preso à conta: não se vende, não se troca e não vai ao Mercado |
| Montarias que voam | Paradas em cima da água continuam no ar batendo as asas (antes elas pousavam ao parar) |
| Peixes | A raça vive na água: nasce e passeia só na água funda das áreas (as outras raças, só em terra) e aparece nadando, com a parte de baixo apagada embaixo d'água e anéis em volta. Peixe a até 2 células da margem se enfrenta da margem; mais longe, só pela água. Toda área com peixes precisa ter água (o servidor confere ao ligar) |
| Dama das Águas | Mora e passeia no meio do Lago Cristalino, a mais de 4 células de qualquer terra firme: a pé ninguém chega nem entra na sala dela. Aparece com o corpo enrolado embaixo d'água, só o pescoço e a cabeça de fora |
| Missão "Ofícios: O Barco de Madeira" | Com a Artesã Iolanda, na Oficina da vila: ela dá um machado, uma picareta e a Receita: Casco de Barco. Etapas: cortar 2 Galhos de Pinho (clareira das toras, sudeste da vila), tirar 1 Minério de Cobre (pedreira, nordeste), aprender a receita na Bolsa, fabricar o Casco de Barco na bancada (Domador nível 1) e entregar o casco a ela. Prêmio: 100 de ouro e o Barco de Madeira. A vila agora só tem recursos comuns, para o tutorial sempre achar o que pede, e cada profissão sempre tem a sua parte dos recursos de cada mapa |
| Capítulo 2 | Depois da represa, o Mateo conta que a Dama vive no meio do lago e manda o jogador à Iolanda: a etapa "faça um Barco de Madeira" passa sozinha para quem já fez a missão. Os peixes do começo do capítulo ficam no canal do rio, ao alcance da margem |
| Mapas | Rio Cristalino 48x50: 16 linhas novas em cima com o Lago Cristalino (ilha com árvores, ilhota de pedra, praias e juncos), sem mexer no resto. Pântano Sombrio 62x34: 18 colunas novas a leste com a Lagoa Escura (passarela de madeira a partir da estrada do leste, tablado de lama, ilhotas e margens que só se alcançam pela água). Áreas de monstros e recursos novos nas duas |
| Ilhas | Recursos também nascem em terra que só se alcança pela água (ilhas): lenha, minério e roça para quem tem barco |

## Visual novo das raças e dos chefes (v0.28)

Tudo aqui é só desenho (os modelos rodam só na tela): nenhuma luta, número ou regra mudou.

**Golpe e conjuração com as mãos.** Quem tem mãos (e não patas) agora golpeia e conjura com elas. O kit dos modelos (`js/models.js`) ganhou o braço de dois ossos que alcança o alvo (`ik2`), o alvo da mão no golpe e na conjuração (`handTarget`: no golpe, a mão da frente vai até o alvo na altura do peito, passando por baixo da cabeça grande, e a outra recua; na conjuração as duas vêm para a frente), o ombro que avança junto (`shoulderAt`), as garras ao longo do antebraço (`clawsAlong`) e a luz da conjuração (`casting`). A mão da frente é a do lado que fica perto da câmera de lado, então o golpe aparece de frente e de lado.

| Quem | Como ficou |
|---|---|
| Réptil (Corpo de Serpente) | Uma cobra de verdade (v0.28.1): o corpo todo no chão em S, rastejando como a Dama das Águas, a frente erguida como naja e o capuz; a cauda muda com as pernas (anéis, clava, espinhos no lombo, perninhas ao longo do corpo, a ponta enrolada) |
| Caninos | Lobo de peito fundo e juba no pescoço; Buldogue de peito largo, pescoço curto e patas abertas. O Lobisomem soca com as garras |
| Felinos | Gato esguio; Guepardo pintado (o "corpo de pantera": não há um corpo chamado Pantera, então ele e a Cabeça de Pantera, agora lisa, fazem a pantera); Esfinge sentada, com as patas da frente esticadas e o colar egípcio de ouro. O Gatuno arranha com as garras |
| Fantasmas | Lençol (o "buu" com a barra ondulada), Névoa (fumaça em anel), Armadura Vazia (placas, ombreiras, tabardo e a gola acesa), Esqueleto (costelas, coluna e o coração aceso) e Noiva Fantasma (v0.28.1, no lugar do Espectro Serpente: corpete, gola de renda, mangas bufantes, saia em sino e o véu). Cabeças: máscara de comédia, caveira, abóbora de lanterna, capuz com os olhos acesos e o olho gigante. Braços de manga, de osso, de braçadeira, de névoa e de fumaça, com mão de luva, algema e corrente, garras ou dedos de osso |
| Deuses | Corpo Divino (anjo guerreiro no estilo da Kayle: couraça e saiote de ouro e três asas de lâminas brancas de cada lado; com Braços Dourados, a espada de luz que corta no golpe), Colosso (titã caído no estilo do Aatrox: armadura escura com o núcleo aceso, ombreiras com espinhos de osso e asas de membrana), Seráfico (o anjo bíblico: um olho gigante dentro de dois anéis de ouro que giram, cheios de olhinhos, e seis asas), Árvore Sagrada (v0.28.1: um ente, o Treant, com tronco de casca como torso, rosto de olhos acesos e barba de musgo, galhada com tufos de folhas, flores e frutos de luz, braços de galho com dedos de graveto e raízes) e Estelar (anjo caído no estilo da Morgana: corpete de céu noturno, gola alta e asas rasgadas do vazio). Elmo de anjo de viseira em T com asas, coroa solar, auréola, três faces e o terceiro olho; Mãos Sábias com cajado |
| Aberrações | Experiências de laboratório que deram errado: Massa Pulsante (retalhos de cores diferentes costurados, um frasco espetado e a mangueira), Aranha (o abdômen é um pote de vidro com o mutagênico, cintas de metal e válvula), Verme (anéis de cores diferentes, grampo, costura, atadura e mangueira), Gosma (fugiu de um béquer quebrado, com a escala no vidro, bolhas de mutagênico, um osso e um parafuso boiando) e Olho Gigante (veias, pálpebra costurada, moldura de metal e o nervo pendurado com fios). Olhos de tamanhos diferentes (um costurado), bocarra com dentes de metal, pedúnculo enfaixado, cérebro num pote de vidro, mandíbula de prótese, pinças desiguais (uma de osso, outra de metal), braço gigante e braço de bebê, ferrões de seringa, garras com atadura, patas de aranha de metal e pernas com tala |
| Elementais | O corpo é o elemento: Núcleo (bola de fogo com chamas em volta e carinha malvada, aglomerado de bolhas d'água, bola de plasma soltando raios, asteroide com crateras e pedrinhas em órbita), Golem (de magma, de água, de metal com bobinas de cobre ou de pedra com musgo), Vórtice (tornado de fogo, tromba d'água e redemoinho de areia listrados; na eletricidade, a nuvem de trovões com raios caindo), Monólito com o rosto esculpido (obelisco de obsidiana com fogo no alto, pilar de gelo, torre de tesla, menir) e os cristais (de fogo, de gelo, de energia e o geodo de ametistas). Cabeças, braços e pernas são do elemento (a chama viva vira jorro d'água, raio ou cristal), e os punhos voam até o alvo. Todos flutuam (v0.28.1) |
| Humanoides | Retrabalho leve: cabeça um pouco menor, braços com cotovelo; o aventureiro com cinto, alça, bolsinha e cachecol, o anão com a barba ruiva trançada e ombreiras de metal, o ogro com a ombreira de espinhos, o cinto de corda e as presas, o goblin com o colete rasgado, orelhas enormes e o narigão, o centauro com a couraça de couro e a aljava; elmo de metal, máscara tribal de madeira com penas |
| Míticos | Retrabalho leve das cabeças (focinho de dragão com mandíbula e sobrancelhas, bico curvo de águia, focinho de cavalo com orelhas, focinho de leão) e um pouco menores; o dragão ganhou as placas e os espinhos no pescoço e o unicórnio a crina esvoaçante |

**Chefes:**

| Chefe | Como ficou |
|---|---|
| Guardiã da Alvorada | No estilo da Kayle e **voando de verdade** (os 6 quadros de voo): armadura de placas de ouro, saia longa com o saiote e o tabardo do sol, elmo de viseira em T com asas e o cabelo de fogo saindo dele, asas de penas brancas batendo e, embaixo delas, as asas de fogo; a lança e o escudo viraram a **espada de fogo** ("Espada Solar"): erguida por cima da cabeça na preparação e descendo num corte no golpe |
| Titã de Basalto | Lava brilhando nas fendas do corpo todo, colunas de basalto nos ombros e nas costas, coração de magma que pulsa e chaminés com fogo; na preparação ergue os dois punhos juntos e no golpe desce os dois no chão à frente, levantando pedras e brasas |
| Arauto do Eclipse | O eclipse virou um sol negro sobre a cabeça, com a coroa de luz de quina (aparece de frente, de lado e de costas); manto em camadas com frisos de luz e o eclipse bordado, máscara meio apagada, mangas largas e um pequeno eclipse em cada mão |
| Hidra do Brejo | Cabeças maiores e diferentes entre si (a do meio com a crista em leque, as do lado com chifres curvos, as de fora com espinhos no queixo), pescoços grossos em S, lama escorrendo; no golpe mergulham de boca aberta e com a língua para fora |
| Rei Espectral | Mais alto e magro, com a caveira de olhos acesos no capuz, a capa real voando atrás, a coroa cravejada e o cetro de almas, que aponta para o alvo no golpe; a lanterna na outra mão |
| Senhor das Brasas | Magma nas fendas do corpo todo, crista de chamas com espinhos de obsidiana, barriga em brasa, cabeça maior com dois pares de chifres; empina na preparação e cospe fogo no golpe |

O Colosso de Pedra também bate com o punho da frente (o que aparece de lado). Materiais novos na paleta: abóbora, carne, vidro, gosma (mutagênico), atadura, ferrugem, luz divina, nuvem de tempestade e o roxo do vazio.

### Ajustes da v0.28.1

Também só desenho (nada muda nas lutas, nos números nem no servidor):

| O quê | Como ficou |
|---|---|
| Corpo de Serpente (répteis) | Rasteja como a Dama das Águas: o corpo longo fica todo no chão em S, com manchas no lombo, e uma onda corre dele até a cauda nos 4 quadros do rastejar (os mesmos da Dama: `walkC` e `SLITHER`), na luta e no mapa (selvagens e companheiros do bando também). A frente se ergue como naja (o pescoço de ventre claro, com os bracinhos e as costas do elemento nele); no golpe dá o bote e na preparação empina. A cauda muda com as pernas: anéis (Cauda Grossa), clava, espinhos no lombo, dois pares de perninhas que remam no ritmo da onda (Pernas Robustas) e a ponta enrolada no chão (Corpo Enrolado) |
| Noiva Fantasma (fantasmas) | No lugar do Espectro Serpente, que não combinava com as outras partes: um vestido de noiva que flutua, com corpete de cintura fina e botões de pérola, gola alta de renda, mangas bufantes (os braços saem delas), faixa com laço atrás, saia em sino com dois babados de renda e o véu longo saindo do alto da cabeça, esvoaçando para trás no andar. A cabeça é um rosto pálido com grinalda de pérolas, e as cinco cabeças, os cinco braços e as cinco partes de baixo encaixam nele como nos outros corpos (mesmas habilidades da parte, só o nome e o desenho mudaram) |
| Árvore Sagrada (deuses) | Um ente (Treant): tronco de casca grossa como torso, curvado para a frente, com nós e musgo nos ombros; a cabeça é o alto do tronco, com a testa de casca pesada, o nariz de nó, os olhos acesos de luz divina e a barba de musgo; o cabelo de folhas e a galhada com tufos, flores e frutos de luz; braços de galho nodosos com dedos de graveto e raízes no pé do tronco (penduradas quando flutua) |
| Elementais | Todos flutuam, com qualquer parte de baixo: as Pernas de Pedra viraram coxa, canela e pé em blocos soltos, presos pela luz do elemento (na v0.28.2 deram lugar às Raízes Elementais), e a Base Sólida virou uma ilha do elemento (rocha de magma, gelo, metal ou pedra) de ponta para baixo, com pedrinhas caindo. O andar deixou de ser passada: o corpo sobe e desce numa onda no ar e os braços e as partes de baixo balançam juntos, como um pêndulo |
| Desmaio de quem rasteja | A serpente (e a Dama das Águas) só rola de lado e baixa o pescoço até o chão; antes, o tombo para a frente levantava a cauda no ar |

### Ajustes da v0.28.2

Duas partes de baixo trocaram por outras que combinam mais com a raça. Só o nome e o desenho mudaram: as habilidades são as mesmas (monstros salvos continuam iguais nas lutas).

| Raça | Antes | Agora |
|---|---|---|
| Elementais | Pernas de Pedra (blocos de pedra soltos) | **Raízes Elementais**: cinco raízes do próprio elemento penduradas embaixo do corpo, cada uma com um galhinho e a ponta acesa: lava com veios de fogo e a gota em brasa, fios d'água pingando espuma, raios que se ramificam (eletricidade) e raízes de pedra com musgo e cristais na ponta. Flutuam como o resto da raça e, no andar, vão juntas para trás. Habilidades: Terremoto, Muralha e Raízes Primordiais |
| Deuses | Pedestal (de mármore, com o deus em pé no chão) | **Lótus Sagrada**: o deus flutua sobre uma flor de lótus, descendo para dentro dela: três anéis de pétalas rosadas de miolo branco (as de fora abertas, quase deitadas, as de dentro em pé), o miolo de ouro, duas folhas redondas e o brilho divino embaixo; no andar a flor balança de leve. Com as Asas Seráficas o deus fica pousado na flor (não voa). Habilidades: Enraizamento Divino, Muralha Divina e Redoma |

## Batida de asa de verdade (v0.27)

**O problema.** A batida antiga tinha 3 quadros (asa em cima, no meio e embaixo) e a asa era uma peça só, girando inteira em volta de um ponto do corpo (nas aves e nos míticos) ou presa na ponta do braço (no deus alado). Nos dois chefes alados era pior: o cotovelo e o punho só subiam e desciam, então os ossos da asa esticavam e encolhiam a cada batida. E o corpo não se mexia: só as asas.

**A batida nova** é um ciclo de 6 quadros, como o de uma ave de verdade (o golpe de força para baixo e a recuperação dobrada):

| Quadro | Asas | Corpo |
|---|---|---|
| 1 | No alto, quase em pé, abertas e inclinadas para trás | No ponto mais baixo |
| 2 | Descendo esticadas, a ponta entortada para cima pela resistência do ar | Começa a subir, empinando de leve |
| 3 | Abertas na horizontal, varrendo para a frente | Subindo |
| 4 | Embaixo do corpo e à frente | No ponto mais alto |
| 5 | Subindo dobradas em Z: o punho vai na frente, a mão vem arrastada para trás e para baixo | Afundando, com o focinho baixando |
| 6 | O punho chega no alto, a mão ainda atrás, abrindo | Afundando |

- **Asa articulada** (`Models.kit.wingArm` em `js/models.js`): úmero, antebraço e mão de comprimento fixo, presos no ombro e girando nele. A dobra é a das aves (em Z: o úmero vai para trás, o antebraço volta para a frente e a mão vai para trás), a varrida gira a asa dentro do plano dela (a asa erguida inclina para trás e a abaixada vai para a frente, o caminho da ponta das aves em voo) e a asa vai **pronada** na descida (o bordo da frente mais baixo) e **supinada** na subida.
- **Asa de penas** (`featherWing`): placas no plano da asa com o lado de baixo mais claro (como as coberteiras de baixo das aves: é o lado que aparece de lado com a asa erguida), as secundárias no braço e as primárias em leque na mão. Dobrada, as penas deitam para trás ao longo do corpo e o leque fecha.
- **Asa de membrana** (`membraneWing`): os dedos abrem na descida e fecham na subida, com os ossos saltando por cima da membrana, a borda recortada entre as pontas e a membrana presa no flanco.
- **O corpo no ritmo**: o modelo inteiro sobe e desce e empina com a batida (dentro do quadro, sem o estica-e-achata do sprite); a cabeça compensa e fica mais parada que o corpo; a cauda vem atrasada (desce enquanto o corpo sobe).

**Quem mudou:**

| Quem | Como ficou |
|---|---|
| Aves que voam (Pássaro, Águia, Beija-flor) | Os 5 tipos de asa viraram asas de penas articuladas, mais curtas e largas (no estilo dos monstros, de cabeça grande); as asas largas com a mão na cor de marcação, as plumadas com as penas alternadas, a de rapina maior, a lâmina com o fio de metal na borda. O Beija-flor continua batendo na horizontal (a asa varre para a frente e para trás), como os de verdade parados no ar |
| Míticos alados | Asa de dragão (membrana na cor de marcação, dedos e polegar com garra), emplumada (branca, a parte de baixo e as pontas na cor de marcação) e rúnica (de luz). Asas maiores, do tamanho do corpo; a cabeça fica parada e a cauda acompanha |
| Deus de Asas Seráficas | As asas saíram das mãos e foram para as costas, entre as omoplatas (brancas, pontas douradas); os braços ficaram curtos, dos lados |
| Dragão da Tormenta | Asa de membrana articulada, com batida mais curta e pesada (é enorme) e as asas mais erguidas; a cabeça no alto do pescoço fica quase parada e uma onda desce pela cauda no ritmo da batida |
| Fúria dos Céus | No ar o corpo deita para a frente (as aves voam de corpo quase na horizontal), as garras vão recolhidas para trás, a cabeça fica de nível e a cauda em leque acompanha a batida com atraso; as asas de penas giram no ombro |
| Grifo e Fênix (montarias) | Voando, a mesma asa articulada, com o corpo (e o treinador na sela) subindo no fim da descida; parados, as asas ficam dobradas encostadas no flanco |

**Onde aparece:** na luta (inclusive na demonstração das habilidades), no mapa (selvagens, bandos e chefes), na vitrine do título e no catálogo (`tools/gerador.html`). Os quadros de voo são `fly0`…`fly5` (`MonsterSprites.FLY`); quem voa não usa mais os quadros de passo, e a tela escolhe o quadro pela fase da batida (`MonsterSprites.flapPose`). Os chefes que voam não fazem mais a tela tremer como passadas, nem na luta nem no mapa (o mapa já dizia "quem voa não pisa").

**Custo:** os quadros de quem voa ficaram de 1,3 a 2 vezes mais caros de montar (mais peças na asa e 3 quadros a mais por vista). São feitos uma vez, em segundo plano, e guardados.

**Decisões minhas (revisem):** asas maiores em alguns monstros (Pássaro, Águia, míticos e deus), para aparecerem em volta da cabeça grande; o lado de baixo das asas de penas mais claro (a barriga) e, na asa emplumada dos míticos, na cor de marcação; no alto da batida as asas ficam a 70° (e não em pé de vez, 90°), para aparecerem dos lados da cabeça de frente e atrás dela de lado; o corpo sobe e desce cerca de 1 pixel em cada sentido no tamanho normal (mais nos chefes, que são enormes).

Testes novos (`tools/test.js`): o ciclo tem 6 quadros e fecha em si mesmo; no alto as asas ficam erguidas e abertas e embaixo abaixo do corpo; na descida a asa vai esticada e pronada e na subida dobrada e supinada; o corpo sobe na descida e afunda na subida; os ossos da asa têm o mesmo tamanho em todo quadro, dos dois lados, presos no ombro; a dobra é em Z; a asa erguida inclina para trás e a abaixada vai para a frente; todo voador (aves, míticos, deus alado e os dois chefes) monta todos os quadros sem conta quebrada e o corpo sobe e desce com a batida; quem voa usa os 6 quadros da batida e nenhum de passo, e quem anda não ganha quadros de voo; a luta, o mapa e a vitrine escolhem o quadro pela fase da batida.

## Praça da vila e coleta de nível 1 (v0.26)

**A vila cresceu** de 44×34 para 56×44 células (mais 65% de área), porque o canto nordeste tinha ficado espremido (Laboratório, Empório, barracas, lago e coleta um em cima do outro) e o Coliseu encostava na mata. Agora cada canto é um bairro com espaço em volta:

| Onde | O quê |
|---|---|
| Centro | A praça, com um anel de grama em volta e as quatro estradas chegando no meio de cada lado |
| Noroeste | A Casa de Cura (a noroeste da praça, como o Guia diz) com a casa de enxaimel ao lado e a de sapê mais ao norte |
| Oeste | O rio com a ponte do Carpinteiro Tomasz, a casa de pedra e a horta com o poço |
| Norte | A trilha da Montanha (com o Guarda Idris) e o lago com o píer |
| Leste | A rua do Bosque com o Empório e as duas barracas, o Laboratório logo acima e a pedreira no canto nordeste |
| Sudeste | A Oficina das Profissões (bancada, caixotes e a carroça de materiais), a casa de toras, o Coliseu e a clareira dos lenhadores |
| Sul | A estrada das Ruínas, com a Vigia Imani no portão |

As direções que os moradores falam continuam certas (Casa de Cura a noroeste da praça, Empório e barracas a leste, Laboratório logo acima deles, Bosque a leste, ponte a oeste, Montanha ao norte, Ruínas ao sul). Os portais dos outros mapas acham a chegada na vila pelo nome, então só os destinos mudaram (Bosque, Rio e Montanha tinham sido mexidos no editor: lá foi trocado só o destino do portal).

Antes, o centro da Vila Alvorada era um retângulo de calçamento cinza liso com quatro tufos de flores, a estátua e o poço no meio. Agora é uma praça de verdade:

| O quê | Como é |
|---|---|
| **Calçada portuguesa** (terreno `o`) | Pedrinhas de calcário claro, cada uma de um tom, com o rejunte de areia, e a onda preta (como a de Copacabana) correndo a uma célula da borda; a beira se desfaz em degradê no chão em volta (abaixo) |
| **Mosaico do Sol** (terreno `r`) | Um sol de 16 raios dourados e vermelhos feito das mesmas pedrinhas, com aro claro e borda de basalto; o desenho se ajusta ao tamanho da mancha de `r` no mapa |
| **Chafariz** (`fountain`, 4×2) | No meio do mosaico: bacia redonda de pedra clara com a água e anéis de reflexo, coluna com uma taça, jatos caindo na bacia e o sol dourado da Vila Alvorada no alto |
| **Canteiros** (`planter`, 3×2) | 4 canteiros elevados de pedra nos cantos da praça, com grama e flores: os do oeste com cipreste e flores amarelas, os do leste com árvore de copa redonda e flores rosa (os dois estilos se alternam) |
| **Bancos** (`bench`, 2×1) | 4 bancos de tábuas com pés e braços de ferro, dos lados do mosaico |

**A beira da praça se desfaz no chão (v0.26.1).** A primeira versão era um bloco de borda reta com moldura de basalto, e parecia colado no cenário. Agora a borda é irregular e vira um degradê: perto dela as pedrinhas rareiam e se sujam de terra, algumas faltam (aparece a terra batida embaixo, e onde o lado de fora é grama, a grama entra entre as pedras) e outras se soltam por cima da terra e da grama em volta, cada vez mais raras. A praça fica no meio de um largo de terra batida que abre a boca das quatro estradas, e a grama só chega perto dela nos cantos.

A estátua ficou no alto do mosaico, a caixa do correio e os 4 postes na calçada, o Guia Elias na frente do chafariz (olhando para quem chega) e o poço foi para a horta, que ganhou caminhos de terra em cruz entre os canteiros (o espantalho mudou de canto).

**Coleta de nível 1 na vila.** Antes eram 5 recursos ao mesmo tempo (plantação, lenha e pesca, sem minério) que podiam nascer em qualquer canto da vila (a plantação, em qualquer grama ou terra, até no meio das estradas). Agora são **8 por canal, todos de nível 1, sorteados com o mesmo peso entre as 4 profissões de coleta (em média 2 de cada)**, cada profissão no seu lugar:

| Profissão | Onde |
|---|---|
| **Pescador** | No lago do norte, de pé na margem ou no **píer** de madeira novo (no meio do lago, a água funda, só com montaria que nada, como nos outros mapas) |
| **Mineiro** | Em volta da **pedreira** (`quarry`, 3×2), no canto nordeste: rocha cinza cortada em degraus, veios e pepitas de cobre, blocos cortados no chão e a picareta cravada no degrau de cima |
| **Lenhador** | Na clareira do canto sudeste, ao lado do Coliseu, entre os tocos, as toras empilhadas e o pinheiral |
| **Fazendeiro** | Nos caminhos de terra entre os canteiros da horta |

Para isso, `recursos.json` ganhou o campo opcional **`areas`**: retângulos por profissão (`"miner": [[47, 5, 53, 8]]`), e só os lugares de dentro valem para aquela profissão (as que não aparecem continuam usando o mapa todo). O servidor confere os retângulos ao ligar e continua escolhendo os lugares pelo mapa (ao lado de pedra para o minério, de árvore para a lenha...), longe de portas, NPCs e da chegada.

**Decisões minhas (revisem):** a praça segue o calçadão de Copacabana (pedras claras com a onda preta) e o sol do mosaico é o da Vila Alvorada; a pedreira é de cobre porque o Cobre é o metal de nível 1; o lago, a pedreira e a clareira ficam fora do caminho de quem passa (nenhum deles encosta numa estrada); a vila maior deixa a caminhada um pouco mais longa (da beira da praça até cada saída são de 17 a 21 células; antes, de 12 a 15).

Testes novos: o chafariz fica no meio do mosaico do sol, a praça tem calçada, 4 canteiros e bancos; a beira da praça se desfaz em degradê no chão em volta, sem moldura escura (o chão da vila é desenhado de verdade no teste, sem navegador); as direções que o Guia dá batem com o mapa (Casa de Cura a noroeste da praça, Empório e barracas a leste, Laboratório logo acima); a vila tem recursos de nível 1 das 4 profissões, cada uma só dentro da área dela (pesca na água, perto do píer; minério ao lado da pedreira; lenha ao lado de árvores, do toco e das toras; plantação na terra da horta) e o conferidor recusa `areas` errado (`tools/test.js`); os recursos que o mundo cria na vila nascem só nas áreas (`tools/test-profissoes.js`).

## Vila com construções próprias (v0.25)

Antes, o Laboratório e o Empório eram a mesma casa marrom, lado a lado, e a Casa de Cura era o mesmo casarão com outra cor de telhado. Agora cada construção é reconhecível de longe:

| Construção | Como é |
|---|---|
| **Casa de Cura** (`clinic`, 6×3) | Reboco branco, telhado verde-água com claraboias, frontão com o coração e a cruz num disco branco, porta dupla de vidro sob a marquise com luminárias, janelas de arco com floreiras e canteiros de ervas na entrada |
| **Laboratório** (`lab`, 4×2) | Blocos de pedra azulada com frisos e cano de cobre, teto de zinco com uma cúpula de vidro (algo verde cresce lá dentro), chaminé de metal soltando fumaça verde, antena com luz vermelha, porta de aço com escotilha, placa com a hélice de DNA, escotilha de líquido borbulhando e uma janela com frascos |
| **Empório** (`shop`, 4×2) | Fachada de loja (sobe acima do telhado) com a tabuleta pintada (moeda, poção e saco), toldo listrado vermelho e creme, duas vitrines (poções e maçãs; pão, queijo e sacos), porta de madeira com vidro, placa da moeda pendurada, barril de maçãs e sacas de grão |
| **Casas dos moradores** (`house` 4×2, `bigHouse` 6×3) | 4 estilos: enxaimel (reboco e vigas, telha de barro, floreiras), pedra (cor da pedra do bioma, ardósia, venezianas verdes, porta de arco, hera), toras (pontas das toras nos cantos, tabuinhas com musgo, alpendre com banco e lampião) e taipa (sapê arredondado, janelas redondas, porta azul, vasos de barro). Nunca se repetem no mesmo mapa; cada bioma começa pelo seu (pedra na montanha e no vulcão, toras no rio e no pântano, sapê na planície e na vila) |
| **Barracas de feira** | 4 cores (toldo e mercadorias) que se alternam: as duas da vila agora são diferentes |

**Por dentro:** a Casa de Cura tem piso de azulejo branco e verde-água, paredes brancas com faixa verde-água, armários de remédios (portas de vidro com frascos e a cruz verde) e os leitos; o Laboratório tem piso de ladrilho xadrez de aço, paredes de chapa com rebites e um cano de cobre, tanques de cultivo com uma criaturinha dormindo, bancadas e estantes; o Empório tem prateleiras de mercadorias (poções, sacos de grão, pães e queijos com etiquetas), barris e caixotes. O Saguão do Coliseu continua de pedra.

Os textos do Guia e da missão que mandavam procurar o "casarão verde" agora descrevem a casa branca com o coração na fachada. Só mudaram arte e conteúdo: os pés das construções, os caminhos e as portas continuam onde estavam.

**Decisões minhas (revisem):** o símbolo da Casa de Cura é um coração com a cruz (e não a cruz vermelha sobre fundo branco, que é o emblema protegido da Cruz Vermelha); as casas escolhem o estilo pela ordem no mapa a partir do estilo do bioma (dá para trocar a ordem em `HOME_STYLE_OF`); a fumaça das chaminés é parada (desenhada no sprite).

Testes novos: nenhuma construção da vila repete o desenho de outra; Casa de Cura, Laboratório, Empório e Coliseu são construções próprias com a porta levando ao interior de cada uma; e cada interior tem o seu piso e os seus móveis (`tools/test.js`).

## Experiência pela diferença de nível (v0.24)

Cada vitória compara o nível de cada inimigo com o do **monstro mais fraco que lutou** (`levelXpMult` e `XP_LEVEL` em `js/data/items.js`, a mesma conta no servidor e na tela):

| Inimigo (comparado ao seu mais fraco na luta) | Experiência |
|---|---|
| 5 ou mais níveis abaixo | nenhuma |
| 4 · 3 · 2 · 1 abaixo | 20% · 40% · 60% · 80% |
| do mesmo nível até 5 acima | inteira |
| 6 · 7 · 8 · 9 · 10 acima | 90% · 80% · 70% · 60% · 50% (10 acima é o teto das lutas) |

| O quê | Como funciona |
|---|---|
| **Quem decide** | O monstro de nível mais baixo entre os que entram na luta (não a equipe ativa inteira). Levar um monstro fraco junto com dois fortes continua valendo: a experiência é medida pelo fraco e dividida entre os três como sempre (sozinho 100%; com 2, 81% cada; com 3, 75% cada) |
| **Cada inimigo conta** | No bando e na equipe do treinador, cada monstro é comparado ao seu mais fraco (o total é a soma da XP de cada um vezes a dele). No Soberano e no Boss Global, o chefe é comparado ao mais fraco que **cada jogador** levou: no grupo, cada um ganha pela própria equipe |
| **O que não muda** | Ouro, DNA, itens, receitas, a extração do Caçador e os pontos do Passe. Bônus de XP (Loja de Cristais, passe premium, assinatura), a revanche pela metade e o nocauteado com metade continuam valendo por cima. Coliseu e duelo não dão experiência |
| **Na tela** | A escolha da equipe e o painel do chefe mostram a regra e, com a escolha atual, quanto a vitória vai render ("Experiência desta vitória: −30%..."); o resultado explica a experiência menor (o servidor manda `xpLevel: { min, mult }` nas recompensas). No mapa, o nível dos monstros e chefes fica **em cinza** quando não dá experiência a nenhum monstro da equipe (todos 5 ou mais níveis acima dele), **apagado** quando dá menos mesmo escolhendo bem quem luta e **vermelho** quando é forte demais (teto das lutas) |
| **Ritmo** | A história não mudou: ~19,5 h de jogo de graça e ~11 h pagando até o 50 (`npm run sim-ritmo`; `npm run sim-economia`: 13,1 h de modelo, DNA 31%, cristais 625), com o jogador preferindo as áreas que ainda rendem. Depois do 50, farmando os Alfas mais fortes do Santuário (48–50), a experiência acaba no **nível 55** (~25 h de graça, ~14 h pagando); o Arauto do Eclipse (nível 56, Boss Global em grupo) rende até o 60 |
| **O 1 ao 100** | Passa a depender das regiões acima do 50. O `sim-ritmo` mede com a escada continuando (regiões de 6 níveis, no ritmo da história): **~79 h de graça e ~41 h pagando** com a curva de XP de agora (alvos ~70 h e ~35 h, dentro da folga). Quando essas regiões existirem, conferir de novo com elas (`xpCurve.post`) |

**Decisões minhas (revisem):** quem decide é o mais fraco *que lutou* (assim dá para subir um monstro novo levando dois fortes, e quem deixa o fraco de fora ganha pela equipe que lutou); só a experiência muda (ouro, DNA e itens ficaram como estavam); no mapa a cor considera a melhor escolha possível de quem luta (cinza só quando nenhum monstro da equipe ganharia nada); a curva de XP depois do 50 ficou como estava, porque com a escada continuando no ritmo da história ela já dá o alvo do 1 ao 100.

Testes novos: a conta da regra (−5 → nada, −4 → 20%, +6 → 90%, mínimo 10 contra 16 → 90%, teto → 50%; `tools/test.js`); no servidor, vitórias contra selvagens montando a equipe em volta do nível deles (5 abaixo: sem XP e com o aviso; 4 abaixo: 20%; até 5 acima: inteira; 6 acima: 90%), o bando bem abaixo da equipe sem XP e a revanche do treinador com o mais fraco no nível dele (`tools/test-server.js`); a XP de quem paga com a regra (`tools/test-economia.js`).

## Progressão até o nível 50 (v0.23)

As regiões são uma **escada**: cada uma começa no nível em que a anterior termina (sem se misturar), e a história leva do nível 1 ao 50.

| Cap. | Região | Selvagens (da entrada ao fundo) | Soberano | Treinadores da história |
|---|---|---|---|---|
| 1 | Bosque Verdejante | 1–7 (orla 1–3 · lago 2–4 · mata 3–5 · acampamento e clareira 5–7) | Rei do Bosque, 7 | 4 a 7 |
| 2 | Rio Cristalino | 8–13 (margem leste 8–10 · leito seco 9–11 · margem oeste 10–12 · lago 11–13) | Dama das Águas, 13 | 9 a 13 |
| 3 | Pântano Sombrio | 14–19 (brejo 14–16 · poças 15–17 · coração do lodaçal e laboratório 17–19) | Rainha do Lodo, 19 | 16 a 19 |
| 4 | Montanha Rochosa | 20–25 (encosta 20–22 · pedreira 21–23 · mina e pico 23–25) | Colosso de Pedra, 25 | 21 a 25 |
| 5 | Planície Tempestuosa | 26–31 (campos 26–28 · capinzal 27–29 · campo de raios 28–30 · olho da tempestade 29–31) | Fúria dos Céus, 31 | 28 a 31 |
| 6 | Cratera Vulcânica | 32–37 (encosta quente 32–34 · campo de lava 33–35 · margem da lava 34–36 · borda da cratera 35–37) | Senhor das Brasas, 37 | 33 a 37 |
| 7 | Ruínas Assombradas | 38–43 (cemitério 38–40 · colunata 39–41 · muralhas 40–42 · salão do eco 41–43) | Rei Espectral, 43 | 41 a 43 |
| 8 | Santuário Celeste | 44–50 (jardim 44–46 · templo 46–48 · nuvens 48–50) | Guardiã da Alvorada, 50 | 46 a 50 |

| O quê | Como funciona |
|---|---|
| **Dentro de cada região** | As áreas perto da entrada ficam no nível de quem chega (o do Soberano anterior); as do fundo, de 4 a 6 níveis acima (com +10% de dano por nível de diferença, o fundo é desafio de verdade até a equipe crescer); o Soberano fica no topo da faixa. Os treinadores gerados de cada região seguem a faixa do bioma (`BIOMES.levels`, igual à das áreas do mapa) e os da história ficam dentro dela, com o líder no topo |
| **Bosses Globais** | Um pouco acima de quem acabou de abri-los (até o teto das lutas): Hidra do Brejo **34** (fim do cap. 5), Titã de Basalto **46** (cap. 7), Dragão da Tormenta **52** (fim da história) e Arauto do Eclipse **56** (depois do Dragão: o desafio final, para grupos que passaram do 50) |
| **Ritmo** | `npm run sim-economia`: ~13 h de modelo do 1 ao 50, de ~0,8 h (bosque) a ~2,2 h (santuário) por capítulo; no jogo, **~19 h de graça e ~11 h pagando** (`npm run sim-ritmo`: nível 40 em ~14 h, 50 no fim da história). Antes a história acabava no 30 (~12,6 h) e o 50 chegava no mesmo tempo, farmando o Santuário: agora esse tempo é todo de conteúdo |
| **Depois do 50** | O farm nas áreas mais fortes (os Alfas do Santuário, 48–50), o Soberano e os Bosses Globais. A curva de XP ganhou a parte `post` (do 50 em diante, em `ECONOMY.xpCurve`) para o 1→100 continuar em **~70 h de graça e ~36 h pagando** |
| **Economia** | A história mais longa luta mais em nível alto: o ouro por nível dos selvagens caiu de 4 para 2,5 (fim da história com ~100 mil de ouro: o ouro por hora ficou parecido com o de antes) e o DNA por nível de 0,35 para 0,1 (~30% das melhorias possíveis de uma equipe de 3; alvo 25–35%). Cristais grátis na história: ~625 (alvo 500–700) |
| **Caçador** | O nível do recurso extraído acompanha a escada: 5 níveis de monstro por nível de recurso (monstro 1–5 → recurso 1 ... 46+ → 10). Os recursos das profissões nos mapas não mudaram |
| **O equilíbrio das lutas não mudou** | `npm run sim-chefes` antes e depois, na mesma rodada: média dos 12 chefes com a equipe planejada no mesmo nível 72% → 71% (sem plano 15% → 12%; tabela em HISTORIA.md); os selvagens dão o mesmo no nível 45 e no 20 (`npm run sim-estrategia 100 45`). O Titã de Basalto ficou mais perto da meta (97% → 70%; meta ~75%) |

**Decisões minhas (revisem):** faixas de 6 a 7 níveis por região (o bosque 1–7 e o santuário 44–50), sem sobreposição, e o Soberano no topo; a história ficou mais longa (~19 h de jogo em vez de ~12,6 h) porque agora leva ao 50, mas o 50 chega no mesmo tempo de antes; o Arauto do Eclipse em 56 (o desafio de depois do 50); o ouro e o DNA por nível baixaram para o ouro por hora e o DNA no fim da história ficarem como antes; os recursos das profissões por mapa ficaram como estavam.

Testes novos: as regiões em escada sem sobrepor até o 50, cada uma com pelo menos 5 níveis e o bioma com a mesma faixa, o Soberano no topo, os treinadores da história na faixa da região e os Bosses Globais acima da região em que abrem e ao alcance do teto das lutas (`tools/test.js`); o nível do recurso do Caçador (`tools/test-profissoes.js`); o teto das lutas no Santuário novo (`tools/test-sistemas.js`).

## Montarias únicas e animações de coleta (v0.22)

| O quê | Como funciona |
|---|---|
| **Montarias próprias** | As 12 selas trazem criaturas feitas só para isso (`js/models/mounts.js`), nada do gerador de monstros: Lobo Cinzento, Lagarto Corredor, Ave Corredora, Lince, Tartaruga do Rio, Lobo Alfa, Tigre de Guerra, Peixe-Voador, Grifo, Dragão Celeste e, nas obras-primas, Unicórnio e Fênix. Cada uma com sela, manta, rédeas e detalhes próprios (crina, chifre, listras, carapaça, asas de penas, chamas) |
| **Treinador montado** | Sentado na sela, pernas nos flancos e mãos nas rédeas. Montaria e treinador são desenhados à parte e juntados pela profundidade de cada pixel: o pescoço passa na frente das pernas e o treinador na frente da garupa, em todas as 8 direções |
| **Andar** | Cada montaria tem o seu passo (galope do lobo, do tigre e do unicórnio; corrida do lagarto e da ave; saltos do lince; passo firme da tartaruga; voo do grifo e da fênix; ondulação do dragão), em 6 quadros que avançam com a distância percorrida (as patas não "patinam"). Parada, respira e pisca. Os quadros são feitos aos poucos e os da direção de agora ficam prontos enquanto ela está parada |
| **Nadar e voar** | Na água funda, as que nadam (tartaruga, peixe-voador e dragão) ficam com só o lombo de fora, com anéis em volta e esteira andando. Grifo e fênix levantam voo enquanto correm (a sombra fica no chão); peixe-voador e dragão flutuam |
| **Coleta** | Cada profissão com o seu golpe em 3 tempos (preparar, golpear, voltar): picareta no minério, machado na madeira, enxada na terra; a vara de pesca lança, espera com a boia balançando (e às vezes afundando) e puxa no fim. A ferramenta tem a cor do nível dela (Cobre a Oricalco). Faíscas e lascas, serragem e folhas, terra e brotos, respingos: saem do recurso, que treme a cada golpe, e o que foi coletado salta até o treinador (o peixe pula da água). Sons próprios para cada golpe, a linha e o peixe |
| **De lado, sempre** | Quem coleta vira para o recurso, mas de lado ou na diagonal (de frente ou de costas o golpe some atrás do corpo); olhando para o oeste, a ferramenta passa para a mão esquerda, do lado da câmera. Montado, coleta da sela, com o golpe descendo pelo flanco da montaria |
| **Todos veem** | O servidor avisa a todos qual recurso cada jogador coleta e o nível da ferramenta: os outros veem o mesmo golpe, a mesma ferramenta e a mesma linha de pesca |
| **Caçador** | No fim da vitória em que o Caçador extrai algo (selvagens e chefes), o bumerangue sai do treinador, passa girando por cada monstro vencido soltando brilhos nas cores do que saiu e volta, antes da docilização e do resultado |
| **Telas** | A bolsa e *Profissões › Equipamento* mostram cada sela com o retrato da própria montaria e o jeito de ela andar |

Prévia animada de todas as montarias (8 direções, correndo, paradas, nadando, com e sem o treinador) e dos golpes de coleta a pé e montado: `tools/montarias.html` (modo dev).

**Decisões minhas (revisem):** as aladas voam só correndo (paradas, pousam); o golpe da coleta é sempre de lado ou na diagonal e vai para a mão esquerda olhando para o oeste; a vara puxa no último pouco mais de meio segundo da espera (só quem pesca sabe quanto falta: os outros veem lançar e esperar); montado, o golpe no chão desce pelo flanco da montaria; os ícones das selas mostram a montaria parada de três quartos.

Testes novos (`tools/test.js`): toda sela com uma montaria própria registrada (sem aparência de monstro) e nenhuma repetida; nado igual na sela e no modelo; todas as poses montam com assento e a linha da água; a corrida muda ao longo do passo; cada montaria desenhada com o treinador por cima; as 4 ferramentas nas 3 fases, nas duas mãos, a pé e montado, com a mão alcançando o cabo; a mão esquerda é o espelho da direita; a ponta da vara aparece em toda direção; todo som pedido pela tela existe. `tools/test-mmo.js`: o Caçador extrai do Soberano e a tela recebe o que saiu. `tools/test-profissoes.js`: todos veem a montaria pelo modelo.

## Ritmo de progressão (v0.21)

| O quê | Como funciona |
|---|---|
| **Alvos** | Monstro do 1 ao 100: ~70 h de jogo de graça (7 dias de ~10 h) e ~35 h pagando (4 dias). Profissão do 1 ao 10: ~100 h de graça e ~50 h pagando. Conferidos por `npm run sim-ritmo` (alvos e modelo no começo de `tools/sim-ritmo.js`) |
| **Quem paga** | O **Passe de Temporada premium** (na temporada em que foi comprado) e a **assinatura** dão **+50% de experiência cada** para os monstros (natureza, treinadores e chefes) e para as profissões (coleta, Caçador e fabricação). Juntos, o dobro. Somam com o Bônus de XP da Loja de Cristais (+50% por 20 vitórias) e com o XP de profissão de joias, selas e skins. O servidor confere o passe da temporada de agora e a validade da assinatura; o resultado da luta mostra os bônus que valeram, e a tela de Profissões, o bônus de agora |
| **XP dividida** | Cada monstro além do primeiro soma 62,5%: sozinho, o monstro leva toda a experiência; com 2, cada um leva 81%; com 3, 75% (antes: 100%, 58% e 41%). Levar menos monstros ainda rende um pouco mais para cada, mas a equipe de 3 deixou de ser castigada |
| **Curva de XP** | Até o nível 30 (fim da história) cada nível pede 1,8× o que pedia, na mesma proporção da XP dividida da equipe de 3: **a história tem o mesmo ritmo** (`npm run sim-economia`: ~8,4 h de modelo, ~12,6 h de jogo). Depois do 30, cada nível pede ainda mais (`late` em `ECONOMY.xpCurve`): do 30 ao 100 são ~2,3 milhões de XP, de 9 a 110 vitórias contra os Alfas do Santuário por nível |
| **Revanche contra treinador** | Metade da experiência (como já era com o ouro e o DNA): o farm de verdade é na natureza, contra os Alfas e os bandos |
| **Ritmo medido** | De graça, equipe de 3: fim da história em ~12,6 h (nível 30), nível 40 em ~15 h, 60 em ~23 h, 80 em ~40 h e **100 em ~69 h**. Pagando: história em ~7,7 h e **100 em ~36 h**. Um monstro sozinho (farmando sem a equipe a partir de 10 níveis acima dos Alfas): ~56 h de graça e ~29 h pagando |
| **Profissões** | XP para subir: 220 × N^2,4 (o primeiro nível sai em ~18 coletas; o último pede ~1.000). **Coleta**: ~4.000 coletas de graça (~100 h com ~85 s por recurso entre andar, achar um livre e esperar) e ~4.900 de energia, uns 10 dias com a recuperação e as missões diárias; pagando, ~2.000 coletas em ~50 h e uns 4 dias de energia de assinante. A energia de coleta é só a da raridade (1 a 5; não sobe mais com o nível). **Caçador**: cada recurso extraído dá 38% do XP de coleta (as lutas não gastam energia): ~100 h de lutas de graça, ~50 h pagando. **Fabricação**: cada receita rende o XP de coletar os ingredientes dela (ingrediente raro, mais XP; a lista de receitas mostra quanto): ~100 h de graça coletando os próprios ingredientes, ~50 h pagando |

**Decisões minhas (revisem):** o passe premium e a assinatura valem +50% cada e somam (em vez de um multiplicar o outro), e somam também com o Bônus de XP da Loja de Cristais (quem tem os três fica com +150%); o bônus de quem paga vale para os monstros e para as profissões; a XP dividida ficou mais suave para a equipe de 3 não ser castigada (e um monstro sozinho não ficar rápido demais); a revanche de treinador rende metade da XP para não virar o melhor farm; o modelo de tempo é 1 min de jogo por vitória farmando e 85 s por recurso coletado, em dias de ~10 h (como no pedido); joias, selas e skins de XP de profissão continuam valendo para todos.

Testes novos: XP dividida, curva depois da história, passe premium + assinatura dando o dobro de XP numa vitória (e o resultado dizendo quais bônus valeram), passe de outra temporada sem bônus (`tools/test-economia.js`); revanche contra treinador com metade da XP (`tools/test-server.js`); XP de cada receita igual ao dos ingredientes, Caçador, energia só pela raridade e o dobro de XP de profissão para quem paga (`tools/test-profissoes.js`).

## Profissões (v0.20)

| O quê | Como funciona |
|---|---|
| **11 profissões, nível 1 a 10** | Todas começam no nível 1 e todas podem chegar ao 10 (XP para subir: 150 × N^1,8; desde a v0.21, 220 × N^2,4). Em *Equipe › Profissões*: níveis e XP, receitas e fabricação, a Oficina e o equipamento. Recurso ou receita bem abaixo do seu nível rende menos XP |
| **Coleta no mapa** | Os recursos nascem pelos mapas (`conteudo/recursos.json`: níveis de cada mapa, quantos ao mesmo tempo e o peso de cada profissão) nos lugares certos: minério perto de pedras, rochedos, cristais e penhascos; madeira perto das árvores; plantas na grama e na terra; peixes na margem (e na lava do vulcão). Cada canal tem os seus. Toque num recurso: o personagem vai até ele e coleta (barra de progresso). Andar interrompe |
| **Raridade, tempo e energia** | Comum 60% · Incomum 25% · Raro 10% · Épico 4% · Lendário 1%. Há lendário de nível 1 e comum de nível 10. Espera de 1,5 s (comum, nível 1) a 60 s (lendário, nível 10); energia de 1 (comum) a 5 (lendário), +1 a cada 4 níveis do recurso (desde a v0.21, só a da raridade) |
| **Quantos coletam** | Cada jogador coleta um recurso uma vez; cada recurso aceita 5/4/3/2/1 jogadores diferentes (do comum ao lendário). Coletado por completo: some para todos e outro recurso sorteado nasce **no mesmo lugar 30 s depois**. Recurso que ninguém termina some depois de 8 a 12 minutos e outro nasce em outro lugar |
| **Ferramentas** | Picareta, machado, enxada, bumerangue e vara de pesca, do nível 1 ao 10 (Cobre, Estanho, Ferro... Oricalco). A de nível 1 a Oficina vende (60 ouro); as outras o Ferreiro faz. Uma ferramenta de nível N coleta recursos até o nível N, e só se usa ferramenta até o nível da profissão (a melhor que dá entra sozinha) |
| **Caçador** | Depois de cada vitória contra selvagens (e contra chefes), extrai um recurso de **cada monstro vencido**, docilizado ou não, sem gastar energia. O nível do recurso vem do nível do monstro (1 a 3 → 1 ... 28+ → 10) e o bumerangue precisa alcançá-lo |
| **Fabricação** | Receita aprendida fica para sempre: o pergaminho vem da Oficina (as comuns), de monstros (3% das vitórias), chefes (40% nos Soberanos, sempre nos Bosses Globais), missões, eventos ou do Mercado, e se aprende na bolsa. Fabricar só na bancada, até 20 de uma vez. **Todo recurso comum, incomum, raro e épico é ingrediente** de alguma receita do nível dele; os **lendários** entram nas **obras-primas** (6 receitas raras: Anel da Fortuna, Banquete Lendário, Sela de Unicórnio, Traje do Mestre Artesão, Colar do Vínculo, Sela de Fênix) e valem muito na venda |
| **Cozinheiro** | Comidas que curam um monstro, curam a equipe toda, revivem, ou dão **bônus de atributos** (Força, Elemento, Defesa, Vida ou velocidade de ataque, de +5% a +14%) nas próximas lutas que não são PvP (natureza, treinadores e chefes; uma comida de cada vez) |
| **Fabricante de Poções** | As poções de docilização (Dócil, Serena, Harmonia, Soberana, Celeste) e duas que **só ele faz**: Radiante (eficácia 115%) e Primordial (130%) |
| **Joalheiro** | Um colar e dois anéis: docilidade dos monstros enfrentados (+2% a +8%), regeneração fora da luta (vida por minuto), coleta mais rápida, XP de profissão e chance de materiais. Os efeitos somam, com teto |
| **Domador** | 12 selas. Montado, o treinador anda mais rápido no mapa (+15% a +70%) e todos veem a montaria (desde a v0.22, criaturas próprias: lobo, lagarto, ave corredora, lince, tartaruga, tigre, peixe-voador, grifo, dragão, unicórnio, fênix). **Tartaruga, Peixe-Voador e Dragão nadam**: atravessam a água funda, onde nascem peixes mais raros. Algumas selas dão efeitos extras |
| **Alfaiate** | 11 skins com roupas e chapéus novos (macacão, gibão, traje nobre; capacete com lanterna, chapéu de palha, capuz, coroa), que só existem como skin. A skin cobre a aparência no mapa (o personagem salvo não muda); algumas dão pequenos efeitos (velocidade no mapa, coleta mais rápida, XP de profissão) |
| **Comércio** | Tudo das profissões vende no Vendedor (ouro), troca entre jogadores e vai ao **Mercado de Jogadores** (aba *Itens*: lotes à venda e pedidos de compra por item, com o melhor preço de cada lado, o livro de cada item e a média do dia) |
| **Números** | `npm run sim-profissoes`: maximizar uma profissão de coleta levava ~900 coletas e ~2.000 de energia; uma de fabricação, de 160 a 260 fabricações (na v0.21 virou ~4.000 coletas e ~100 h de graça: veja [Ritmo de progressão (v0.21)](#ritmo-de-progressão-v021)). Todo nível de cada profissão de coleta aparece em algum mapa |

**Decisões minhas (revisem):** receita aprendida vale para sempre (o pergaminho some ao aprender); cada recurso tem um número máximo de jogadores *diferentes* (5/4/3/2/1) e cada um coleta uma vez; recurso que ninguém termina vence em 8 a 12 minutos (não estava no pedido; evita mapas "parados"); o Caçador extrai de graça, de cada monstro vencido (bando inteiro e chefes também); a Oficina vende só as ferramentas de nível 1 e as receitas comuns; joias, selas e skins não pedem nível para equipar (o nível é para fabricar); a docilidade das joias vale só para selvagens (chefes seguem só com a poção especial); comida dura algumas lutas (5 a 8), uma de cada vez; pesca na lava do vulcão; montarias que nadam abrem a água funda (a "área especial" das montarias).

Testes novos: `tools/test-profissoes.js` (114 conferências: dados, coleta no mundo com ferramenta, nível, energia, um por jogador, máximo de coletores, troca no mesmo lugar, recurso vencido, canais, água funda só nadando, Caçador, receitas, bancada, fabricação, joias, montaria, skin, comidas, motor com comida igual no aparelho e itens no Mercado).

## Diferença de nível, teto das lutas e duelos (v0.19)

| O quê | Como funciona |
|---|---|
| **Diferença de nível em toda luta** | Cada nível acima do alvo: **+10% de dano**; cada nível abaixo: **−5%**; até 10 níveis (no máximo ×2 e ×0,5). Vale igual para os dois lados na natureza, contra treinadores e chefes, no Coliseu e no duelo, inclusive nos comportamentos dos chefes (golpe carregado, onda...) e nos danos ao longo do tempo (Toxina, veneno, queimadura, sangramento, Definhar: conta o nível de quem aplicou e do alvo a cada dose). O que sai calculado de outro golpe (o respingo de uma reação, os Espinhos) não conta duas vezes. Na escolha da equipe cada monstro mostra o que causa e recebe contra o inimigo ("causa +20% · recebe −10%") |
| **Teto das lutas** | Ninguém enfrenta um inimigo mais de **10 níveis acima do seu monstro mais fraco** que entra na luta. No mapa, o nível de quem está fora do alcance da equipe aparece em vermelho e tocar nele só avisa; na escolha da equipe (selvagem, treinador, chefe, Coliseu) quem é fraco demais aparece como *FRACO DEMAIS* e não entra; o Coliseu nem oferece uma defesa forte demais para o seu monstro mais forte. O servidor confere tudo de novo (o aparelho só avisa antes) |
| **Duelo por convite** | Toque em qualquer jogador do mesmo mapa › *Desafiar para duelo*, ou abra *Social › Neste mapa*, que lista todos os jogadores do mapa (até os que estão fora da tela) com *Duelo*, *Perfil* e *Sussurrar*; o perfil de quem está no mesmo mapa também tem *Duelo*. Não precisa chegar perto (a troca continua pedindo proximidade). Lutam as equipes ativas dos dois, de vida cheia: **sem XP, sem prêmio e sem mexer na vida dos monstros**. O teto vale nos dois sentidos: cada lado só enfrenta monstros até 10 níveis acima do seu mais fraco |
| **A vitória no chat de todos** | Quando a luta termina na tela de quem duelou, todo mundo online vê no chat: "Fulano venceu Sicrano num duelo! Placar entre os dois: 3 a 1." (quem bloqueou um dos dois não vê). Enquanto o duelo passa na tela, os dois não duelam de novo |
| **Placar contra cada jogador** | Vitórias e derrotas contra cada jogador ficam guardadas no servidor e aparecem no convite, no fim do duelo e no perfil do outro jogador ("Seus duelos contra Ana: 3 vitórias e 1 derrota") |
| **Não perturbe** | *Configurações › Social*: com ele ligado, ninguém desafia você para duelo nem sussurra (o chat do mapa e do grupo continuam). Fica na conta e vale em qualquer aparelho |
| **Medições (sem recalibrar)** | No mesmo nível nada mudou. Com 10 níveis de diferença o nível decide a luta (quem está acima causa o dobro e recebe a metade). Equipe planejada x sem plano (`npm run sim-estrategia`): 78% no mesmo nível, 57% contra 2 níveis a mais, 34% contra 4, 17% contra 6 e 2% contra 10: **a estratégia vale uns 2 a 3 níveis**. Contra o Alfa (10 · 6 · 2 níveis abaixo / igual / 10 acima): sem plano 9,5% · 29,5% · 55% / 76% / 99,5%; planejada 18% · 45% · 80% / 92,5% / 100%. Chefes (`npm run sim-chefes`): sem plano 0,3% / 15,3% / 75,8% e planejada 14,2% / 72,2% / 99,4% (10 abaixo / igual / 10 acima). As metas antigas de "10 níveis abaixo" ficaram fora de alcance; tabelas em [HISTORIA.md](HISTORIA.md#chefes) e no começo de `tools/sim-estrategia.js` |

Testes novos: +10%/−5% por nível até 10 em todo tipo de luta e para os dois lados, nos comportamentos de chefe e nos danos ao longo do tempo, e o teto (`tools/test.js`); duelo com qualquer jogador do mapa, o teto nos dois sentidos, sem XP nem prêmio e sem mexer na vida, o placar na mensagem, no perfil e no banco (fora do progresso), a vitória no chat de todos (menos de quem bloqueou), "Não perturbe" barrando convite e sussurro (e valendo depois de entrar de novo), e o teto no encontro do mapa e no `battle.start` (`tools/test-sistemas.js`); o teto nos chefes e no Coliseu, que nem oferece defesa forte demais (`tools/test-mmo.js`).

## Raças com função primária e secundária, traços que ditam a IA e o visual de cada habilidade (v0.18)

| O quê | Como funciona |
|---|---|
| **Função primária e secundária de cada raça** | Os atributos, os leques das partes e as versões das habilidades de cada raça puxam para as duas funções dela, e cada raça monta as builds das suas funções com os próprios leques. **Peixe**: suporte de buffs e debuffs (conjura e recupera energia muito rápido, cura pouco, porque a cura escala com Elemento) · Toxina de dano fixo. **Ave**: atirador crítico · suporte de velocidade (ataque, movimento e energia da equipe). **Réptil**: lutador com escudos em si mesmo · venenos pela vida atual. **Canino**: lutador com roubo de vida · atordoar e silenciar. **Felino**: assassino crítico · assassino de velocidade de ataque (sofre com a redução de dano fixa dos tanques). **Fantasma**: assassino de dano ao longo do tempo · medo (o alvo foge dele) e lentidão. **Deus**: curandeiro em grupo e individual · tanque. **Aberração**: tanque · assassino de tanques (ignora a Defesa na maior parte das habilidades). **Elemental**: mago · suporte de debuffs. **Mítico**: atirador crítico · mago. **Humanoide**: versátil, com uma habilidade para quase cada função. A ficha e o *Diário › Bestiário* mostram as funções de cada raça e as forças dela contra os chefes (as que faltam são as fraquezas) |
| **27 habilidades novas** | Ferrão de Água-viva, Espinhos de Ouriço, Jato de Tinta, Hino da Correnteza, Glândulas de Toxina, Dardo de Pena, Tempestade de Penas, Vento a Favor, Canto da Alvorada, Correntes de Ar, Presa Venenosa, Cuspe Venenoso, Nuvem Venenosa, Escamas Endurecidas, Escamas Reativas, Uivo Silenciador, Garras Velozes, Bote Preciso, Ritmo de Caça, Instinto Letal, Definhar, Colheita de Almas, Presença Funesta, Toque Gélido, Mordida Corrosiva, Ferrão Perfurante, Placas Quitinosas e Erosão, com fichas detalhadas |
| **Danos ao longo do tempo** | A **Toxina** (peixe) é fixa por dose: 0,35 por segundo no nível 1, crescendo só com o nível de quem aplica (nunca com Força nem Elemento); cada dose nova renova todas, até 10, então quem não deixa cair soma muito dano no fim da luta. O **veneno** (réptil) tira 0,5% da vida ATUAL por dose por segundo, até 5% por segundo (2,5% em chefes). **Definhar** (fantasma) acelera de 1% a 5% da vida por segundo, e a **Colheita de Almas** faz cair de uma vez o que faltava deles. A **redução de dano fixa** (Couraça, Placas Quitinosas, a biologia da Aberração) tira um valor de cada golpe (sobra no mínimo 25%) e castiga quem bate muitas vezes e fraco. Críticos ×1,25, mais o que as habilidades e passivas de crítico somam |
| **Efeitos em chefes vindos de qualquer monstro** | Acabou a regra de só quem leva a função-chave da prova aplicar controle, sangrar, envenenar, Defesa Reduzida, enfraquecer ou cansar num chefe: todo monstro aplica. Fora do golpe carregado o chefe continua resistindo a controle. Os chefes não foram recalibrados, como combinado: com os traços ditando a IA, montar a equipe certa pesa ainda mais |
| **Os traços ditam a IA** | O traço principal é o **cérebro** do monstro e o segundo vale metade; a tática da região passou a ser só a qualidade da execução. **Estrategista** guarda energia para o controle e sempre interrompe quem conjura; **Agressivo** vai no mais perto e gasta a energia assim que pode; **Impetuoso** prefere golpes rápidos e nunca foge; **Caçador** persegue o de menos vida; **Covarde** bate e recua e foge ferido; **Defensivo** ergue a defesa contra golpe anunciado e revida; **Protetor** fica entre o aliado mais frágil e a ameaça; **Cuidador** larga tudo para salvar o aliado quase caindo e guarda energia para a cura; **Líder** escolhe o alvo da equipe e usa os buffs primeiro; **Paciente** guarda energia para a especial mais forte e espera vários inimigos na área; **Teimoso** não troca de alvo, nem com Provocação; **Vingativo** persegue quem derrubou um aliado; **Solitário** vai nos isolados que ninguém ataca; **Brincalhão** usa empurrões, puxões, trocas e o cenário; **Agitado** muda de alvo e de posição o tempo todo; **Resiliente** não foge e se defende e se cura com pouca vida. A ficha, o Laboratório e a ajuda mostram o "jeito de lutar" de cada traço |
| **Estatísticas da luta** | Aba *Estatísticas* durante a luta (no computador fica sempre à vista) e botão *Estatísticas* nos resultados: dano causado, dano recebido, cura, escudo, dano ao longo do tempo, tempo de controle aplicado, interrupções e abates, com barras e o melhor de cada uma em destaque |
| **O visual de cada habilidade** | Nada de nome de habilidade sobre a cabeça: cada uma das 121 habilidades ativas tem um desenho próprio em pixel art, pelo tipo e pelo elemento de quem usa. O Sopro de fogo é um cone de chamas; o de água, um jorro com gotas; o elétrico, raios em leque; o de terra, areia e pedras. Garras deixam riscos, mordidas fecham mandíbulas, o Bico Perfurante gira, a Chuva Elemental cai do alto e explode no chão, o Meteoro avisa a área antes de cair, o Definhar e a Maldição descem como fumaça roxa, a Descarga em Cadeia salta de alvo em alvo. Quem está queimando solta fagulhas, envenenado solta bolhas, sangrando pinga, silenciado mostra o selo; e a energia se junta em volta de quem conjura. As versões de cada raça usam o desenho da base; as habilidades dos chefes, o da habilidade de origem. As **reações** também têm desenho próprio (Eletrocutar corre raios pelo corpo molhado, o Vapor sobe em nuvem, o Magma respinga lava e racha o chão, o Petrificar fecha uma casca de pedra, a Sobrecarga explode, a Fratura racha a carapaça, o Curto-Circuito faísca em volta, o Atoleiro vira poça de lama e o Aterramento devolve a energia para quem atacou), e os **Ataques Combinados** também (nuvem com raios na Tempestade Elétrica, vapor na Névoa Escaldante, redemoinho de lama na Areia Movediça, bola de plasma, anéis que puxam no Magnetismo e gêiseres de lava na Erupção) |
| **Ver a habilidade em ação** | Na ficha de cada habilidade (ficha do monstro, Mercado, docilização), o botão **Ver em ação** abre uma mini-luta com o desenho da luta: o próprio monstro usa a habilidade, com a estrela da parte e o elemento dele, contra dois alvos de treino, e dá para ligar o golpe crítico. No Laboratório, ao escolher outra habilidade do leque ou a da parte nova, a demonstração aparece antes de pagar o DNA. Roda só no aparelho: não gasta nada e não muda nada |
| **Calibração** | Selvagens (`npm run sim-estrategia`, 100 lutas por caso): equipe planejada x sem plano 79% no mesmo nível e 59% contra +10 níveis; tática 3 x 0: 62% (agora é a execução do cérebro de cada traço); contra o Alfa, sem plano 58% / 77% / 96% e planejada 79,5% / 90% / 99,5% com 10 níveis abaixo / igual / acima; bandos: sem plano 49% / 76% / 92,5% e planejada 83,5% / 92,5% / 97,5% (o Cerco do bando caiu de +8% para +6% por membro no mesmo alvo, porque o líder agora escolhe o alvo e o bando foca). Chefes, sem recalibrar como combinado (`npm run sim-chefes`, 30 lutas por caso): sem plano 6,9% / 15,2% / 40,2% (eram 1,3% / 5,8% / 17,9%: com os efeitos pegando vindos de qualquer monstro, ficaram bem mais fáceis sem plano) e planejada 59% / 72,2% / 89,7%; para a equipe planejada do simulador ficaram mais difíceis a Hidra do Brejo (17% no mesmo nível), o Rei Espectral (43%) e a Rainha do Lodo (40%). Tabela em [HISTORIA.md](HISTORIA.md#chefes) |

Testes novos: funções primária e secundária de cada raça, forças e fraquezas tiradas dos leques, cada raça montando as builds das suas funções, Toxina fixa, veneno pela vida atual, Definhar, Colheita, redução de dano fixa, efeitos em chefes vindos de qualquer monstro, um teste para cada comportamento dos 16 traços, o que cada estatística da luta conta (e que ela fica fora do checksum), toda habilidade ativa, reação e Ataque Combinado com o seu visual, nada de nome em balão e a demonstração de cada habilidade (as 484, base e versões de cada raça, montam e saem; com o monstro do jogador, uma cópia dele usa e o original não muda; nada vai para o servidor) (`tools/test.js`).

## Habilidades únicas por raça, curas e escudos por categoria e energia nova (v0.17)

| O quê | Como funciona |
|---|---|
| **Nenhuma habilidade igual entre raças** | Toda habilidade que aparecia em duas ou mais raças virou uma **versão de cada raça** (498 versões de 119 habilidades), com o adjetivo da raça no nome e a biologia dela na mecânica: **Peixes** (Abissal) conjuram 35% mais rápido e gastam menos, com um pouco menos de poder; **Aves** (Alado/a) alcançam 20% mais longe (de perto, atacam mais rápido); **Répteis** (Ancestral) batem 12% mais forte e os efeitos duram mais, mas conjuram devagar; **Caninos** (Lupino/a) caçam o ferido (+20% de dano abaixo de 50% da vida); **Felinos** (Felino/a) atravessam 25% da Defesa; **Fantasmas** (Espectral) fazem o golpe físico escalar com o Elemento; **Aberrações** (Aberrante) roubam 12% do dano como vida; **Elementais** (Primordial) transformam o golpe físico em dano elemental (marca e reage); **Humanoides** (Tribal) gastam e demoram menos e cobrem uma área maior; **Criaturas Míticas** (Lendário/a) são 15% mais fortes e mais caras; **Deuses** (Divino/a) curam o aliado mais ferido a cada golpe. Passivas ganham um bônus pequeno da raça (+6% de movimento no Peixe, +3% de Defesa no Réptil...). Ex.: Investida Lupina, Luz Curativa Abissal, Provocação Ancestral, Garra Felina. A ficha mostra a diferença ("Biologia dos Caninos: ..."). Monstros antigos trocam a habilidade pela versão da raça sozinhos; os iniciais usam as versões (Pedregulho: Provocação e Tremor Ancestrais; Faísca: Garra, Mordida Feroz e Investida Lupinas; Nascente: Luz Curativa e Pulso Vital Tribais) |
| **Cura de alvo único x cura em área** | Curas e escudos na mesma escala do dano (poder × Elemento de quem usa), para valerem igual em qualquer nível. A **cura de alvo único** é a maior (Luz Curativa 24, +35% em quem está abaixo de 30%); a **cura em vários alvos** dá em cada um cerca de 70% dela (Canção Serena 17, Renovar 18 ao longo de 6 s, Chuva Curativa e Santuário somando os pulsos): menos, mas não a metade. No geral as curas ficaram mais fracas: a Chuva Curativa curava mais que a Luz Curativa em cada aliado e caiu pela metade; o Pulso Vital cura 50% do dano (era 75%) e a Aura Curativa 0,45% da vida por segundo (era 0,6%) |
| **Escudo de alvo único x escudo em área** | A **Barreira** (alvo único) dá um escudo quase do dobro de uma cura (46), que **some depois de 4,5 s** (a bolha pisca no último segundo). O escudo em área é novo: a **Redoma** envolve quem estiver perto (inclusive quem usa) com um escudo menor (27 em cada um) que dura 3,5 s, bom antes de um golpe em área; aparece em partes de Répteis, Caninos, Deuses e Elementais. Curar resolve o dano que já veio; o escudo prepara para o que vem |
| **Buffs e debuffs que pesam** | A força de cada efeito fica numa tabela só (`STATUS_TUNING`), que o motor e as fichas leem. **Defesa Reduzida**: defesas −80% e +12% de dano recebido (antes, defesas pela metade: num monstro comum, só +7% de dano); **Enfraquecido** −30% de dano (era −20%); **Marcado** +35% (era +25%); **Acelerado** +35% de ataque e +25% de movimento; **Enfurecido** +40% de dano; **Pacto de Sangue** 35% de roubo de vida; **Enraizado** −50% de dano recebido; **Lento** −45%; **Cego** 50% de erro; **Ferida Profunda** −60% de cura. Duram mais: Grito de Guerra 6 s, Pacto de Sangue 7 s, Marcar Presa 7 s, Maldição 6 s + 5 s, Rugido 5 s; Transferir Energia dá 55 |
| **Formação Completa** | Com curas mais fracas, planejar a equipe perdia valor: a Formação Completa (tanque + suporte + dano) subiu para +24% de dano e −24% de dano recebido (era 18%); contra chefes continua em +36% |
| **Ver qual habilidade foi usada** | Na luta, cada especial mostra o **nome num balão** sobre quem usa, com a cor e o ícone da categoria (cura verde, escudo azul, buff dourado, debuff roxo, controle rosa, defesa areia, dano na cor do elemento) e a borda da cor do lado; interrompida, fica riscada. A cura de alvo único desce como uma coluna de luz com uma cruz grande; a cura em área abre uma onda verde; o escudo se fecha em volta do alvo e fica como bolha (e aparece na barra de vida); buffs sobem em setas e debuffs descem, na cor do efeito; controle mostra o ícone grande sobre o alvo |
| **Energia dos jogos chineses** | +1 a cada 6 min até **240** (um dia inteiro de energia por dia); custos menores: **Soberano 15, Boss Global 25, Coliseu 5**. **Recarga de Energia** (+120) na Loja de Cristais com preço que sobe a cada compra no dia: 30, 30, 60, 60, 90, 90, 120 e 120 cristais (até 8; volta ao começo à meia-noite UTC). **Missões diárias** (*Diário › Diárias*, com aviso no ícone): vencer 3 lutas na natureza, 1 treinador, enfrentar 1 chefe, tentar docilizar, usar o Laboratório e lutar no Coliseu, cada uma +40: **o dobro da energia base do dia**. Recargas, missões e prêmios passam do teto até 999. A recompensa diária dá 40/40/60 de energia (dias 3, 5 e 7). Assinantes: teto 360 e recuperação 1,5× |
| **Soberanos com cores próprias, iguais no mapa e na luta** | Cada Soberano nasce com as suas cores: uma das 6 variações da criatura (o Rei do Bosque pode vir de musgo, como o original, de outono, de inverno, da noite, da primavera ou de carvalho rubro; a lista de todos está em [HISTORIA.md](HISTORIA.md)) e um toque próprio no tom, na saturação e no brilho, então dois Soberanos quase nunca são iguais. O que cada jogador vê passeando no mapa é o mesmo monstro (cores, modelo e tamanho) que ele enfrenta na luta e que leva para casa se docilizar; depois da vitória, o mapa já mostra o próximo, com outras cores. Cada jogador vê o seu. Soberanos já sorteados e já docilizados ganham as cores deles (fixas). Os Bosses Globais continuam com as cores fixas, e a Tinta não pinta criaturas únicas (as cores são só delas; antes, cobrava sem mudar nada) |
| **Calibração** | Selvagens (`npm run sim-estrategia`, 100 lutas por caso): equipe planejada x sem plano 78% no mesmo nível e 61% contra +10 níveis; contra o Alfa, sem plano 60,5% / 72% / 97% e planejada 85,5% / 90,5% / 99% com 10 níveis abaixo / igual / acima; bandos parecidos. Chefes (`npm run sim-chefes`, 30 lutas por caso): sem plano 1,3% / 5,8% / 17,9% e planejada 57,5% / 75,4% / 89,2% (metas 1/5/15 e 50/75/99); a vida e o dano de 9 chefes foram reajustados (a maioria mais forte: as versões de cada raça e a Formação maior fortaleceram as equipes do jogador; a Hidra, que a Redoma responde bem, 82% mais forte). A tática da IA pesa um pouco menos (tática 3 x 0: 54%, era ~60%): com curas mais fracas, curar na hora certa decide menos. Tabelas em [HISTORIA.md](HISTORIA.md#chefes) |

Testes novos: categorias de cura e escudo, Redoma e escudo que some, tabela de efeitos no motor e nas fichas, nenhuma habilidade repetida entre raças (nome e leque), versões diferentes entre si e com a nota da diferença, migração da habilidade antiga para a versão da raça, cores do Soberano (sorteio e desenho de cada variação, com os modelos de verdade) (`tools/test.js`); missões diárias, recarga de preço crescente e limite do dia, Tinta recusada em criatura única (`tools/test-economia.js`); o mapa mostra o Soberano de cada jogador, com as mesmas cores no painel, na luta e depois de docilizado, Soberanos antigos ganham as cores deles e o Boss Global fica sem tom (`tools/test-mmo.js`).

## Chefes que pedem equipes diferentes, voo e morte nova (v0.16)

| O quê | Como funciona |
|---|---|
| **Provas novas dos chefes** | **Espinhos** (quem bate corpo a corpo leva de volta parte do dano: leve atiradores), **Forma Etérea** (o dano físico cai até 75%: leve dano elemental), **Miasma** (de tempos em tempos a cura da equipe cai até 90% por alguns segundos: purifique com Chuva Curativa ou Canção Serena), **Silêncio** (a equipe fica sem especiais: cura no ataque básico ou na passiva), **Imparável** (nem o golpe carregado se interrompe: escudos, Proteger e Casulo seguram) e **Caçada** (o chefe salta no monstro com menos vida — quase nunca o tanque — e golpeia forte; Provocar não segura: Proteger, Troca de Lugar, Casulo, escudos e esquiva salvam). O painel do chefe e a ajuda explicam cada uma |
| **Cada chefe, uma equipe** | Os 12 chefes juntam provas diferentes (e trocam nas fases): o Rei do Bosque carrega o Uivo e caça; a Dama se regenera com escamas cortantes; a Rainha solta ondas e Miasma; o Colosso tem couraça, lascas que ferem quem bate de perto e uma ira que cresce; a Fúria enfurece com corpo de tempestade; o Rei Espectral lamenta em forma etérea e silencia... Lista completa em [HISTORIA.md](HISTORIA.md#chefes) |
| **Curas reequilibradas** | A Luz Curativa era a única cura que segurava um chefe (com qualquer outra, a equipe quase sempre perdia). Agora: Luz Curativa um pouco mais fraca (30 de poder, +35% em quem está abaixo de 30%); Canção Serena mais forte e mais barata (26 de poder, 28 de energia, conjura mais rápido); Chuva Curativa com o dobro de cura (e 30 de energia); Renovar com 30% da vida em 6 s; Barreira com escudo de 30% por 6 s. A Luz Curativa continua a melhor para um tanque apanhando sozinho; contra ondas, a Canção Serena empata; contra a Caçada e o Miasma, escudos e purificar fazem a diferença. Os selvagens continuam nas metas (`npm run sim-estrategia`) |
| **Funções-chave** | Cada prova do chefe tem uma resposta: golpe carregado → **Paralisia** (atordoar, petrificar, apavorar, confundir, silenciar); onda → **Cura**; Silêncio → **Cura contínua** (cura no básico ou na passiva); Miasma → **Purificação**; Caçada e Imparável → **Proteção** (escudos, Proteger, Troca de Lugar, Casulo); regeneração → **Ferimentos** (sangrar, envenenar); carapaça → **Quebra de defesa**; fúria → **Enfraquecimento**; Espinhos → **Tiro** (básico de longe); Forma Etérea → **Magia** (básico elemental). O painel do chefe mostra a resposta de cada prova, as raças que a têm e o que falta na equipe escolhida |
| **Cada raça, poucas forças** | Peixes: Cura, Cura contínua, Purificação, Enfraquecimento · Aves: Tiro, Quebra de defesa, Purificação · Répteis: Proteção, Ferimentos, Paralisia · Caninos: Ferimentos, Enfraquecimento, Proteção · Felinos: Ferimentos, Paralisia, Enfraquecimento · Fantasmas: Magia, Tiro, Quebra de defesa, Paralisia · Aberrações: Ferimentos, Enfraquecimento, Quebra de defesa · Elementais: Magia, Tiro, Proteção · Humanoides: Cura, Cura contínua, Tiro · Criaturas Míticas: Magia, Cura, Paralisia, Ferimentos · Deuses: Cura, Cura contínua, Purificação, Proteção, Magia. Os leques das partes só têm habilidades das funções da raça (antes, a Paralisia estava em todas as 11 raças); toda raça continua montando tanque, suporte e dano. Monstros antigos com habilidade fora do leque novo trocam sozinhos pela do leque mais parecida com a função deles. O Pulso Vital ficou um tiro fraco de quem cura (4 de poder; cura 75% do dano causado, a mesma cura por tiro de antes), para não servir de Tiro e Magia |
| **Controle nos chefes** | Fora do golpe carregado, o chefe resiste a atordoar, silenciar, petrificar, apavorar, confundir e enraizar ("RESISTIU"); na carga, cada controle conta para quebrá-la. E num chefe o efeito de uma prova só pega vindo de quem leva a função-chave: controle só de quem tem Paralisia, sangrar e envenenar só de quem tem Ferimentos, Defesa Reduzida só de quem tem Quebra de defesa, enfraquecer e cansar só de quem tem Enfraquecimento (o crítico que sangra da Lâmina, o atordoar do Curto-Circuito ou o Enfraquecido de um traço não contam; o Rugido não interrompe o chefe). Antes, os chefes levavam de 10 a 26 controles por minuto; agora, de 0 a 4, só para quebrar a carga (na v0.18 a exigência da função-chave acabou: o efeito pega vindo de qualquer monstro) |
| **Selvagens** | Com os leques novos, as equipes do jogador ficaram um pouco mais fracas contra o Alfa (3 a 5 pontos); a vida do Alfa caiu de 3× para 2,85× e os números voltaram para perto das metas (`npm run sim-estrategia`: sem plano 53% / 71% / 96%, planejada 77% / 91% / 98% com 10 níveis abaixo / igual / acima) |
| **Calibração** | Vida e dano dos 12 chefes recalibrados para as regras novas (`npm run sim-chefes`, 30 lutas por caso): a equipe planejada vence 57% / 77% / 89% com 10 níveis abaixo / igual / acima; sem plano, 2,5% / 6% / 21%; só os iniciais, 10% (0% em 7 chefes; a Hidra, que eles respondem por inteiro, 53%). A equipe planejada para um chefe vence só 31% contra outro, e a raça que mais aparece muda de chefe para chefe (9 das 11 raças aparecem com destaque). Provas de sustentação ganharam lutas longas (Rainha, Rei Espectral, Colosso); a Guardiã passou a pedir 4 funções-chave (antes 6, mais do que 3 monstros levam). Tabelas em [HISTORIA.md](HISTORIA.md#chefes) |
| **Morte com animação** | O monstro não fica mais preto e cai de lado: **o próprio modelo desaba** (as pernas cedem, a barriga vai ao chão, a cabeça tomba e os olhos fecham), com poeira no impacto, estrelinhas girando e a cor um pouco apagada; reviver o põe de pé. O **chefe** cambaleia por um segundo com estouros de luz, a tela treme e clareia, ele desaba devagar com uma nuvem de poeira e uma onda de choque, a fúria sai do corpo em fumaça escura e ele fica deitado, calmo; a faixa de vitória só aparece depois |
| **Voadores voam** | Aves que voam (Pássaro, Águia, Beija-flor), Criaturas Míticas com asas, Deuses com Asas Seráficas e os chefes alados (Fúria dos Céus e Dragão da Tormenta) ficam no ar batendo as asas, com as patas recolhidas e a sombra no chão, na luta, no mapa e na vitrine; no desmaio caem do alto. Pinguim e Avestruz continuam andando |
| **Dama das Águas e poças** | A Dama das Águas agora é uma serpente marinha inteira no chão, rastejando em S (a onda corre pelo corpo) com o pescoço erguido como uma naja. A poça embaixo da Hidra, da Dama e da Rainha do Lodo saiu |
| **Simulador de chefes** | A equipe "planejada" é montada como um jogador faria: escolhe o traço mais forte para a função (Cuidador no suporte), a cura que mais rende e a função-chave de cada prova, vendo o que cada monstro da coleção pode virar no Laboratório; das regras saem 3 opções (a melhor, a melhor sem os iniciais e os iniciais ajustados no Laboratório) e fica a que vence mais em 4 lutas de treino. `--cruzada` mostra quanto os iniciais aparecem nas equipes planejadas, quanto vence a equipe planejada para outro chefe e quais raças aparecem em cada uma |

## Chefes únicos, estrelas das partes e fichas (v0.15)

| O quê | Como funciona |
|---|---|
| **Chefes únicos** | Os 12 chefes viraram **criaturas inteiras, feitas à mão**, sem a biologia de partes: o Dragão da Tormenta é um dragão completo (asas de membrana, chifres de raio, cauda longa), a Dama das Águas uma serpente marinha completa, a Hidra tem cinco pescoços, o Colosso e o Titã são gigantes de pedra... Cada um tem modelo, paleta e animações próprios (andar, preparar o golpe, atacar) e todos lutam no **porte enorme** (tamanho 2,8; nada de chefe pequeno). E um **kit de 4 habilidades próprias** (Uivo do Rei, Maremoto, Sopro Relâmpago...), mais fortes na luta de chefe. Lista completa em [HISTORIA.md](HISTORIA.md#chefes) |
| **Luta de chefe** | Entrada com faixa "CHEFE - PORTE ..." e a tela tremendo, o painel do chefe vira barra de chefe (vermelha, com as marcas das fases e a carga do golpe carregado), arena escurecida nas bordas, as passadas dos chefes que andam no chão fazem a tela tremer, o chefe **não pisca a cada golpe**: pisca só quando recebe um efeito (controle ou efeito negativo) e, no golpe carregado, a arena fica vermelha, o nome do golpe pisca e um anel cresce em volta do chefe |
| **Chefe docilizado** | Continua a mesma criatura, bem menor (tamanho 1,5: perto da equipe, só que grande), com as versões **equilibradas** do kit. Nenhuma parte muda pela biologia: o Laboratório não faz mutação nem troca as habilidades dele (as estrelas das partes valem). Chefes docilizados antes desta versão viram a criatura sozinhos |
| **Calibração dos chefes** | Recalibrados com as criaturas, os kits e o porte enorme (`npm run sim-chefes`, 60 lutas por caso): a melhor equipe planejada vence 74,7% em média no mesmo nível (meta 75%); sem plano 4,8% / 6,5% / 18,5% com 10 níveis abaixo / igual / acima (metas 1 / 5 / 15%); planejada 48,3% / 66,3% / 85,9%. Tabela por chefe em [HISTORIA.md](HISTORIA.md#chefes) |
| **Estrelas das partes** | Cada tipo de parte (cabeça, braços, pernas/cauda, corpo e parte especial) sobe de 1★ a 5★ no Laboratório, com DNA. O nível é do tipo: trocar a cabeça mantém as estrelas da cabeça. Detalhes na linha do Laboratório em [Economia](#economia-tutorial-e-google-play-v010) |
| **Fichas de habilidade** | No estilo das fichas de MOBA: energia, **conjuração** (e o tempo neste monstro, com a velocidade de conjuração dele), **alcance e área em px** (golpes corpo a corpo e áreas em volta de si contam da borda do corpo, então monstros maiores alcançam mais longe; a ficha mostra quanto, do centro), velocidade dos tiros, **empurrões, puxões e arremessos em px** com a regra de escala (Força de quem empurra, peso do alvo; o tamanho entra pelo peso), valores de 1★ a 5★ e o escalonamento pela Força ou pelo Elemento. As distâncias saem da mesma conta do motor (`knockDistance`, `pullDistance`, `throwDistance`, conferidas no `npm test`) |
| **Painel de atributos** | Todos os atributos em ícones, em duas colunas (como o painel de atributos dos MOBAs): vida, energia por segundo, tamanho, peso (kg), alcance do ataque básico (px), esquiva, crescimento e docilidade em cima; Força, Elemento, Defesa, Defesa elemental, velocidade de ataque, velocidade de conjuração, criticidade e movimento embaixo. Embaixo de cada número vem a **faixa da raça** no nível do monstro e onde ele está nela; tocar num atributo explica o efeito e mostra o valor em luta |
| **Docilização** | A janela "Docilizar?" mostra o painel com as faixas da raça (para saber se vale a poção) e o resultado mostra os atributos de quem entrou para a equipe. Tamanho e peso sempre em números |
| **Arquétipo das raças: Peixes** | Os atributos vêm da raça. Os Peixes agora têm velocidade de conjuração (×1,45), movimento (×1,25) e energia por segundo (×1,2) altos, mas pouca Força e pouco Elemento (×0,8 cada; "inteligência" no jogo é o Elemento). Rendem mais com o que não depende dos dois: efeitos negativos, reforços para a equipe e esquivas (que a velocidade alta multiplica). No simulador de estratégia, todas as metas ficaram iguais às de antes (dentro de ±3%) |
| **Faixas da raça** | Base sorteada mais o crescimento por nível (×0,9 a ×1,1), até o teto; tamanho = o da raça ±3 desvios (dentro de 0,7 a 1,5); peso = peso da raça × tamanho² (±15%); docilidade = a da raça ±8%. O tamanho agora respeita a faixa ao nascer (antes, cerca de 1 monstro em 400 passava dela) |

## Habilidades novas, cenário vivo e bandos (v0.14)

**Habilidades novas (29).** Todas entram nos leques das partes com a cara da biologia (Tubarão com Sede de Sangue, Cabeça Bocuda com Mordida Vampírica, Patas de Aranha com Teia, Corpo de Gosma com Pegadas Elementais, Chama Viva com Lança-chamas...), puxam para uma função (`BUILD_ROLE`) e podem ser escolhidas no Laboratório.

| Tipo | Habilidades |
|---|---|
| Área (e chão com efeito) | **Sopro Contínuo** (Lança-chamas / Jato Contínuo / Arco Voltaico / Tempestade de Areia: cone por 1,6 s que fere várias vezes e deixa o chão), **Chuva Elemental** (5 impactos na área), **Marca Explosiva** (gruda no alvo e explode em 2 s nele e em quem estiver perto), **Onda** (avança em linha, empurra e molha/queima/eletrifica/atola o caminho), **Ceifar** (giro com roubo de vida), **Rajada Dispersa** (ataque básico que respinga) |
| Cenário | **Terremoto** (fere em volta e arremessa as pedras, caixotes e barris por perto nos inimigos), **Desmoronamento** (atordoa e deixa 3 pedras no chão, que bloqueiam tiros e podem ser arremessadas), **Jardim Vital** (abóboras que só a sua equipe come), **Totem Elemental** (obstáculo que atira sozinho no inimigo mais perto), **Estrepes** e **Teia** (áreas que ficam no chão) |
| Cura e proteção | **Chuva Curativa** (cura e limpa queimadura, sangramento, veneno, praga e Ferida Profunda; apaga o fogo do chão), **Doação de Vida** (dá a própria vida ao aliado), **Casulo** (o aliado em perigo fica intocável por 2 s e sai curado — ótimo contra o golpe carregado dos chefes), **Troca de Lugar** (tanque que salva o aliado cercado e provoca), **Coração Generoso** (passiva: cura quem cai abaixo de 35%) |
| Efeitos negativos | **Confundir** (o alvo golpeia quem estiver perto, até os aliados), **Praga** (dano com o tempo que pula para o aliado mais perto quando acaba ou o alvo cai), **Nuvem de Esporos** (veneno e **Ferida Profunda**: −50% de cura), **Cuspe Ácido** (Ferida Profunda e Defesa Reduzida), **Corpo Tóxico** (passiva: envenena quem bate corpo a corpo) |
| Roubo de vida | **Mordida Vampírica** (70%), **Toque Vampírico** (ataque básico, 30%), **Ceifar** (35% em área), **Sede de Sangue** (passiva: 12%, o dobro em quem sangra), **Pacto de Sangue** (aliados por perto recuperam 25% do dano por 6 s) |
| Outras passivas | **Pegadas Elementais** (deixa o chão do elemento por onde anda), **Instinto de Bando** (+6% de dano por aliado por perto), **Afinidade com o Terreno** (no chão do próprio elemento: +20% de dano, recupera vida e não sofre com ele) |

**Terreno.** O Sopro, a Queda Elemental e as habilidades novas de área deixam o chão com o efeito do elemento de quem usou: **fogo** fere e faz pegar fogo (e incendeia arbustos, juncos, caixotes e barricadas, espalhando o fogo); **água** molha e atrasa (prepara o Eletrocutar); **eletricidade** dá choques que eletrizam; **terra** fere pouco e atola. Os chãos reagem: fogo na água (ou água no fogo e na lava) vira **vapor** (Cansado e Cego), terra na água vira **areia movediça**, eletricidade numa poça eletrifica **a poça inteira**; o fogo acende o óleo e detona a pólvora.

**Objetos novos no cenário (14)**, nas 30 arenas desenhadas (77 objetos, pelo tema de cada lugar; no Coliseu em pares espelhados) e nas arenas sorteadas de cada bioma:

| Objeto | O que faz |
|---|---|
| Mureta | Bloqueia os tiros, mas dá para passar por cima |
| Barricada | Bloqueia 3 tiros e quebra (e pega fogo) |
| Sacos de Areia | Aguentam 5 golpes e viram areia que atola |
| Barril d'Água | Quebra numa poça (Molhado; atrasa quem não é peixe) |
| Barril de Óleo | Quebra numa mancha de óleo que escorrega; o fogo a transforma em chamas |
| Barril de Pólvora | Explode com qualquer golpe (e com o fogo do chão), deixa chamas e detona os outros objetos em volta |
| Cristal Instável | Explode em descarga elétrica que atordoa |
| Cupinzeiro | Quebra e deixa um **buraco**: quem cai fica atordoado e sai devagar |
| Colmeia | Quebra num enxame que envenena todos em volta (os dois lados) |
| Ânfora Sagrada | Quebra numa névoa que cura todos em volta (os dois lados) |
| Gêiser | Jorra de tempos em tempos: fere, molha e atordoa quem estiver em cima (borbulha antes) |
| Cogumelo de Esporos | Solta esporos em quem encosta (veneno e Ferida Profunda) e recarrega |
| Pilar Rachado | Quebra e **desaba em linha** para o lado oposto ao golpe, atordoando quem estiver embaixo |
| Arbusto Espinhoso | Esconde de tiros como um arbusto, mas faz sangrar quem passa |

Golpes em área (e explosões) também atingem esses objetos. A IA com tática atira nos barris e cristais quando há inimigos em volta e nenhum aliado.

**Bandos.** Um em cada quatro selvagens (ajustável por área em `conteudo/mapas`, campo `packs`) nasce como um bando de 3 a 6 da mesma família — Matilha, Cardume, Revoada, Ninhada, Clã, Legião, Enxame, Aglomerado ou Tribo (Criaturas Míticas e Deuses andam sozinhos). No mapa aparece o líder com dois companheiros agrupados atrás dele e uma pegada com o tamanho do bando ao lado do nível. Cada membro vale menos quanto maior o bando (`PACK` em `js/battle.js`), e o bando tem os próprios comportamentos, que crescem com a região:
- **Liderança**: enquanto o líder (coroa dourada) está de pé o bando causa mais dano; se ele cair, o bando fica abalado.
- **Uivo**: o líder cura e acelera o bando de tempos em tempos.
- **Cerco**: vários membros no mesmo alvo causam mais dano.
- **Emboscada**: nas regiões finais, alguns começam escondidos nos flancos.

Rende o mesmo que um Alfa. Depois da vitória você escolhe qual docilizar e, se ele recusar, só ele volta para a revanche. Golpes em área, controle em grupo e quem protege os aliados rendem mais contra bandos.

Medido por simulação (`npm run sim-estrategia`, `npm run sim-chefes`); ±10 níveis de diferença:

| Média das regiões 1 e 2 | 10 níveis abaixo | Mesmo nível | 10 níveis acima |
|---|---|---|---|
| Alfa sem plano / planejada | 53% / 77% | 74% / 91% | 95% / 99% |
| Bando sem plano / planejada | 51% / 78% | 72% / 92% | 97% / 99% |
| Chefes (média dos 12) sem plano / planejada | 6% / 52% | 7,5% / 74% | 22% / 86% |

Cada tamanho de bando fica parecido (mesmo nível: 72–78% sem plano, 89–93% planejado). O simulador de chefes agora também usa o Laboratório com a dica do chefe (troca a habilidade de cada parte pela que responde ao chefe, sem mudar a função nem largar a cura), como um jogador que planeja.

Novos no `npm test`: terreno e reações entre chãos, cada habilidade nova, cada objeto novo, a IA atirando no barril, bandos (vida por tamanho, líder, uivo, cerco, emboscada, revanche só do escolhido) e 16 lutas de bando em arenas cheias de objetos idênticas no servidor e no aparelho (`tools/test.js`); bando no mapa, encontro, luta, recompensa e docilização escolhendo o membro (`tools/test-server.js`).

## Build livre, esquiva e dificuldade (v0.13)

| O quê | Como funciona |
|---|---|
| **Função pela build** | A função não vem mais do corpo e **não dá atributos**. Ela é calculada pelas habilidades escolhidas, pelos traços e pelos reforços de DNA (`BUILD_ROLE` em `js/data/abilities.js`, `monsterRole` em `js/monster.js`). Conta para a Formação, para a afinidade do traço principal e para o jeito de a IA lutar (proteger, curar, finalizar). A ficha mostra de onde ela vem ("vem de: Guardião, Provocar, Protetor") |
| **O que era da função agora é das peças** | Guardião segura 30% do dano dos aliados ao lado e chama a atenção; Presença Imponente provoca; Aura Curativa cura em volta e deixa curas e escudos 20% mais fortes; Predador causa +20% em feridos; Perturbador deixa o alvo Exposto; quem ataca à distância mantém distância. Uma build híbrida recebe exatamente o que escolheu |
| **Leques ampliados** | 29 partes ganharam uma opção de outra função, com a cara da biologia (Tartaruga e Baleia com Aura Curativa, Cabeça Lanterna com Luz Curativa, Juba de Leão e Cabeça Chifruda com Grito de Guerra, Máscara Sorridente com Provocar, Patas Palmadas com Proteger...). Toda família consegue montar tanque, suporte e dano (há teste) |
| **Laboratório › Build** | Em cada parte você escolhe a habilidade do leque (30 DNA) ou troca a parte e escolhe a habilidade do novo leque (mutação, 50 DNA). Cada opção mostra para qual função puxa, e a tela mostra como fica a função da build e se o monstro esquiva, antes de confirmar |
| **Esquiva especial** | Sem esquiva para todos: só esquiva quem tem **biologia** (Agilidade, Estrutura Leve, Sexto Sentido, Pele Escorregadia), **traço** (Defensivo, Covarde) ou **habilidade** evasiva (Recuo Ágil, Passo Fantasma, Reflexos, Cortina de Fumaça, Contra-golpe...). A velocidade multiplica: monstro lento e pesado quase não esquiva, nem com a fonte. A ficha diz se o monstro esquiva e por quê |
| **Diferença de nível** | Contra a natureza, treinadores e chefes, cada nível acima do inimigo dá +2,5% de dano e tira 2,5% do dano que ele causa (até ±40%); estar abaixo atrapalha pouco (0,4% por nível). No Coliseu e no duelo vale o mesmo para os dois lados (1,2% por nível). O golpe carregado e a onda dos chefes não sentem a diferença de nível: só a resposta certa os vence |
| **Chefes** | Contra chefes a **Formação Completa vale o dobro** (+36% de dano e −36% de dano recebido). Comportamentos mais duros: golpes carregados que pedem 2 ou 3 controles seguidos (Rei do Bosque, Senhor das Brasas, Guardiã, Titã, Dragão), carapaças que cortam quase todo o dano (Colosso, Titã), cura mais rápida (Dama das Águas) e fúria que cresce mais rápido (Fúria dos Céus, Dragão). Vida e dano recalibrados |
| **Alfa e tática** | O selvagem ficou mais fraco nos números (vida ×3,0, dano ×1,28) e a diferença entre inimigos bobos e espertos (tática 0 a 3) vem da mira e dos ataques combinados, já que esquivar não é mais de todos |

Medido por simulação (`npm run sim-chefes`, 60 lutas por caso; `npm run sim-estrategia`, 200 lutas por caso). "Planejada" é a melhor equipe montada com estratégia (escolhida da coleção e ajustada no Laboratório, ou o trio inicial, o que vencer mais); "sem plano", 3 monstros ao acaso; ±10 níveis de diferença:

| Chefes (média dos 12) | 10 níveis abaixo | Mesmo nível | 10 níveis acima |
|---|---|---|---|
| Sem plano (meta ~1 / ~5 / ~15%) | 3,5% | 7% | 21% |
| Planejada (meta ~50 / ~75 / ~99%) | 57% | 75% | 89% |

| Selvagens (Alfa, média das regiões 1 e 2) | 10 níveis abaixo | Mesmo nível | 10 níveis acima |
|---|---|---|---|
| Sem plano (meta ~60 / ~75 / ~95%) | 51% | 75% | 96% |
| Planejada (meta ~75 / ~95 / ~99%) | 81% | 93% | 98% |

No mesmo nível, a primeira região fica em 86% (sem plano) e 96% (planejada), e as finais em 69% e 91% (os inimigos ficam mais espertos). Equipe contra equipe (treinador, nível 20): a planejada vence 77% contra uma sem plano do mesmo nível e 62% contra uma sem plano com 10 níveis a mais; a tática 3 vence a tática 0 em 60% das lutas. Os chefes variam em volta da média (a Rainha do Lodo e o Rei Espectral quase nunca caem sem plano; contra a Guardiã e o Dragão, subir 10 níveis ajuda mais a equipe sem plano). Nos primeiros chefes, "10 níveis abaixo" para no nível 1.

Novos no `npm test`: função pela build (o mesmo corpo vira tanque, suporte ou atacante; a função não dá vida), toda habilidade em `BUILD_ROLE`, toda família monta as três funções, esquiva só com fonte (e nada para quem é lento), diferença de nível, golpes de chefe que a ignoram e a Formação dobrada em `tools/test.js`; escolha de habilidade e mutação com habilidade escolhida no Laboratório (com as recusas) em `tools/test-economia.js`.

## Energia, passe e assinatura (v0.12)

Tudo decidido e conferido no servidor. Os números ficam em `js/data/items.js` (`ENERGY`, `TRAVEL`, `COSMETICS`, `SUBSCRIPTION`), o passe em `conteudo/passe.json` e os produtos em `conteudo/loja.json`.

| O quê | Como funciona |
|---|---|
| **Energia** | Limita só as atividades especiais: Soberano 20, Boss Global 30 (cada jogador do grupo paga a sua), luta no Coliseu 10. Recupera 1 a cada 6 min até 100; recargas podem passar do máximo até 300. Vem também da recompensa diária (dias 3, 5 e 7), do passe e da **Recarga de Energia** na Loja de Cristais (+50 por 30 cristais, até 3 por dia). Aparece no cabeçalho (toque para ver quando enche), no painel do chefe e no Coliseu. As entradas diárias do Coliseu acabaram: agora a energia é o limite |
| **Viagem rápida** | *Menu › Viagem rápida*: vai direto para um lugar que você já visitou, por 5 cristais (grátis para assinantes). A vila continua de graça pelo *Voltar à vila*; os estabelecimentos, só pela porta |
| **Cosméticos** | *Loja de Cristais › Visual*: cor do nome no mundo (todos veem na hora) e **auras** que brilham embaixo dos seus monstros nas lutas (também no Coliseu, nos duelos e contra chefes). Só aparência, nunca força. Dois são exclusivos: o Nome de Assinante e a Aura da Temporada (último nível premium do passe) |
| **Passe de Temporada** | *Menu › Passe de Temporada*: temporadas de 28 dias com 30 níveis. Pontos por jogar: vitória na natureza 4, contra treinador 8, chefe 25, vitória no Coliseu 12, missão concluída 30, recompensa diária 20 (uns 20 a 25 dias de jogo diário para completar). Cada nível tem um prêmio grátis e um premium (cristais, energia, DNA, poções especiais, título e a Aura da Temporada). O premium vem do produto `passe_temporada` (Google Play); na virada, o passe recomeça |
| **Assinatura mensal** | Produto `assinatura_mensal` da Google Play, que renova sozinho. Enquanto vale: energia máxima 150 e recuperando 50% mais rápido, viagem rápida grátis, +10 cristais na recompensa diária e o Nome de Assinante. O servidor confere na Google a assinatura e a validade (ao assinar, a cada abertura do jogo e, de hora em hora, as que estão para vencer); cancelada, vale até o fim do mês já pago. O aparelho nunca decide |

No `npm run dev` (ou com `STORE_TEST=1`) as compras são simuladas, sem dinheiro. Passo a passo da Play em [PLAY_STORE.md](PLAY_STORE.md).

Testes novos: energia no Coliseu e nos chefes (`tools/test-mmo.js`), viagem rápida (`tools/test-sistemas.js`), cosméticos, Recarga de Energia, passe, assinatura em modo de teste e assinatura pela Google Play imitada, com renovação, cancelamento (vale até o fim do período pago), reenvio ao abrir o jogo e estorno (`tools/test-economia.js`).

## Combate estratégico (v0.11)

> Na v0.13 a função passou a sair da build (sem atributos por função), a esquiva ficou especial e a dificuldade foi recalibrada: veja [Build livre, esquiva e dificuldade (v0.13)](#build-livre-esquiva-e-dificuldade-v013). A tabela abaixo descreve a v0.11.

A regra agora é: **uma equipe bem planejada vence uma equipe mais forte, mas mal montada.** Tudo roda no motor compartilhado (`js/battle.js`), igual no servidor e no aparelho.

| O quê | Como funciona |
|---|---|
| **Funções** | O corpo define a função. **Tanque**: +30% de vida, chama a atenção dos inimigos por perto e recebe 30% do dano dos aliados ao lado. **Suporte**: cura e escudos 35% mais fortes, cura o aliado mais ferido a cada 5 s e acelera a energia de quem está perto. **Atacante**: +20% de dano e mais dano em alvos com menos de 35% da vida. **Atirador**: +20% de alcance e mais dano de longe. **Controlador**: controles e efeitos negativos duram 35% mais e deixam o alvo Exposto. Aparece no card, na ficha e na luta |
| **Formação** | Tanque + Suporte + alguém de dano (Atacante, Atirador ou Controlador) = **Formação Completa**: +18% de dano e −18% de dano recebido para todos. Duas das três partes = Formação Parcial (+4% e −4%). A pré-luta mostra a formação, a ressonância e as reações das duas equipes |
| **Traços** | 16, todos com efeito de verdade e um jeito próprio de lutar: Agressivo, Defensivo, Agitado, Cuidador, Covarde, Estrategista, Protetor e os novos **Líder, Caçador, Teimoso, Vingativo, Solitário, Brincalhão, Paciente, Impetuoso e Resiliente**. O traço principal rende 50% mais quando combina com a função (o "+" na ficha); o segundo rende metade. Dá para trocar no Laboratório |
| **Habilidades** | 102 (37 novas), bem diferentes entre si: Provocar, Proteger (liga-se a um aliado e recebe o dano dele), Barreira, Santuário, Muralha (bloqueia passagem e projéteis), Gancho, Raízes, Armadilha, Vórtice, Terror, Clarão, Selo do Silêncio, Marcar Presa, Tiro Certeiro, Descarga em Cadeia, Detonar (consome os efeitos do alvo), Rajada de Golpes, Transferir Energia, Contra-golpe, Espelho, Reflexos, Cortina de Fumaça, Passo Fantasma, e passivas como Guardião, Presença Imponente, Aura Curativa, Predador e Sexto Sentido. As especiais custam 30% menos energia |
| **Elementos** | 9 reações. As novas: **Curto-Circuito** (Água em Eletrizado: atordoa), **Atoleiro** (Terra em Molhado: prende e deixa Lento) e **Aterramento** (Terra em Eletrizado: rouba energia). As antigas ficaram mais fortes: Eletrocutar salta para quem está perto, a pedra do Petrificar estilhaça no golpe seguinte, o Magma deixa uma poça de lava, o Vapor cega e a Sobrecarga explode em volta |
| **Ressonância** | 2 monstros do mesmo elemento dão um bônus à equipe: Maré (Água: cura e vida), Estática (Eletricidade: velocidade de ataque e energia), Chama Viva (Fogo: dano) e Rocha Firme (Terra: menos dano recebido). Com 3, 75% mais forte |
| **Ataques conjuntos e combinados** | Um aliado se junta a um ataque (mais vezes em momentos-chave e entre Companheiros). Se os dois forem de elementos diferentes, o golpe explode num **ataque combinado** em área: Tempestade Elétrica (atordoa), Névoa Escaldante (cansa e cega), Areia Movediça (prende), Plasma (muito dano e silêncio), Magnetismo (puxa e quebra a defesa) e Erupção (queima) |
| **Tamanho, velocidade e esquiva** | Monstros grandes andam bem mais devagar e demoram a acelerar; os pequenos são rápidos e esquivam mais. Ataques anunciados podem ser esquivados com um passo rápido, com rastro na tela. Reflexos, Passo Fantasma, Recuo Ágil e Sexto Sentido ajudam |
| **Controles repetidos rendem menos** | Depois de ser atordoado, petrificado ou apavorado, o monstro fica imune a esses controles por 3 s (Alfa 4,5 s, chefes 6 s). Lento, Silêncio, Preso, Cego e Provocado repetidos em 4 s duram metade, depois um quarto, depois nada ("IMUNE" na luta). Interromper o golpe carregado de um chefe funciona mesmo quando ele está imune |
| **Alfa (selvagens)** | O monstro selvagem vale por 3 monstros de jogador (vida ×4,1, dano ×1,65, ataque básico que acerta dois) e dá o dobro de XP, ouro e DNA. O nível do Alfa cresce com a região: enfurece com metade da vida (nível 1+), se cobre com um escudo de tempos em tempos (2+) e solta ondas de choque em quem está perto (3). Com um monstro só quase não dá; com 3 bem planejados, vence-se quase sempre |
| **Tática da IA** | Selvagens e treinadores lutam melhor nas regiões avançadas (tática 0 a 3): esquivam mais, interrompem conjurações, focam quem está mais perto de cair e combinam ataques. A dificuldade cresce em estratégia, não só em números |
| **Iniciais fixos** | Todos começam com os mesmos três: **Pedregulho** (Tanque, Terra) já na primeira tela, **Faísca** (Atacante, Eletricidade), dado pelo Guia Elias, e **Nascente** (Suporte, Água), dada pela Curandeira Amara na primeira missão. Cada um tem um golpe elemental, então o trio já mostra as reações: a água da Nascente petrifica quem está com a terra do Pedregulho e dá um choque (Curto-Circuito) em quem o Faísca eletrizou. Ficam em `conteudo/mundo.json › starters` |
| **Raridade** | Criaturas Míticas (raras) e Deuses (lendários) aparecem bem menos na natureza: o peso de cada família no mapa é multiplicado pela raridade (comum ×1, incomum ×0,75, rara ×0,2, lendária ×0,05). Nas áreas do Santuário, as Míticas caíram de 25–40% para 7–15% dos monstros, e os Deuses, de 4–8% para menos de 1%. No mapa, o nível deles aparece na cor da raridade, com uma estrela |
| **Chefes** | Recalibrados para o combate novo (`npm run sim-chefes`, agora com uma coluna só para os iniciais): com a melhor equipe (os iniciais ou uma montada para o chefe), os Soberanos são vencidos em 58–77% das vezes e os Bosses Globais em 48–57%; sem plano, em 0–22%. O nível pesa pouco. Chefes com lutas longas ganharam menos vida e mais dano (sem virar disputa contra o relógio). Números em [HISTORIA.md](HISTORIA.md) |
| **Estabelecimentos** | A Curandeira, a Cientista, o Vendedor e a Mestra do Coliseu atendem dentro da **Casa de Cura**, do **Laboratório de DNA**, do **Empório** e do **Saguão do Coliseu** (portas na vila). Lá dentro cada grupo tem a sua cópia do lugar: só você e o seu grupo se veem e conversam, longe da multidão da vila. Entrar ou sair de um grupo lá dentro troca de cópia na hora |
| **Chefes andando** | Soberanos e Bosses Globais passeiam perto de onde moram, na metade da velocidade dos monstros, e param quando alguém vai enfrentá-los. Quem está perto sente a tela tremer a cada passada (e o celular vibra de leve, se estiver ligado) |
| **Treinadores** | Nas regiões avançadas e nos **líderes** (os antagonistas de cada capítulo e as revanches da Kira), o treinador monta a equipe com estratégia: compara vários monstros para cada vaga e fica com a melhor combinação (Formação, elementos que reagem e, mais adiante, traços que combinam com a função). É sempre a mesma equipe para o mesmo treinador |

Medido por simulação (`npm run sim-estrategia`, nível 20, 200 lutas por caso): uma equipe **planejada** (funções diferentes, traços que combinam com a função, elementos que reagem ou ressoam) vence **77%** contra uma sem plano do mesmo nível, **59%** contra uma sem plano com **10 níveis a mais** e 63% contra uma mal montada (só dano, traços trocados) com **20 níveis a mais**; entre duas equipes sem plano, 10 níveis a mais vencem 67%. Contra o **Alfa**, 3 monstros sem plano vencem 59% no nível 0, 49% no nível 2 e 35% no nível 3; 3 planejados, 85% no nível 0 e ~64% nos níveis 2 e 3; 2 monstros, 7–15%; 1 monstro sozinho, 1–2%. Com as mesmas equipes, a tática 3 vence a tática 0 em 60% das lutas.

Novos no `npm test`: retornos decrescentes, tamanho/velocidade/esquiva, funções, guarda, provocação, formação, ressonância, afinidade dos traços, efeitos de traços, reações novas, ataques combinados e o Alfa em `tools/test.js`; iniciais fixos entregues pelo tutorial em `tools/test-server.js`. Simulador novo: `npm run sim-estrategia`.

## Economia, tutorial e Google Play (v0.10)

Tudo decidido e conferido no servidor, como o resto do jogo. Cada cristal que entra ou sai fica no extrato (tabela `ledger`), com o motivo.

| O quê | Como funciona |
|---|---|
| **Três moedas** | **Ouro** (lutas, missões, venda de materiais; compra poções e remédios no Vendedor), **DNA** (vitórias, monstros libertados e chefes; gasto no Laboratório) e **cristais**, a moeda especial (conquistas, capítulos da história, primeira vitória contra cada chefe, recompensa diária, temporadas do Coliseu e pacotes da Google Play) |
| **Laboratório (DNA)** | Com a Cientista Nadia. **Mutação**: troca uma parte do corpo (50 DNA; a parte especial, que muda o elemento, 100). **Atributos**: +4% por reforço, até 5 em cada atributo, sem passar do teto da família (40 DNA × nível do reforço). **Traços**: troca o principal ou o segundo (150). **Níveis das partes** (1★ a 5★, em DNA: 32 × estrela atual): o nível é do TIPO de parte (cabeça, braços, pernas/cauda, corpo e parte especial), então trocar a cabeça mantém as estrelas da cabeça. A cada estrela, as habilidades da parte ganham +6% de poder, efeitos 5% mais longos (e escudos e curas em % da vida maiores) e −4% de energia; o corpo, +6% nos números da passiva; a parte especial deixa as marcas elementais 8% mais longas e os efeitos das reações 6% mais fortes. Os custos não dependem do nível do monstro: melhorar cedo ou tarde custa igual. Libertar um monstro dá DNA e devolve metade do que foi investido nele. As melhorias entram no motor de batalha (servidor e aparelho) |
| **Loja de Cristais** | Atalhos: bônus de +50% de XP, ouro ou DNA por 20 vitórias (somam se comprar de novo), Cura Imediata, Soberanos Prontos e Recarga de Energia (desde a v0.12). Poções: Harmonia, Soberana, Celeste e Kit de Resgate. Visual: Tinta de Monstro (12 tons). E o extrato |
| **Mercado de Jogadores** | Ouro e DNA vendidos e pedidos em lotes, e monstros à venda, sempre por **cristais**. Os preços são dos jogadores (o mercado mostra a média das últimas 24 h). O que é oferecido fica guardado no servidor até alguém aceitar, a pessoa cancelar ou passar 7 dias (aí volta para o dono); até 10 ofertas abertas por pessoa; quem recebe cristais paga 5% de taxa. Abre depois do prólogo (`conteudo/mundo.json › market.requires`). As trocas entre jogadores também aceitam cristais (com a mesma taxa) e DNA |
| **Compras com dinheiro** | Pacotes de cristais, Pacote Inicial (uma vez por conta) e Passe de 30 Dias em `conteudo/loja.json`. No app da Play (TWA), o aparelho só pede a compra; o **servidor confere cada compra na Google Play** e entrega uma vez só por compra (tabela `purchases`); estornos retiram os cristais. No `npm run dev` (ou com `STORE_TEST=1`), a compra é simulada. Passo a passo, políticas, página de privacidade e exclusão de conta pela web: [PLAY_STORE.md](PLAY_STORE.md) |
| **Balanceamento** | Recompensas das lutas recalibradas com o simulador `npm run sim-economia`: a história inteira leva ~9 h de modelo (~12 a 15 h de jogo) e nenhum capítulo passa de ~2,5 h; no fim, o DNA ganho paga ~1/4 de tudo o que dá para melhorar numa equipe de 3; ~580 cristais grátis ao longo da história e, depois, pouco (diária e Coliseu): o resto vem do Mercado |
| **Tutorial** | Dicas que aparecem uma vez, na hora certa, com destaque no botão ou no painel: primeira vez no mundo, missão, selvagens, escolha da equipe, luta (pausada enquanto a dica está aberta), docilização, equipe, nocaute, DNA, cristais, Laboratório, chefes e Mercado. O servidor guarda as vistas (não voltam em outro aparelho); "Pular dicas" dispensa todas; *Mais › Configurações › Rever as dicas* mostra de novo. Contas que já jogavam não veem as do começo. **Como jogar** virou um guia em abas (Começo, Lutas, Monstros, Economia, Chefes, Social), com os números atuais da economia |
| **Nomes** | Personagens com nomes internacionais variados (Guia Elias, Curandeira Amara, Vendedor Kenji, Cientista Nadia, Mestra Soraya...), em `conteudo/` e na [HISTORIA.md](HISTORIA.md) |
| **Interface** | Cabeçalho que cabe nos celulares estreitos (sem o nome do jogo em pé), abas internas que quebram a linha em vez de sumir da tela, luta em pé com a arena ocupando ~42% da altura (recortada dos lados, com uma câmera que acompanha os lutadores, e o HUD em faixas fora da arena), painel do chefe mais arejado, avisos mais compactos. Conferido em todas as telas, em pé (360 e 390 px) e deitado |

Testes novos: `tools/test-economia.js` (DNA e Laboratório, Loja de Cristais, extrato, mercado com tentativas de trapaça, trocas com cristais, compras simuladas e pela Play contra um servidor da Google imitado, estornos, página de privacidade e exclusão de conta pela web) e as dicas em `tools/test-sistemas.js`.

## O mundo (v0.9)

| O quê | Onde |
|---|---|
| **História**: prólogo e 8 capítulos (Bosque, Rio, Pântano, Montanha, Planície, Vulcão, Ruínas, Santuário), cada um com aliado, agente da Ferrolho, Soberano e um fragmento do Sino; as regiões abrem conforme a história | `conteudo/missoes.json`, `conteudo/dialogos/`, [HISTORIA.md](HISTORIA.md) |
| **Missões secundárias** (horta, sonho do Ravi, peregrinação, rebanho, forja, revanche da Kira...) e a **Caçada aos Soberanos** diária (v0.33) | `conteudo/missoes.json`; a caçada em `conteudo/mundo.json › cacada` e `server/bosses.js` (o banner da aba Eventos em `js/huntart.js`) |
| **Mapas definitivos**: a vila, as 8 regiões e 4 covis, desenhados em plantas de texto e montados pelo construtor | `tools/plantas/`, `tools/construir-mapas.js` |
| **71 NPCs**, 30 arenas desenhadas, 36 conquistas e itens de história | `conteudo/` |
| **Soberanos (Bosses Regionais)**: solo, até 3 monstros; cada jogador enfrenta o seu, um monstro sorteado da família do chefe (maior e mais forte), guardado até ser vencido | `conteudo/bosses.json` |
| **Bosses Globais**: criaturas únicas feitas à mão, cada uma no seu covil; só em grupo (2 a 6), 6 monstros divididos entre os jogadores | `conteudo/bosses.json` |
| **Comportamentos dos chefes**: golpe carregado (interrompa com atordoar, petrificar ou silenciar), onda (cure e proteja), regeneração (faça sangrar ou queimar), carapaça (atordoe ou reduza a defesa) e fúria (enfraqueça ou canse). Nenhum chefe tem fraqueza de elemento | `bossMech` em `js/battle.js` |
| **Docilizar chefes**: uma tentativa por vitória, só com a Poção Soberana (regional) ou a Poção Celeste (global); o Soberano capturado fica 10% melhor que um monstro comum, o Global uns 20% (é único: não troca nem muta) | loja da vila |

Os chefes foram calibrados por simulação (`npm run sim-chefes`): equipes sem planejamento perdem quase sempre, equipes montadas para os comportamentos do chefe vencem por volta de metade das vezes, e com 10 níveis a mais a maioria vence. Os números de cada chefe estão em [HISTORIA.md](HISTORIA.md).

Testes novos: `tools/test-historia.js` joga a história inteira pelo servidor, do prólogo ao Sino tocando, e confere que cada região abre na hora certa; `tools/test-mmo.js` ganhou os chefes novos (Soberano solo e guardado por jogador, Boss Global em grupo e divisão dos 6 monstros, docilização com poção especial).

## Sistemas base (v0.8)

Todos seguem a regra de ouro: **o servidor decide e confere; o aparelho só pede e mostra.**

| Sistema | Como funciona |
|---|---|
| **Bolsa e drops** | Monstros selvagens vencidos deixam materiais (um por família: escama, pena, garra...), às vezes uma essência do elemento ou um consumível — sorteio do servidor. Tônico (cura 50%), Elixir (cura tudo) e Semente da Vida (revive com 50%) são usados fora da luta. Itens de história vêm de `conteudo/itens.json` e não podem ser vendidos nem trocados |
| **Loja** | O Vendedor vende poções e consumíveis (catálogo por NPC, opcional) e compra materiais e insígnias |
| **Bestiário** | Cada família × elemento (44 combinações): visto ao enfrentar, registrado de vez ao docilizar (com retrato) |
| **Conquistas e títulos** | `conteudo/conquistas.json` (32 prontas): vitórias, docilizações, bestiário, famílias completas, níveis, missões, chefes, Coliseu, trocas. Dão ouro, itens e títulos; o título escolhido aparece no perfil. Conquistas de nível contam só monstros que você treinou (receber um nível 100 numa troca não vale) |
| **Recompensa diária** | Ciclo de 7 dias em `conteudo/mundo.json` (`daily`), pelo dia UTC do servidor; pular um dia recomeça do dia 1 |
| **Correio** | Cartas com anexos (ouro, poções, itens, títulos), pegos uma vez só. Usado pelos prêmios de temporada, pela moderação e pela administração |
| **Amigos e bloqueio** | Pedido/aceite pelo nome do personagem, lista com quem está online e onde. Bloquear esconde chat, sussurros e convites da pessoa |
| **Sussurro e grupo** | Mensagem privada (com o mesmo filtro e limite do chat) e grupo de até 4 com chat próprio (`/g`) e quadro no mapa |
| **Troca** | Os dois jogadores, perto um do outro, montam a oferta (até 6 monstros, ouro, poções, itens), marcam PRONTO e confirmam. O servidor confere tudo de novo e troca numa transação só; mudou a oferta, volta a etapa |
| **Duelo amistoso** | Luta simulada no servidor com as equipes dos dois, vida cheia, sem prêmio e sem mexer na vida dos monstros; os dois assistem à mesma luta |
| **Coliseu (PvP)** | Cada um escolhe uma **defesa** (até 3 monstros). O servidor oferece 3 oponentes perto da sua pontuação (ninguém escolhe o adversário, o que dificulta combinar resultados). Pontuação estilo Elo (±16 contra alguém igual; quem defende ganha/perde metade), cada luta gasta energia (desde a v0.12; antes, 10 entradas por dia), no máximo 3 ataques por dia contra a mesma pessoa, histórico com replay. Com poucos jogadores, **Gladiadores** do Coliseu completam a lista (valem metade dos pontos) |
| **Temporadas** | 28 dias (configurável). No fim, quem lutou 5+ vezes recebe prêmio pelo correio por faixa (Bronze, Prata 1100, Ouro 1250, Diamante 1400, Mestre 1600) e títulos (Campeão e Pódio); a pontuação volta metade do caminho até 1000 |
| **Chefes** | Chefes em `conteudo/bosses.json`, parados no mapa (na v0.9 viraram Soberanos solo e Bosses Globais em grupo, com comportamentos: veja [O mundo (v0.9)](#o-mundo-v09)). Vitória: experiência, recompensa, Insígnia de Chefe, conquistas e missões |
| **Progressão da história** | Portais com requisito (`requires`, mesmo formato das condições de diálogo) aparecem com cadeado e só deixam passar quem cumpre; NPCs com `if` só aparecem para quem cumpre. Tudo recalculado na hora em que o progresso muda |
| **Moderação** | Cargos jogador/moderador/administrador; filtro de palavras (`conteudo/filtro.json`) no chat, sussurros e nomes (pega maiúsculas, acentos, letras repetidas, plural e números no lugar de letras); silenciar, expulsar, suspender (moderador até 7 dias; admin para sempre), avisar (vai pelo correio), renomear personagem, anúncio para todos; fila de denúncias com as falas recentes da pessoa; tudo registrado |
| **Segurança da conta** | Trocar senha (os outros aparelhos saem), código de recuperação (vale uma vez; o banco guarda só o hash) e apagar a conta |
| **Som** | Efeitos e músicas chiptune gerados na hora (WebAudio, sem arquivos): mundo, luta, chefe, vitória/derrota, nocaute, reações, docilização, moedas, avisos. Volume, música e vibração em *Mais › Configurações* |

O motor de batalha passou a aceitar **até 6 monstros por lado** e **chefes** (vida multiplicada, dano extra, menos tempo atordoado, danos em "% da vida" calculados sobre a vida de um monstro normal). As lutas normais continuam idênticas bit a bit (conferido com 150 lutas de semente fixa antes e depois).

Testes novos: `tools/test-sistemas.js` (bolsa, drops, loja, bestiário, conquistas, títulos, diária, correio, amigos, sussurro, bloqueio, denúncia, perfil, grupo, troca e duelo, com vários aparelhos ao mesmo tempo e tentativas de trapaça) e `tools/test-mmo.js` (Coliseu, ranking, temporadas, Bosses Regionais, portais e NPCs da história, filtro, moderação, segurança da conta e cópias do banco).

## Mundo online (v0.7)

| Antes (v0.6) | Agora |
|---|---|
| "Mapa" era uma lista de locais com o botão *Explorar* | **Mapas exploráveis**, um por região mais a Vila Inicial. Você anda tocando no chão e passa de um mapa a outro pelas saídas nas bordas |
| Encontro selvagem sorteado por menu | **Monstros visíveis no mapa**, no estilo Wakfu: cada área tem população máxima, os monstros passeiam e reaparecem depois de um tempo. Tocou, lutou: enquanto isso o monstro fica "em combate" e ninguém mais pega |
| Jogadores não se viam | **Todos se veem** no mesmo mapa e canal, com nome, balões de chat, emotes e marca de "em combate". As batalhas continuam de um jogador só |
| Loja, Mutação e Base eram abas | São **NPCs** da vila: Vendedor, Cientista e Curandeira. O servidor confere se você está perto deles |
| Treinadores numa lista | **Treinadores NPC** espalhados pelas regiões, com conversa, desafio e revanche |
| Sem personagem | **Personagem** com nome único e visual escolhido (8 direções, caminhada); ele aparece no mundo e na arena de batalha |
| Sem história | **Diálogos e missões** conferidos pelo servidor: condições, efeitos, marcadores da história, diário e "!" no NPC que você procura |
| Arena sorteada por local | Continua, e agora também há **arenas desenhadas**. Os mapas só apontam para elas: arena é o palco da luta, e mapa é onde se explora |

Como o servidor controla o mundo:
- **Posição.** O aparelho envia só "quero ir para x,y". O servidor calcula o caminho (A*, 8 direções) e o horário e avisa a todos do mapa.
- **Distância.** Encontrar um monstro, falar com um NPC, comprar e fazer mutação exigem estar perto, conferido pelo servidor.
- **Arquivos do mundo.** Mapas, NPCs, falas e missões ficam no servidor (`conteudo/`) e vão para o aparelho só quando precisam.

Detalhes do protocolo e da segurança em [ARQUITETURA.md](ARQUITETURA.md).

Pronto para a próxima fase (criação do mundo):
- **Formato do conteúdo.** Tudo em JSON, conferido ao ligar o servidor com mensagens claras (ex.: `mapas/vila.json: portal 2: chegada 5,3 em "bosque" bloqueada`).
- **Editores** no navegador (modo dev):
  - de mapas: terrenos, objetos, NPCs, portais, áreas de monstros e chegada;
  - de arenas: objetos e zonas.
  - Os dois gravam direto no projeto, e o mundo recarrega na hora.
- **Prévias** de todos os mapas e de todas as opções de personagem.
- **Conteúdo provisório** marcado como PROVISÓRIO: vila, 8 regiões, 24 treinadores, Guia, Curandeira, Vendedor, Cientista, 3 missões e 2 arenas de exemplo. É só para o jogo ficar jogável até o conteúdo de verdade chegar.

Testes novos:
- **`tools/test-server.js`** joga com vários jogadores ao mesmo tempo pelo WebSocket: entrar, se ver, andar, chat, canais, portais, reconexão, NPCs, missões, monstros do mapa, treinadores e o editor. Também tenta trapacear no mundo:
  - token falso;
  - versão velha;
  - mensagem binária ou grande demais;
  - enxurrada de mensagens;
  - falar de longe;
  - opção escondida;
  - pegar monstro de outro.
- **`tools/test.js`** confere todo o conteúdo e mostra que o conferidor aponta cada tipo de erro. Também testa os caminhos e as lutas em arenas desenhadas.

## Jogo online com servidor autoritativo (v0.6)

| Antes (até v0.5) | Agora |
|---|---|
| O jogo inteiro rodava no navegador e o progresso ficava no aparelho | Contas no servidor; o progresso fica na conta (troque de aparelho e continue) |
| Monstros, encontros e lutas eram sorteados no aparelho (fácil de trapacear) | O servidor gera os monstros, sorteia os encontros, **simula cada luta**, sorteia a docilização e aplica XP, ouro e vínculos |
| Funcionava offline (v0.5) | **Nunca roda sem internet**. O app instalado só mostra um aviso quando não há conexão |

Como o aparelho mostra a luta que o servidor decidiu: o servidor devolve a montagem da luta e a semente, e o aparelho roda o mesmo motor com os mesmos números. No fim ele confere a "impressão digital" do estado final. Para isso o motor ficou **determinístico em qualquer navegador**: seno, cosseno, arco-tangente, exponencial e distância foram trocados por versões que dão o mesmo resultado bit a bit (detalhes em [ARQUITETURA.md](ARQUITETURA.md)). Nos testes, 40 lutas e todas as revanches bateram entre servidor e aparelho. No teste de ponta a ponta no navegador, todas as lutas e revanches também bateram.

Mudanças que o jogador percebe:

- A tela inicial tem **Entrar / Criar conta**.
- O **monstro inicial** é sorteado pelo servidor, com até 3 novos sorteios (antes eram infinitos).
- *Apagar progresso* reinicia a conta no servidor.
- A **Arena de Testes** só existe no modo de desenvolvimento.
- Progresso salvo no navegador pelas versões antigas não é importado, porque aceitar saves vindos do aparelho permitiria trapaça.

Testes novos:

- `tools/test-server.js` joga pela API como um aparelho: conta, escolha inicial, lutas, docilização e revanche, loja, mutação e equipe.
- Ele também tenta trapacear:
  - monstro de outra conta;
  - encontro inventado ou repetido;
  - comprar sem ouro e quantidade negativa;
  - id `__proto__`;
  - JSON quebrado e pedido grande demais;
  - arquivos do servidor e `..` codificado;
  - excesso de tentativas de login.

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
| App instalável (PWA) | `manifest.webmanifest`, ícones gerados com a arte do jogo (`icons/`, feitos por `tools/icones.html`) e `sw.js`. **Desde a v0.6 o service worker não guarda o jogo**: sem internet ele só mostra um aviso |

**Durante a luta não dá mais para sair pelo menu** (no computador os botões do topo somem enquanto a luta acontece): antes era possível abandonar uma luta perdida pela barra de cima, sem perder nada. Para terminar na hora, use *Pular*.

**Desempenho** (medido com a CPU 4x mais lenta, parecido com um celular intermediário): abrir o Mapa travava ~2,3 s (as 8 miniaturas eram desenhadas de uma vez) e agora abre em ~0,07 s — as miniaturas aparecem uma a uma logo depois; começar uma luta 3v3 levava ~1,1 s e agora ~0,5 s (na hora só é desenhada a vista inicial de cada monstro; o resto vai para a fila de segundo plano). A luta continua a 60 quadros por segundo (mediana).

Verificado com a emulação de aparelhos do Chromium (Pixel 7 em pé e deitado, iPhone SE, Galaxy S9+ e iPad Mini), também na v0.6 com o servidor: nenhuma tela passa da largura da tela, a arena cabe inteira e o botão voltar funciona. Ainda falta testar em aparelhos de verdade, principalmente no Safari do iPhone.

## Pontos de balanceamento observados (para discutirmos)

Medido com `node tools/sim.js` e a Arena de Testes:

- Duração (mediana): 1v1 ≈ 21 s, 3v3 ≈ 29 s; 10–13% das lutas chegam à Fúria da Arena (20% quando os dois lados são defensivos/cuidadores).
- **Selvagem Alfa (v0.11)**: vale por 3 monstros de jogador (antes, 3 contra 1 selvagem vencia ~100%). Números medidos na seção [Combate estratégico (v0.11)](#combate-estratégico-v011).
- Famílias raras (Deuses, Criaturas Míticas) vencem bem mais — é intencional, mas o tamanho da vantagem é para discutir.
- Monstro 3 níveis abaixo vence ~32% dos 1v1.

## Limitações conhecidas desta versão

- **O mundo é uma primeira versão para revisar.** Nomes, falas, ordem dos capítulos, níveis e prêmios estão em `conteudo/` e em [HISTORIA.md](HISTORIA.md), fáceis de mudar.
- **Chefes calibrados só por simulação** (`npm run sim-chefes`), com equipes montadas por uma regra simples de "planejamento". Falta ver com gente de verdade, principalmente os Bosses Globais em grupo.
- **Balanceamento novo sem teste com gente de verdade:** vida/dano dos chefes, pontos e prêmios do Coliseu, preços, drops, recompensas diárias, custos do Laboratório, preços em cristais, custo e recuperação da energia e os prêmios do Passe de Temporada. Todos os números ficam em `js/data/items.js`, `server/pvp.js`, `server/market.js` e nos arquivos de `conteudo/`.
- **Guildas ainda não existem:** dentro dos estabelecimentos (Casa de Cura, Laboratório, Empório, Saguão do Coliseu) só quem está no mesmo **grupo** se vê. Quando houver guildas, entram na mesma regra (a chave da cópia do estabelecimento, `privKey` em `server/world.js`).
- **Eventos especiais ainda não existem:** a energia já limita chefes e Coliseu e está pronta para eles (`ENERGY.cost` em `js/data/items.js`).
- **Assinatura sem avisos em tempo real da Google** (notificações por Pub/Sub): renovação, cancelamento e estorno são conferidos quando o jogo abre, de hora em hora perto do vencimento e na leitura dos estornos.
- **Google Play:** o código das compras está pronto e testado contra um servidor imitado; falta criar o app e os produtos no Play Console e a conta de serviço (passo a passo em [PLAY_STORE.md](PLAY_STORE.md)). A política de privacidade (`privacidade.html`) é um modelo: precisa ser completada e revisada por um advogado (LGPD).
- **O Mercado depende de gente:** com poucos jogadores há poucas ofertas; os preços se formam com o tempo.
- **Ritmo medido só por simulação:** as horas batalhando de cada faixa de nível do monstro (v0.36: 2/4/6/10/15/30 h de graça, ~67 h de lutas e ~71 h de jogo do 1 ao 100) e as 100/50 h das profissões saem de `npm run sim-ritmo`, com um modelo de tempo (1 min por vitória farmando, 85 s por recurso coletado, a história como em `sim-economia` vezes 1,5). Vale conferir com gente jogando de verdade e ajustar `ECONOMY.xpCurve.wins`, `JOB_TUNING` ou o modelo.
- **Profissões com números iniciais:** XP, tempos, energia, preços e receitas (`JOB_TUNING`, `JOB_RARITY` e receitas em `js/data/jobs.js`, lugares em `conteudo/recursos.json`) foram medidos só com `npm run sim-profissoes` e `npm run sim-ritmo`. Missões e eventos que dão receitas ainda não existem (as receitas raras caem de monstros e chefes). Os recursos de cada canal ficam só na memória do servidor (ao reiniciar, nascem de novo).
- **Monstros do mapa, grupos, trocas em andamento e salas de chefe ficam só na memória do servidor.** Ao reiniciar, as áreas são povoadas de novo e os grupos se desfazem; a posição dos jogadores e todo o progresso ficam gravados.
- Um servidor só, com SQLite. Para muitos jogadores: PostgreSQL e simulação das lutas em *worker threads*; hoje cada luta ocupa o servidor por ~20–30 ms (a do chefe com 6 jogadores, um pouco mais).
- Sem e-mail nem login com Google/Apple: a recuperação da conta depende do código de recuperação que o jogador gerou antes.
- Os limites de tentativas ficam na memória do processo (zeram ao reiniciar).
- Em brigas corpo a corpo com 6 monstros ainda há sobreposição. A queda do nocaute gira o sprite (os pixels ficam serrilhados durante a queda, ~0,3 s).
- A fonte dos botões (Press Start 2P) desenha mal maiúsculas acentuadas (ex.: "Í", "É" em nomes de monstros).
- No duelo e no replay de defesa, quem é o "lado B" vê a própria equipe no alto da arena (a luta é a mesma para os dois; a arena não é espelhada).
- Testado só no Chromium (emulação de celular). Faltam aparelhos de verdade, principalmente o Safari do iPhone (som e vibração dependem do navegador).
- Dicas que aparecem ao passar o mouse (ex.: descrição do traço no card) não existem no toque; no celular a explicação completa está na ficha do monstro.

## Estrutura

```
package.json          npm start / npm run dev / npm test / npm run admin (dependência: ws)
Dockerfile            imagem do servidor (dados no volume /app/data)
CLAUDE.md             regras do projeto para quem for mexer no código
CONTEUDO.md           como criar mapas, arenas, NPCs, diálogos, missões e chefes
HISTORIA.md           a bíblia do mundo: história, regiões, personagens, capítulos e chefes
server/               servidor autoritativo (ver ARQUITETURA.md)
  index.js            HTTP: arquivos do jogo (lista de permissão), API, editor (dev), saúde, desligamento
  world.js            mundo em tempo real (WebSocket /ws): canais, movimento, monstros do mapa, chefes e salas de espera,
                      chat, portais (com requisito), o que cada jogador vê; ganchos para os módulos
  game.js             regras: comandos do núcleo (personagem, lutas, docilização, NPCs, loja, mutação, equipe...) e os módulos:
  progress.js           bolsa, drops, bestiário, conquistas, títulos, recompensa diária, correio
  social.js             amigos, bloqueio, denúncia, perfil, sussurro, grupo, troca e duelo
  pvp.js                Coliseu: defesa, oponentes, pontuação, ranking, temporadas, replays
  store.js              Loja de Cristais (atalhos, poções, tinta) e o extrato de cristais
  market.js             Mercado de Jogadores: ofertas de ouro, DNA, monstros e itens (profissões e poções) por cristais, guardadas no servidor
  jobs.js               profissões: coleta (conferida a cada recurso), Caçador, receitas, bancada, Oficina, equipamento do treinador, comidas
  payments.js           compras com dinheiro: confere na Google Play (conta de serviço), entrega uma vez, estornos, assinatura (renovações)
  season.js             Passe de Temporada: temporada pelo calendário, pontos por jogar, prêmios grátis e premium
  bosses.js             chefes: Soberano (solo, sorteado por jogador) e Boss Global (grupo, fixo), a luta e a docilização
  moderation.js         cargos, filtro de palavras, punições, denúncias, comandos /mod
  story.js            diálogos (condições e efeitos), marcadores da história e missões
  content.js          carrega e confere conteudo/ (mapas, arenas, NPCs, diálogos, missões, itens, conquistas, chefes, filtro)
  path.js             caminhos no mapa (A*)
  auth.js             contas (scrypt), sessões (token), troca de senha, código de recuperação, banimento
  db.js               banco SQLite (node:sqlite), com migrações; transações dentro de transações (savepoint)
  backup.js           cópias de segurança diárias do banco (VACUUM INTO)
  names.js            chave de nome sem acento/maiúscula (nomes únicos, busca de jogador)
  shared.js           carrega os mesmos arquivos de regras do jogo que o aparelho usa
conteudo/             o mundo: mapas/, arenas/, dialogos/, npcs.json, missoes.json, mundo.json, itens.json,
                      conquistas.json, bosses.json, loja.json (pacotes pagos), passe.json (Passe de Temporada), filtro.json,
                      recursos.json (recursos das profissões por mapa) (ver CONTEUDO.md)
PLAY_STORE.md         como publicar na Google Play (TWA) e configurar as compras
privacidade.html      política de privacidade (modelo a completar) · excluir-conta.html: exclusão de conta pela web
data/                 banco de dados e cópias de segurança (criados ao rodar; fora do Git)
index.html            o jogo (servido pelo servidor)
manifest.webmanifest  dados do app instalável (nome, cores, ícones)
sw.js                 service worker: não guarda o jogo; só permite instalar e avisa quando não há internet
css/style.css         interface (computador e celular: barra de abas, folhas, batalha em pé/deitado)
fonts/                fontes Press Start 2P e VT323 (licença OFL) e fonts.css com elas embutidas
icons/                ícones do app (gerados por tools/icones.html)
js/util.js            RNG com semente, matemática, cores
js/data/*.js          dados: elementos/reações/ressonância/ataques combinados, traços, habilidades, famílias, partes e funções, locais, itens e economia (DNA, Loja de Cristais),
                      dicas do tutorial, mundo (terrenos e objetos), opções do personagem, profissões (jobs.js: recursos, ferramentas,
                      receitas, comidas, joias, selas, skins e os efeitos do treinador)
js/monster.js         geração procedural, atributos por nível, XP, mutação, encontros
js/battle.js          motor da batalha automática + IA (funções, formação, retornos decrescentes, esquiva, Alfa, tática; roda igual no servidor e no aparelho: determinístico)
js/forge.js           Forja: renderiza modelos 3D simples direto em pixel art (contorno, sombras, olhos)
js/models.js          núcleo dos modelos: paletas, olhos, encaixes das partes e registro das famílias
js/models/*.js        uma família por arquivo: as 5 bases (corpos), cabeças/braços/pernas e as 4 partes de elemento
js/sprites.js         quadros dos monstros (6 vistas × 11 poses) com cache e fila de segundo plano
js/scenery.js         cenário pintado: chão, sombras, bordas, objetos, zonas e treinadores
js/render.js          desenho da arena: monstros (máquina de estados da animação), efeitos e HUD
js/skillfx.js         visual de cada habilidade na luta (partículas e desenhos por habilidade e elemento)
js/abdemo.js          demonstração das habilidades (mini-luta no aparelho: "Ver em ação" e Laboratório)
js/font.js            fonte pixel da arena (normal e pequena)
js/net.js             conversa com o servidor (token da sessão e comandos)
js/world.js           conexão do mundo em tempo real e o espelho do mapa (jogadores, NPCs, monstros)
js/worldview.js       tela do mundo: câmera, toque para andar/falar/lutar, nomes, balões, chat, canais
js/worldart.js        arte dos mapas: terrenos com bordas orgânicas, água, lava, penhascos, casas, árvores...
js/avatar.js          personagem e NPCs (modelo 3D em pixel art, 8 direções, caminhada, respiração e piscada)
js/ui.js, js/battleview.js, js/game.js, js/main.js   telas e fluxo do jogo (ui.js: ícones, folhas e botão voltar)
js/social.js          aparelho: perfil, amigos, grupo, correio, convites, troca e duelo
js/systems.js         aparelho: bolsa, loja, diário (bestiário, conquistas), diária, Loja de Cristais, Mercado, Coliseu, chefes, configurações, conta, moderação
js/jobs.js            aparelho: Equipe › Profissões (níveis, fabricar, Oficina, equipamento)
js/store.js           aparelho: compras pela Google Play (Digital Goods API + Payment Request) e a aba Comprar
js/tips.js            aparelho: o tutorial (dica com destaque, uma de cada vez)
js/audio.js           som e música gerados na hora (WebAudio) e as configurações do aparelho
js/pwa.js             instalação (botão Instalar, instruções do iPhone), service worker e tela cheia
tools/test.js         testes das regras do documento, do determinismo, do conteúdo do mundo e do app (node tools/test.js)
tools/test-server.js  testes do servidor: contas, mundo com vários jogadores, NPCs, missões, lutas reproduzidas, trapaças
tools/test-sistemas.js  testes dos sistemas: bolsa, loja, bestiário, conquistas, diária, correio, social, troca, duelo
tools/test-mmo.js     testes de MMO: Coliseu, temporadas, chefes, história, filtro, moderação, conta, cópias do banco
tools/test-historia.js    a história completa jogada pelo servidor (prólogo e 8 capítulos, regiões abrindo, Soberanos)
tools/test-economia.js    testes da economia: DNA, Laboratório, Loja de Cristais, mercado, trocas com cristais, compras e estornos
tools/test-profissoes.js  testes das profissões: coleta no mundo, Caçador, receitas, fabricação, equipamento, comidas e itens no Mercado
tools/sim-economia.js simulador da economia da história: XP, ouro, DNA e cristais por capítulo (npm run sim-economia)
tools/sim-ritmo.js    horas de jogo do monstro do 1 ao 100 e da profissão do 1 ao 10, de graça e pagando (npm run sim-ritmo)
tools/sim-chefes.js   simulador dos chefes: vitória sem plano, planejada e com 10 níveis a mais (npm run sim-chefes)
tools/sim-estrategia.js  simulador de estratégia: equipe planejada x nível, o Alfa e a tática da IA (npm run sim-estrategia)
tools/sim-profissoes.js  simulador das profissões: tempo, energia e recursos até o nível 10 e recursos de cada nível nos mapas (npm run sim-profissoes)
tools/construir-mapas.js  constrói conteudo/mapas a partir das plantas em texto de tools/plantas/
tools/test-lib.js     apoio aos testes (servidor em memória, aparelhos imitados)
tools/admin.js        administração pelo terminal (cargos, punições, senha, correio, denúncias, cópia do banco)
tools/editor-mapas.html   editor de mapas exploráveis (modo dev; grava em conteudo/mapas)
tools/editor-arenas.html  editor de arenas de batalha (modo dev; grava em conteudo/arenas)
tools/mapas.html      prévia de todos os mapas com a arte do jogo
tools/personagens.html    prévia de todas as opções de personagem (8 direções, caminhada, respiração e piscada)
tools/plantas/        plantas dos mapas (terreno, objetos e marcas letra por letra)
tools/gerar-mundo.js  gera conteúdo provisório (só cria o que falta; --forcar sobrescreve)
tools/sim.js          simulação em massa para balanceamento (node tools/sim.js 300 10)
tools/gerador.html    catálogo para gerar vários monstros e os 12 chefes, comparar as bases e ver as animações (abrir no navegador; os dados dos chefes vêm do servidor em modo dev)
tools/galeria.html    galeria de sprites por parte, vistas e poses (abrir no navegador)
tools/icones.html     gera os ícones do app com a arte do jogo (abrir no navegador e baixar)
tools/fontes.js       gera fonts/fonts.css a partir dos .woff2 (node tools/fontes.js)
```

Para ajustar números (vida, custos, chances, tetos por família, spawn por local), edite os arquivos em `js/data/`. Eles valem para o servidor e para o aparelho: reinicie o servidor depois de mudar.
