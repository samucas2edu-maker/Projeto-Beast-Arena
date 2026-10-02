# Beast Arena — história e mundo (bíblia do conteúdo)

Este documento é a referência da história, das regiões e dos personagens. Tudo o que está aqui vira conteúdo em `conteudo/` (formato em [CONTEUDO.md](CONTEUDO.md)). É uma **proposta para revisar**: nomes, falas e a ordem dos capítulos podem mudar à vontade, e basta editar os arquivos JSON.

## A premissa

No **Vale da Alvorada**, pessoas e monstros vivem juntos graças ao **Sino da Alvorada**, que fica no Santuário Celeste, uma ilha que flutua acima das nuvens. Todo amanhecer o Sino toca. A canção dele acalma os monstros o bastante para que aceitem viver com as pessoas. É o orvalho desse amanhecer que dá força às poções de docilização.

Há algumas semanas o Sino se calou. A **Companhia Ferrolho**, do ambicioso **Barão Aldric**, tentou roubar o badalo do Sino para forjar uma "coleira-mestra", capaz de obrigar qualquer monstro a obedecer. O badalo se partiu em **8 fragmentos**, que caíram nas 8 regiões do vale:

- o poder de cada fragmento transformou o monstro mais forte daquela região num **Soberano** furioso (os Bosses Regionais);
- sem o Sino, os monstros andam inquietos;
- a Ferrolho aproveita a confusão para vender as **Coleiras Ferrolho**, que prendem os monstros pelo medo.

O jogador chega à **Vila Alvorada** como treinador iniciante. Com a ajuda do **Guia Elias**, ele percorre as regiões, ajuda os moradores, enfrenta os agentes da Ferrolho, acalma os Soberanos e recupera os fragmentos. No fim, faz o Sino tocar de novo.

**Tom:** aventura leve e otimista, com humor e amizade entre pessoas e monstros. O tema é **harmonia × dominação**: docilizar é convidar, a coleira é obrigar. Ninguém morre: os monstros são nocauteados e curados. Até os vilões têm conserto.

**Depois da história:**
- os Soberanos se acalmam, mas continuam sendo os monstros mais fortes de cada região, e voltam de tempos em tempos, cada vez de um jeito (Bosses Regionais, enfrentados sozinho);
- quatro criaturas únicas acordam em covis escondidos, fortes demais para um treinador só (Bosses Globais, só em grupo);
- o Coliseu da Mestra Soraya continua com as temporadas de ranking.

## Regiões e ordem de desbloqueio

A vila fica no centro. Cada região abre quando o capítulo anterior termina. O portal fica fechado (vermelho, com cadeado) e um morador explica o motivo, até o jogador cumprir o requisito.

| Cap. | Mapa | Região | Níveis | Como chega | O que fecha o caminho antes | Aliado | Agente da Ferrolho | Soberano |
|---|---|---|---|---|---|---|---|---|
| — | `vila` | Vila Alvorada | — | começo | — | Guia Elias | — | — |
| 1 | `bosque` | Bosque Verdejante | 1–7 | leste da vila | aberto desde o começo | Guarda-florestal Tamsin | Capataz Dragan | **Rei do Bosque** (canino, terra) |
| 2 | `rio` | Rio Cristalino | 8–13 | oeste da vila | a ponte caiu (Carpinteiro Tomasz conserta) | Mateo, o barqueiro | Engenheira Greta | **Dama das Águas** (peixe, água) |
| 3 | `pantano` | Pântano Sombrio | 14–19 | leste do bosque | névoa venenosa (Tamsin não deixa passar) | Vovó Ingrid, a herbalista | Doutor Mortimer | **Rainha do Lodo** (aberração, terra) |
| 4 | `montanha` | Montanha Rochosa | 20–25 | norte da vila | deslizamento (Guarda Idris) | Monja Mei | Chefe de Mina Gunnar | **Colosso de Pedra** (elemental, terra) |
| 5 | `planicie` | Planície Tempestuosa | 26–31 | oeste do rio | trilha alagada (Mateo) | Rancheira Maeve | Tenente Kaito | **Fúria dos Céus** (ave, elétrico) |
| 6 | `vulcao` | Cratera Vulcânica | 32–37 | norte da montanha | fumaça (Monja Mei) | Ferreiro Olaf | Forjadora Petra | **Senhor das Brasas** (réptil, fogo) |
| 7 | `ruinas` | Ruínas Assombradas | 38–43 | sul da vila | portão lacrado (Vigia Imani) | Arqueóloga Farah | Colecionador Silas | **Rei Espectral** (fantasma) |
| 8 | `santuario` | Santuário Celeste | 44–50 | sul das ruínas | ponte das nuvens apagada | Irmã Seraphine | Barão Aldric | **Guardiã da Alvorada** (deus), a final |

Os níveis são dos monstros selvagens. Desde a v0.23 as regiões são uma **escada do 1 ao 50**: cada uma começa no nível em que a anterior termina, as áreas da entrada ficam no nível de quem chega e as do fundo, de 4 a 6 níveis acima; o Soberano fica no topo da faixa (7, 13, 19, 25, 31, 37, 43 e 50) e a equipe do jogador chega a ele mais ou menos nesse nível. A história leva do 1 ao 50 (~19 h de jogo de graça). Desde a v0.24 a experiência depende da diferença de nível (inimigo 5 ou mais níveis abaixo do monstro mais fraco da luta não dá experiência; mais de 5 acima, −10% por nível): sem regiões acima do 50, a experiência acaba perto do nível 55, e o Arauto do Eclipse (56, em grupo) rende até o 60. As próximas regiões continuam a escada a partir do 51.

## Personagens

**Na vila**
- **Guia Elias:** o mentor. Cuida de quem está começando e junta as notícias das regiões. Sabe mais do Sino do que conta no começo: foi aprendiz da antiga Ordem da Alvorada.
- **Curandeira Amara:** cura a equipe de graça. É doce, mas brava quando alguém maltrata monstros.
- **Vendedor Kenji:** vende poções e consumíveis e compra materiais. Piadista e sempre de olho numa promoção.
- **Cientista Nadia:** faz as mutações. Estuda as coleiras, com certa inveja da tecnologia da Ferrolho.
- **Mestra Soraya:** comanda o Coliseu (PvP e ranking).
- **Artesã Iolanda:** cuida da Oficina das Profissões, a bancada ao ar livre perto da estrada do bosque. Sabe um pouco de cada ofício e acha que todo treinador deveria aprender pelo menos um ("ou onze"). Vende as ferramentas de começo e as receitas comuns; as receitas raras, diz ela, "o vale guarda para quem anda por ele" (caem de monstros e chefes).
- **Jardineira Hana** (horta), **Ravi** (sonha com um monstro Mítico), **Carteira Dalia** (correio), **Carpinteiro Tomasz**, **Guarda Idris**, **Vigia Imani**: moradores que dão cor e missões pequenas.

**A rival: Kira.** Treinadora talentosa e orgulhosa, que admira a "tecnologia" da Ferrolho.
- **Rio:** desafia o jogador.
- **Montanha:** usa uma coleira num dos monstros e vê o monstro dela tremer de medo. Tira a coleira e muda de lado.
- **Vulcão:** vira aliada.
- **Ruínas:** aceita uma revanche amigável.
- **Santuário:** está ao lado do jogador no fim.

**Artesã Iolanda e o tutorial das profissões (v0.29):** quem quer aprender um ofício, ela ensina construindo uma coisa de verdade: um Barco de Madeira. Dá um machado, uma picareta e a receita do casco; o jogador corta galhos na clareira das toras, tira minério na pedreira, aprende a receita, faz o casco na bancada e entrega a ela, que termina o barco ("um banco, dois remos, uma demão de piche"). O Mateo manda os treinadores até ela quando a Dama das Águas acorda no meio do lago: o barco dele ainda está atolado na areia.

**Aliados das regiões:** Guarda-florestal Tamsin (bosque), Mateo (rio), Vovó Ingrid (pântano), Monja Mei (montanha), Rancheira Maeve (planície), Ferreiro Olaf (vulcão), Arqueóloga Farah (ruínas) e Irmã Seraphine (santuário). Espíritos dos antigos guardiões aparecem nas ruínas.

**A Companhia Ferrolho:**
- **Barão Aldric:** o dono. Acredita em "progresso a qualquer custo". No fim, reconhece o erro e promete replantar o que derrubou.
- **Agentes:** Capataz Dragan (lenhadores), Engenheira Greta (represa), Doutor Mortimer (experiências), Chefe de Mina Gunnar (mina de cristais), Tenente Kaito (para-raios), Forjadora Petra (a forja das coleiras) e Colecionador Silas (ladrão de relíquias).
- **Operários da Ferrolho:** treinadores comuns, com falas de quem só está cumprindo ordens.

## Capítulos (missões principais)

Cada capítulo é uma missão `main` com etapas em ordem (`conteudo/missoes.json`). O último passo é sempre levar o fragmento ao Guia Elias. Na mesma conversa, o Guia já oferece o capítulo seguinte. O fragmento é item de história (não vende, não troca).

| id | Capítulo | Etapas (resumo) | Fragmento | Título |
|---|---|---|---|---|
| `boas_vindas` | Prólogo: Bem-vindo à Vila Alvorada | falar com o Guia | — | — |
| `primeiros_passos` | Prólogo: Primeiros passos | vencer 2 selvagens no bosque, docilizar 1, voltar ao Guia | — | — |
| `cap1_bosque` | 1. O Bosque Inquieto | Tamsin · vencer 3 selvagens · Operário · Capataz Dragan · Rei do Bosque · Tamsin · Guia | Fragmento da Folha | Guarda do Bosque |
| `oficina_barco` | Ofícios: O Barco de Madeira (tutorial das profissões, v0.29) | Artesã Iolanda dá machado, picareta e a receita · 2 Galhos de Pinho · 1 Minério de Cobre · aprender a receita · fabricar o Casco de Barco na bancada · entregar o casco | — | — (o prêmio é o Barco de Madeira) |
| `cap2_rio` | 2. Águas Paradas | Mateo · docilizar 1 peixe no rio · Kira · Engenheira Greta · fazer o Barco de Madeira com a Iolanda · Dama das Águas, de barco, no meio do lago · Mateo · Guia | Fragmento da Onda | Sentinela do Rio |
| `cap3_pantano` | 3. A Névoa Verde | Vovó Ingrid · juntar 3 Ectoplasmas · Assistente · Doutor Mortimer · Rainha do Lodo · Vovó Ingrid · Guia | Fragmento da Névoa | Alquimista do Pântano |
| `cap4_montanha` | 4. O Coração da Montanha | Monja Mei · vencer 4 selvagens na montanha · Kira · Gunnar · Colosso de Pedra · Monja · Guia | Fragmento da Rocha | Pilar da Montanha |
| `cap5_planicie` | 5. Tempestade Presa | Maeve · docilizar 1 monstro na planície · vencer 3 monstros elétricos · Tenente Kaito · Fúria dos Céus · Maeve · Guia | Fragmento do Trovão | Raio da Planície |
| `cap6_vulcao` | 6. A Forja das Coleiras | Kira · Ferreiro Olaf · vencer 4 selvagens na cratera · Forjadora Petra · Senhor das Brasas · Olaf · Guia | Fragmento da Chama | Chama da Cratera |
| `cap7_ruinas` | 7. Ecos da Ordem | Farah · juntar 3 Páginas da Canção (com os espíritos) · Colecionador Silas · Rei Espectral · Farah · Guia | Fragmento do Eco | Eco das Ruínas |
| `cap8_santuario` | 8. O Sino da Alvorada | Irmã Seraphine · Sentinela da Ferrolho · Barão Aldric · falar com Aldric · Guardiã da Alvorada · entregar os 8 fragmentos a Seraphine · Guia | Fragmento do Céu (com Aldric) | Luz da Alvorada |

Os títulos são palavras que servem para qualquer pessoa ("a guarda", "o guarda"), para ninguém precisar escolher gênero.

## Missões secundárias

| Onde | Missão | O que pede |
|---|---|---|
| Vila | Carta para a Curandeira | levar a carta do Guia para a Amara |
| Vila | A horta da Hana | vencer 3 aves no bosque (estão comendo a horta) |
| Vila | O sonho do Ravi | docilizar 1 ave e 1 peixe e mostrar a ele |
| Vila | A coleira misteriosa | levar a Coleira Ferrolho (quebrada) à Cientista Nadia |
| Bosque | Os treinadores do bosque | vencer os 3 treinadores do bosque |
| Rio | Escamas para as redes | juntar 5 Escamas para o Mateo |
| Pântano | Cogumelos que brilham | vencer 3 aberrações no pântano |
| Montanha | A peregrinação | falar com os 3 monges da montanha |
| Planície | Rebanho fugido | docilizar 2 monstros na planície |
| Vulcão | Brasas para a forja | juntar 3 Essências de Fogo para o Olaf |
| Ruínas | Descanse em paz | vencer 5 fantasmas nas ruínas |
| Ruínas | A revanche da Kira | vencer a Kira (equipe forte) |
| Depois da história | Caçada aos Soberanos | vencer de novo os 8 Soberanos |

## Chefes

Todo chefe é uma **criatura única**, inteira e feita à mão, sem a biologia de partes dos monstros comuns: o Dragão da Tormenta é um dragão completo, a Dama das Águas é uma serpente marinha completa, que rasteja em S com o corpo todo no chão e o pescoço erguido como uma naja. Cada um tem forma, cores, animações e um **kit de 4 habilidades** próprios (na luta de chefe, na versão de chefe: áreas maiores e efeitos mais longos) e todos lutam no **porte enorme**. Os que andam no chão fazem a arena tremer com as passadas (a Fúria dos Céus e o Dragão da Tormenta voam: batem as asas no ar, girando no ombro, com o corpo subindo e descendo no ritmo e a sombra no chão; a Fúria voa de corpo deitado, com as garras recolhidas), e todos entram com apresentação, barra de chefe (com as fases) e aviso na tela quando carregam um golpe. O chefe não pisca a cada golpe que leva: pisca quando recebe um efeito (um controle ou um efeito negativo). Vencido, ele cambaleia com estouros de luz, a tela treme e clareia, desaba com uma nuvem de poeira e uma onda de choque, a fúria sai do corpo em fumaça escura e ele fica deitado, calmo; só então aparece a vitória.

| Chefe | Criatura | Porte | Kit (básica · passiva · especial 1 · especial 2) |
|---|---|---|---|
| Rei do Bosque | lobo ancestral coberto de musgo, com coroa de galhos | Enorme | Garras Musgosas · Pelagem de Musgo · Uivo do Rei · Bote Selvagem |
| Dama das Águas | serpente marinha de véus e barbatanas, com uma pérola na fronte | Enorme | Açoite da Maré · Escamas Perolíferas · Jato Abissal · Maremoto |
| Rainha do Lodo | monte de lama viva de muitos olhos, com coroa de ossos e juncos | Enorme | Cuspe de Lodo · Corpo de Lodo · Miasma Real · Redemoinho de Lama |
| Colosso de Pedra | gigante de rocha curvado sobre os punhos, com um cristal pulsando no peito | Enorme | Punho de Rocha · Couraça Viva · Terremoto · Queda do Colosso |
| Fúria dos Céus | pássaro-trovão de asas abertas e crista de raios | Enorme | Bicada Trovejante · Plumas Estáticas · Rajada de Raios · Mergulho Tempestuoso |
| Senhor das Brasas | salamandra colossal de couro negro rachado de magma | Enorme | Mordida Incandescente · Sangue de Magma · Sopro de Lava · Chuva de Brasas |
| Rei Espectral | rei fantasma de manto em farrapos, coroa flutuante e lanterna de almas | Enorme | Toque Gélido · Forma Espectral · Lamento · Passo Espectral |
| Guardiã da Alvorada | anjo guerreiro de armadura dourada que voa, com asas de penas e de fogo, disco de sol e espada de fogo | Enorme | Espada Solar · Presença da Alvorada · Julgamento · Égide da Aurora |
| Hidra do Brejo | hidra de cinco pescoços, atarracada e coberta de musgo | Enorme | Mordidas da Hidra · Cabeças que Renascem · Bafo do Brejo · Bote da Hidra |
| Titã de Basalto | gigante de rocha vulcânica com coração de magma | Enorme | Punho de Basalto · Pele de Basalto · Pisão Vulcânico · Erupção |
| Dragão da Tormenta | dragão completo de asas abertas, chifres de raio e cristais de tempestade | Enorme | Garra da Tormenta · Escamas de Tempestade · Sopro Relâmpago · Queda da Tormenta |
| Arauto do Eclipse | vulto de sombra com um anel de eclipse em volta da cabeça | Enorme | Orbe do Eclipse · Véu do Eclipse · Escuridão Total · Sombra Devoradora |

**Docilizado**, o chefe continua sendo a mesma criatura, só que bem menor (tamanho 1,5: perto dos monstros da equipe, ainda grande) e com as versões **equilibradas** das habilidades do kit. Nenhuma parte do corpo muda pela biologia: o Laboratório não faz mutação nem troca as habilidades dele (as estrelas das partes valem).

Todo chefe tem **comportamentos** (`"mechanics"` em `conteudo/bosses.json`) que pedem estratégia. Nenhum tem fraqueza de elemento: o que vence é montar a equipe certa para o jeito de lutar dele. O painel do chefe (tocar nele no mapa) mostra os comportamentos e como responder a cada um.

| Comportamento | O que faz | Como responder |
|---|---|---|
| Golpe carregado (`charge`) | conjura por alguns segundos e acerta a equipe toda com força | **Paralisia**: atordoar, petrificar, apavorar, confundir ou silenciar durante a carga interrompe (fora da carga, o chefe resiste a controle); nos Soberanos basta um controle na hora certa, nos chefes globais a carga pede 2 controles seguidos |
| Onda (`pulse`) | de tempos em tempos fere a equipe toda | **Cura**: curas nas especiais; escudos e muita vida ajudam |
| Regeneração (`regen`) | o chefe se cura sem parar | **Ferimentos**: sangrando ou envenenado, e até 4 s depois, ele não se cura |
| Carapaça (`shell`) | corta boa parte do dano | **Quebra de defesa**: só com a Defesa Reduzida (Maldição, Bico Perfurante, Cuspe Ácido) ele fica exposto |
| Fúria (`enrage`) | fica mais forte com o tempo | **Enfraquecimento**: enfraquecido (Rugido, Açoite) ou cansado, a fúria diminui |
| Espinhos (`thorns`) | quem bate corpo a corpo leva de volta parte do dano | **Tiro**: ataque básico de longe |
| Forma Etérea (`ethereal`) | o dano físico quase não entra | **Magia**: ataque básico elemental |
| Miasma (`noheal`) | de tempos em tempos a cura da equipe cai muito por alguns segundos | **Purificação**: Chuva Curativa e Canção Serena tiram |
| Silêncio (`silence`) | de tempos em tempos a equipe fica sem especiais | **Cura contínua**: cura no ataque básico ou na passiva (Pulso Vital, Aura Curativa) |
| Imparável (`unstoppable`) | nem o golpe carregado se interrompe com controle | **Proteção**: escudos, Proteger e Casulo seguram o golpe |
| Caçada (`hunt`) | salta no monstro com menos vida (quase nunca o tanque) e o golpeia com força (Provocar não segura) | **Proteção**: Proteger, Troca de Lugar, Casulo e escudos (quem esquiva escapa) |

Cada chefe junta **provas diferentes**, e cada prova quebra uma parte da equipe "de sempre" (tanque que provoca, suporte que só cura, dano corpo a corpo, controles): contra os Espinhos o dano corpo a corpo se volta contra quem bate, contra a Forma Etérea o dano físico some, o Miasma tira a força de quem só cura, o Imparável ignora os controles e a Caçada passa por cima do tanque e cai em quem é frágil. Assim a equipe montada para um chefe perde muito para outro, e planejar vale mais que subir de nível.

Cada prova tem **uma resposta, a função-chave** (em negrito na tabela), e cada raça do mundo traz só algumas: é a natureza dela. Desde a v0.18 cada raça tem uma **função primária e uma secundária**, e as funções-chave saem das habilidades que a biologia dela dá. Os Peixes enfraquecem, purificam e envenenam com Toxina, mas quase não curam; as Aves atiram e quebram carapaças, mas não seguram ninguém; os Répteis paralisam e envenenam, mas não curam nem protegem; só os Deuses e os Humanoides curam de verdade. Assim nenhuma raça sozinha vence todos os chefes, e cada chefe pede uma mistura diferente. Os chefes **resistem a controle fora do golpe carregado**; o efeito que responde a uma prova pega neles vindo de **qualquer** monstro (até a v0.17, só de quem levava a função-chave).

| Raça | Funções (primária · secundária) | Funções-chave (o resto são as fraquezas) |
|---|---|---|
| Peixes | Suporte de buffs e debuffs · Toxina (dano fixo) | Purificação, Ferimentos, Quebra de defesa, Enfraquecimento |
| Aves | Atirador crítico · Suporte de velocidade | Quebra de defesa, Tiro |
| Répteis | Lutador com escudos · Venenos | Paralisia, Ferimentos, Tiro |
| Caninos | Lutador com roubo de vida · Atordoar e silenciar | Paralisia, Ferimentos, Enfraquecimento |
| Felinos | Assassino crítico · Assassino de velocidade de ataque | Paralisia, Ferimentos |
| Fantasmas | Assassino de dano ao longo do tempo · Medo e lentidão | Paralisia, Ferimentos, Quebra de defesa, Tiro, Magia |
| Aberrações | Tanque · Assassino de tanques | Proteção, Ferimentos, Quebra de defesa, Enfraquecimento |
| Elementais | Mago · Suporte de debuffs | Ferimentos, Quebra de defesa, Enfraquecimento, Tiro, Magia |
| Humanoides | Versátil | Paralisia, Cura, Cura contínua, Proteção, Quebra de defesa, Tiro, Magia |
| Criaturas Míticas | Atirador crítico · Mago | Paralisia, Ferimentos, Tiro, Magia |
| Deuses | Curandeiro · Tanque | Cura, Cura contínua, Purificação, Proteção, Magia |

Regras gerais: o dano do golpe carregado e da onda depende do nível do chefe e, desde a v0.19, sente a diferença de nível como qualquer golpe (+10% por nível acima do alvo e −5% por nível abaixo, até 10); ninguém enfrenta um chefe mais de 10 níveis acima do seu monstro mais fraco que entra na luta; chefe recebe metade da cura (um quarto se estiver sangrando ou queimando); luta de chefe não tem Fúria da Arena, e se o tempo acabar o chefe vence. Os números são ajustados com `npm run sim-chefes` (equipes sem plano, planejadas e planejadas com 10 níveis a mais).

**Calibração** (v0.17: curas por categoria e mais fracas, escudos maiores e temporários, buffs e debuffs mais fortes, versões de cada raça e Formação Completa +24%; `npm run sim-chefes`, 30 lutas por caso). *Sem plano*: 3 monstros sorteados da coleção. *Só os iniciais*: os 3 monstros iniciais no nível do chefe, com as builds de fábrica (no Boss Global, os dois jogadores com os iniciais). *Planejada*: como quem lê o painel do chefe — uma função-chave para cada prova, a cura ou o escudo que mais rende, Formação Completa e o Laboratório; das regras saem 3 opções (a melhor, a melhor sem os iniciais e os iniciais ajustados), cada uma testada em 4 lutas de treino. Soberano com a coleção do capítulo; Boss Global em dupla. Níveis da equipe: 10 abaixo, igual e 10 acima do chefe.

| Chefe | Tipo | Nível | Sem plano (−10 / igual / +10) | Planejada (−10 / igual / +10) | Só os iniciais |
|---|---|---|---|---|---|
| Rei do Bosque | regional | 6 | 0% / 3% / 23% | 63% / 77% / 80% | 3% |
| Dama das Águas | regional | 8 | 3% / 3% / 20% | 63% / 77% / 100% | 43% |
| Rainha do Lodo | regional | 10 | 3% / 3% / 10% | 57% / 87% / 100% | 0% |
| Colosso de Pedra | regional | 13 | 0% / 7% / 10% | 63% / 73% / 97% | 3% |
| Fúria dos Céus | regional | 15 | 3% / 0% / 3% | 70% / 80% / 93% | 0% |
| Senhor das Brasas | regional | 19 | 3% / 10% / 17% | 57% / 67% / 73% | 0% |
| Rei Espectral | regional | 22 | 0% / 0% / 3% | 57% / 80% / 100% | 3% |
| Guardiã da Alvorada | regional | 30 | 3% / 13% / 37% | 67% / 47% / 83% | 23% |
| Hidra do Brejo | global | 18 | 0% / 10% / 33% | 83% / 90% / 100% | 3% |
| Titã de Basalto | global | 25 | 0% / 7% / 13% | 37% / 80% / 87% | 0% |
| Dragão da Tormenta | global | 32 | 0% / 3% / 13% | 40% / 67% / 87% | 0% |
| Arauto do Eclipse | global | 40 | 0% / 10% / 33% | 33% / 80% / 70% | 0% |

Metas: sem plano ~1% / 5% / 15%; planejada ~50% / 75% / 99%. Média dos 12: sem plano 1,3% / 5,8% / 17,9%; planejada 57,5% / 75,4% / 89,2%; só os iniciais 6,5% (na v0.16: 2,5% / 6,3% / 21,1%, 56,7% / 77,1% / 89,3% e 9,9%). Com 30 lutas por caso, cada número varia uns 8 pontos de uma rodada para outra. Os iniciais (Pedregulho: Proteção; Faísca: Ferimentos; Nascente: Cura e Cura contínua) quase sempre perdem sozinhos: contra cada chefe falta pelo menos uma função-chave, a não ser que passem pelo Laboratório ou dividam a equipe com outras raças (a Dama das Águas, que pede Ferimentos e Tiro, é a exceção: 43%). Chefes de prova de sustentação (Rainha, Rei Espectral, Fúria, Guardiã) têm lutas longas, para a prova pesar; chefes de prova de dano (Dama, Senhor das Brasas, Titã) têm lutas curtas e duras. A vida e o dano de 9 chefes foram reajustados: a maioria ficou mais forte, porque as versões de cada raça e a Formação Completa maior deixaram as equipes do jogador mais fortes (Hidra do Brejo 82% mais forte — a Redoma responde bem à onda e à Caçada —, Rainha, Senhor das Brasas e Titã uns 45%, Colosso 21%, Arauto 17%); o Rei do Bosque ficou 15% mais fraco e o Rei Espectral 7%.

**Medição da v0.18** (raças com função primária e secundária, efeitos no chefe vindos de qualquer monstro e traços ditando a IA; **sem recalibrar**, por decisão do dono do jogo: com os traços ditando a IA, montar uma boa equipe pesa ainda mais; `npm run sim-chefes`, 30 lutas por caso):

| Chefe | Sem plano (−10 / igual / +10) | Planejada (−10 / igual / +10) | Só os iniciais |
|---|---|---|---|
| Rei do Bosque | 10% / 10% / 73% | 73% / 77% / 93% | 33% |
| Dama das Águas | 7% / 23% / 53% | 67% / 73% / 100% | 43% |
| Rainha do Lodo | 0% / 7% / 20% | 30% / 40% / 73% | 0% |
| Colosso de Pedra | 7% / 7% / 33% | 93% / 100% / 100% | 10% |
| Fúria dos Céus | 0% / 3% / 10% | 67% / 73% / 93% | 0% |
| Senhor das Brasas | 13% / 33% / 60% | 67% / 83% / 87% | 13% |
| Rei Espectral | 0% / 0% / 0% | 27% / 43% / 77% | 3% |
| Guardiã da Alvorada | 10% / 20% / 47% | 70% / 80% / 93% | 43% |
| Hidra do Brejo | 3% / 10% / 43% | 3% / 17% / 77% | 0% |
| Titã de Basalto | 13% / 30% / 33% | 57% / 97% / 100% | 0% |
| Dragão da Tormenta | 7% / 20% / 43% | 77% / 90% / 90% | 13% |
| Arauto do Eclipse | 13% / 20% / 67% | 77% / 93% / 93% | 3% |

Média dos 12: sem plano 6,9% / 15,2% / 40,2%; planejada 59% / 72,2% / 89,7%; só os iniciais 13,4%. Sem plano, os chefes ficaram bem mais fáceis (os efeitos de prova pegam vindos de qualquer monstro); para a equipe planejada do simulador, a Hidra do Brejo, o Rei Espectral e a Rainha do Lodo ficaram mais difíceis.

**Medição da v0.19** (diferença de nível universal: +10% de dano por nível acima do alvo e −5% por nível abaixo, até 10, também nos comportamentos dos chefes e nos danos ao longo do tempo; **sem recalibrar**; `npm run sim-chefes`, 30 lutas por caso). No mesmo nível nada mudou (a diferença é zero); com 10 níveis de diferença o nível decide a luta:

| Chefe | Sem plano (−10 / igual / +10) | Planejada (−10 / igual / +10) | Só os iniciais |
|---|---|---|---|
| Rei do Bosque | 0% / 10% / 100% | 33% / 77% / 100% | 33% |
| Dama das Águas | 3% / 23% / 97% | 10% / 73% / 100% | 43% |
| Rainha do Lodo | 0% / 7% / 97% | 0% / 40% / 100% | 0% |
| Colosso de Pedra | 0% / 7% / 63% | 47% / 100% / 100% | 10% |
| Fúria dos Céus | 0% / 3% / 27% | 30% / 73% / 100% | 0% |
| Senhor das Brasas | 0% / 33% / 87% | 47% / 83% / 100% | 13% |
| Rei Espectral | 0% / 0% / 7% | 0% / 43% / 100% | 3% |
| Guardiã da Alvorada | 0% / 20% / 97% | 3% / 80% / 100% | 43% |
| Hidra do Brejo | 0% / 10% / 97% | 0% / 17% / 100% | 0% |
| Titã de Basalto | 0% / 30% / 70% | 0% / 97% / 100% | 0% |
| Dragão da Tormenta | 0% / 20% / 70% | 0% / 90% / 93% | 13% |
| Arauto do Eclipse | 0% / 20% / 97% | 0% / 93% / 100% | 3% |

Média dos 12: sem plano 0,3% / 15,3% / 75,8%; planejada 14,2% / 72,2% / 99,4%; só os iniciais 13,4%. As metas de 10 níveis abaixo (planejada ~50%) e de 10 acima sem plano (~15%) ficaram fora de alcance com a regra nova: com 10 níveis de diferença, quem está acima causa o dobro e recebe a metade.

**Medição da v0.23** (regiões em escada até o 50: os chefes subiram de nível com a sua região; nada mais mudou; `npm run sim-chefes`, 30 lutas por caso, a mesma rodada antes e depois):

| Chefe | Nível (antes → agora) | Sem plano (−10 / igual / +10) | Planejada (−10 / igual / +10) | Só os iniciais |
|---|---|---|---|---|
| Rei do Bosque | 6 → 7 | 3% / 3% / 100% | 13% / 83% / 100% | 23% |
| Dama das Águas | 8 → 13 | 0% / 20% / 93% | 7% / 83% / 100% | 40% |
| Rainha do Lodo | 10 → 19 | 0% / 3% / 97% | 0% / 37% / 100% | 0% |
| Colosso de Pedra | 13 → 25 | 0% / 3% / 63% | 53% / 100% / 100% | 7% |
| Fúria dos Céus | 15 → 31 | 0% / 3% / 27% | 30% / 73% / 100% | 0% |
| Senhor das Brasas | 19 → 37 | 0% / 37% / 90% | 30% / 77% / 100% | 7% |
| Rei Espectral | 22 → 43 | 0% / 0% / 7% | 0% / 43% / 100% | 7% |
| Guardiã da Alvorada | 30 → 50 | 0% / 10% / 97% | 3% / 87% / 100% | 43% |
| Hidra do Brejo | 18 → 34 | 0% / 7% / 93% | 0% / 13% / 100% | 0% |
| Titã de Basalto | 25 → 46 | 0% / 33% / 77% | 0% / 70% / 100% | 0% |
| Dragão da Tormenta | 32 → 52 | 0% / 13% / 77% | 3% / 87% / 97% | 7% |
| Arauto do Eclipse | 40 → 56 | 0% / 13% / 93% | 0% / 97% / 100% | 0% |

Média dos 12: sem plano 0,3% / 12,1% / 76,2%; planejada 11,6% / 70,8% / 99,8%; só os iniciais 11,2% (na mesma rodada com os níveis antigos: 0,3% / 15,3% / 75,8%; 14,2% / 72,2% / 99,4%; 13,4%). Subir o nível dos chefes junto com a região não mudou o equilíbrio: as diferenças ficam no ruído de 30 lutas, menos o Titã de Basalto (planejada no mesmo nível 97% → 70%, mais perto da meta de ~75%). Os selvagens também não mudam com o nível absoluto (`npm run sim-estrategia 100 45` dá o mesmo que no nível 20).

**Cada chefe, uma equipe** (medição da v0.16, 10 equipes planejadas por chefe): quanto os iniciais aparecem nas equipes planejadas, quanto vence contra este chefe a equipe planejada para *outro* chefe do mesmo tipo (a própria vence ~77%) e as raças que mais aparecem.

| Chefe | Iniciais nas planejadas | Equipe planejada para outro chefe | Raças que mais aparecem |
|---|---|---|---|
| Rei do Bosque | 53% | 19% | Humanoides 30%, Felinos 27%, Répteis 23%, Caninos 17% |
| Dama das Águas | 27% | 46% | Caninos 27%, Humanoides 23%, Peixes 13%, Répteis 13% |
| Rainha do Lodo | 37% | 47% | Répteis 30%, Humanoides 27%, Caninos 20%, Peixes 17% |
| Colosso de Pedra | 23% | 24% | Humanoides 33%, Peixes 17%, Aberrações 17%, Aves 13% |
| Fúria dos Céus | 40% | 16% | Humanoides 30%, Peixes 23%, Elementais 13%, Caninos 10% |
| Senhor das Brasas | 40% | 37% | Humanoides 33%, Répteis 30%, Elementais 13%, Aves 10% |
| Rei Espectral | 20% | 6% | Elementais 37%, Humanoides 23%, Peixes 17%, Répteis 13% |
| Guardiã da Alvorada | 80% | 40% | Répteis 33%, Caninos 27%, Humanoides 27%, Fantasmas 7% |
| Hidra do Brejo | 67% | 23% | Répteis 37%, Caninos 28%, Humanoides 25%, Peixes 3% |
| Titã de Basalto | 15% | 33% | Répteis 28%, Fantasmas 20%, Humanoides 15%, Aves 15% |
| Dragão da Tormenta | 28% | 40% | Répteis 33%, Caninos 15%, Humanoides 15%, Felinos 12% |
| Arauto do Eclipse | 33% | 47% | Humanoides 22%, Répteis 20%, Fantasmas 15%, Elementais 10% |

Em média a equipe montada para outro chefe vence só 31,5% (contra 77% da própria), os iniciais são 39% dos monstros das equipes planejadas (a Proteção e a Paralisia do Pedregulho e a cura da Nascente servem a vários chefes, mas nunca a todos) e 9 das 11 raças aparecem com destaque em algum chefe (Criaturas Míticas e Deuses são raros na coleção). Humanoides e Répteis aparecem mais porque curam (Cura e Cura contínua) e protegem (Proteção e Paralisia), o que quase todo chefe pede em alguma fase.

### Soberanos (Bosses Regionais)

Solo: o jogador leva até 3 monstros da equipe. Cada jogador enfrenta o **seu** Soberano: sempre a mesma criatura (forma e kit), com os atributos sorteados na faixa da família, só que maior e mais forte, e com **as cores dele**: cada Soberano nasce numa das 6 variações de cores da criatura (a original e mais 5), com um toque próprio no tom, na saturação e no brilho, então dois quase nunca são iguais. É o mesmo no mapa, no painel, na luta e depois de docilizado. Ele fica guardado até ser vencido (quem perde pode estudar o chefe e voltar preparado); depois da vitória, o próximo é outro, e ele leva 10 minutos para voltar. Docilizado, fica 10% melhor que um monstro comum.

| Soberano | Região | Família | Comportamento | Onde fica |
|---|---|---|---|---|
| Rei do Bosque | bosque | canino, terra | Uivo Ancestral (golpe carregado) + Bote Selvagem (caçada) | clareira do Rei, ao norte |
| Dama das Águas | rio | peixe, água | Águas Curativas (regeneração) + Escamas Cortantes (espinhos) | lago acima da represa |
| Rainha do Lodo | pântano | aberração, terra | Gás do Lodo (onda) + Miasma (sem cura) | coração do lodaçal |
| Colosso de Pedra | montanha | elemental, terra | Couraça de Pedra (carapaça) + Lascas de Pedra (espinhos) + Ira da Montanha (fúria) | fundo da mina |
| Fúria dos Céus | planície | ave, elétrico | Tempestade Crescente (fúria) + Corpo de Tempestade (forma etérea) | olho da tempestade |
| Senhor das Brasas | vulcão | réptil, fogo | Erupção (golpe carregado) + Couro em Brasa (espinhos) | borda da cratera |
| Rei Espectral | ruínas | fantasma, água | Lamento (onda rápida) + Forma Espectral (forma etérea) + Lamento Mudo (silêncio) | salão do eco |
| Guardiã da Alvorada | santuário | deus, fogo | Égide da Alvorada (carapaça) + Sentença (caçada) → Julgamento (golpe carregado) + Sentença → Luz Ardente (onda) + Sentença | diante do Sino |

Os aliados de cada capítulo dão a dica do comportamento (Tamsin, Mateo, Vovó Ingrid, Monja Mei, Maeve, Olaf, Farah e Seraphine).

Variações de cores de cada Soberano (a primeira é a original; as cores ficam em `js/models/bosses.js`):

| Soberano | Variações |
|---|---|
| Rei do Bosque | musgo, outono, inverno, noite, primavera, carvalho rubro |
| Dama das Águas | azul do rio, coral, jade, abissal, dourada, nácar |
| Rainha do Lodo | lodo, peçonha, ferrugem, piche, carmesim, charco azul |
| Colosso de Pedra | granito, arenito, basalto, mármore, jade, ferro |
| Fúria dos Céus | tempestade, nuvem negra, rubra, esmeralda, violeta, nevasca |
| Senhor das Brasas | brasa, obsidiana, chama azul, cinzas, enxofre, magma |
| Rei Espectral | noite azul, rubro, esmeralda, violeta, pálido, ouro fúnebre |
| Guardiã da Alvorada | ouro, prata lunar, aurora rosa, bronze, turquesa, crepúsculo |

Os Bosses Globais têm cores fixas, as mesmas para todos.

### Bosses Globais (covis)

Criaturas **únicas**, feitas à mão (forma, kit e traços fixos), cada uma no seu covil (um chefe por área). Só em grupo, de 2 a 6 jogadores: são 6 monstros no total (dupla 3+3, trio 2+2+2, com mais gente 1 ou 2 de cada). Um grupo por vez; vencido, o chefe some e volta depois de 10 a 20 minutos. Combinam 2 ou 3 comportamentos, às vezes trocando por fase. Docilizado, fica uns 20% acima da média da família e é único: cada jogador tem no máximo um, que não pode ser trocado nem sofrer mutação.

| Chefe | Covil (entrada) | Nível | Comportamentos | Abre quando |
|---|---|---|---|---|
| Hidra do Brejo | Toca da Hidra (sul do pântano) | 34 | Cabeças que Renascem (regeneração) + Bafo do Brejo (onda) + Bote das Cabeças (caçada) | capítulo 5 concluído |
| Titã de Basalto | Caldeira do Titã (leste do vulcão) | 46 | Pele de Basalto (carapaça) + Terremoto (golpe carregado) + Colosso Imparável (imparável: o Terremoto não se interrompe) | capítulo 7 concluído |
| Dragão da Tormenta | Pico da Tormenta (norte da planície) | 52 | Relâmpago Supremo (golpe carregado, 2 controles) + Tormenta (fúria) + Trovão Ensurdecedor (silêncio) | história concluída |
| Arauto do Eclipse | Véu do Eclipse (leste do santuário) | 56 | Véu (carapaça) + Penumbra (sem cura) + Sombra (onda) → Eclipse Total (golpe carregado) + Corpo de Sombra (forma etérea) → Fúria do Eclipse + Devorar (caçada) | história concluída e Dragão vencido |

## Mapas: o que cada um tem

- **Vila Alvorada** (segura): praça de calçada portuguesa (gasta nas beiradas, onde as pedras se soltam na terra batida do largo) com o mosaico do Sol, o chafariz do sol dourado, a estátua do Sino, canteiros e bancos; as casas dos moradores (cada uma de um jeito: a de taipa com sapê ao norte, a de enxaimel com telha de barro ao lado da Casa de Cura, a de pedra perto da horta e a de toras perto do Coliseu); a Casa de Cura da Curandeira (branca, telhado verde-água, o coração com a cruz no frontão; dentro, azulejo, leitos e armários de remédios); o Empório do Kenji (fachada com a tabuleta pintada, toldo listrado, vitrines e a placa da moeda) com as barracas de feira; o Laboratório da Cientista (pedra azulada com frisos de cobre, cúpula de vidro, chaminé de fumaça verde e a placa da hélice de DNA; dentro, piso de aço e tanques de cultivo); o Coliseu; a Oficina das Profissões (bancada da Artesã Iolanda, entre a estrada do bosque e o Coliseu); horta com espantalho e o poço; lago com vitórias-régias e um píer; a pedreira de cobre (nordeste) e a clareira dos lenhadores (sudeste, ao lado do Coliseu); caixa do correio. Os aprendizes coletam ali mesmo, no nível 1: peixe no lago, cobre na pedreira, lenha na clareira e plantação na horta. Saídas: bosque (leste), rio (oeste, a ponte), montanha (norte) e ruínas (sul).
- **Bosque Verdejante:** trilha sinuosa, acampamento da Tamsin (barraca e fogueira), acampamento dos lenhadores da Ferrolho (toras, tocos, a máquina), lago, clareira do Rei. Monstros: caninos, felinos, aves e répteis.
- **Rio Cristalino:** o rio corta o mapa com pontes; cais do Mateo com barco; represa da Ferrolho no meio do mapa, segurando o **Lago Cristalino** ao norte (v0.29: um lago grande, com praias, juncos, vitórias-régias, a ilha do salgueiro e uma ilhota de pedra; só se cruza de barco ou com montaria que nada ou voa). A Dama das Águas mora no meio do lago, longe de qualquer margem. Monstros: peixes na água (no canal do rio, ao alcance da margem, e no lago, onde só se chega de barco), aves e répteis nas margens.
- **Pântano Sombrio:** lama, poças, árvores secas e cogumelos; casa da Vovó Ingrid; laboratório do Doutor Mortimer; a leste, a **Lagoa Escura** (v0.29): água parada cheia de troncos mortos, com uma passarela de madeira que sai da estrada do leste até um tablado de lama, ilhotas (uma cheia de ossos) e margens ao norte e ao sul que só se alcançam pela água. Monstros: aberrações, fantasmas, répteis e peixes (na água).
- **Montanha Rochosa:** trilha em zigue-zague entre penhascos, mosteiro, mina da Ferrolho (trilhos, carrinhos e tochas) e cristais. Monstros: aves, répteis, caninos e elementais.
- **Planície Tempestuosa:** campos de capim alto, rancho com cercas e moinho, campo de para-raios da Ferrolho. Monstros: caninos, felinos, aves e elementais elétricos.
- **Cratera Vulcânica:** rios de lava, casa do Ferreiro Olaf e a forja das coleiras (máquinas, bandeiras e tochas). Monstros: elementais, répteis e aberrações de fogo.
- **Ruínas Assombradas:** cemitério, colunas, altares e tochas; acampamento da Farah. Monstros: fantasmas, aberrações, humanoides e felinos.
- **Santuário Celeste:** ilhas sobre as nuvens ligadas por pontes, pátio com a fonte sagrada, o Sino da Alvorada no alto. Monstros: míticos, deuses (raros), humanoides e elementais.
- **Covis dos Bosses Globais** (um chefe em cada, sem monstros soltos): **Toca da Hidra** (poço escuro com ilha e passarela), **Caldeira do Titã** (platô de basalto cercado de lava, com ponte), **Pico da Tormenta** (subida de pedra com para-raios até o topo) e **Véu do Eclipse** (ilha de colunas e estátuas sobre as nuvens).

### Recursos das profissões (v0.20)

Os recursos nascem pelos mapas e combinam com o lugar (`conteudo/recursos.json`): a vila tem plantas, galhos e peixes de nível 1 (bom para começar); o bosque, madeira; o rio, peixes (e água funda para quem nada); o pântano, ervas, algas e madeira; a montanha, minérios e pedras preciosas; a planície, grãos e fibras; o vulcão, metais e a pesca na lava; as ruínas, um pouco de tudo; o santuário e os covis, os níveis mais altos. Os nomes seguem uma escada de materiais do nível 1 ao 10 (Cobre, Estanho, Ferro, Prata, Ouro, Platina, Cobalto, Mithril, Adamantita, Oricalco; Pinho a Sequoia Celeste; Trigo ao Grão Celeste...), e os **lendários** têm nomes próprios ligados à região (Lírio Eterno do Pântano, Pedra do Trovão, Carpa de Lava, Flor Celeste...).

## Regras para escrever falas

- Frases curtas: o balão é pequeno no celular. Cada página tem no máximo umas 3 linhas.
- `{player}` é o nome do personagem e `{npc}` o nome do NPC.
- Os moradores comentam o que está acontecendo: use `if` com o estado dos capítulos (`{ "quest": "cap2_rio", "state": "done" }`).
- Presentes de diálogo saem uma vez só. Recompensa de verdade vai na missão.
- Uma opção que "sai" da conversa (sem `next`) sempre fecha com educação ("Até mais!").
