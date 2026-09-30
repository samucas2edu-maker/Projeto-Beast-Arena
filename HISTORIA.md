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
| 1 | `bosque` | Bosque Verdejante | 1–6 | leste da vila | aberto desde o começo | Guarda-florestal Tamsin | Capataz Dragan | **Rei do Bosque** (canino, terra) |
| 2 | `rio` | Rio Cristalino | 3–8 | oeste da vila | a ponte caiu (Carpinteiro Tomasz conserta) | Mateo, o barqueiro | Engenheira Greta | **Dama das Águas** (peixe, água) |
| 3 | `pantano` | Pântano Sombrio | 5–10 | leste do bosque | névoa venenosa (Tamsin não deixa passar) | Vovó Ingrid, a herbalista | Doutor Mortimer | **Rainha do Lodo** (aberração, terra) |
| 4 | `montanha` | Montanha Rochosa | 7–13 | norte da vila | deslizamento (Guarda Idris) | Monja Mei | Chefe de Mina Gunnar | **Colosso de Pedra** (elemental, terra) |
| 5 | `planicie` | Planície Tempestuosa | 9–15 | oeste do rio | trilha alagada (Mateo) | Rancheira Maeve | Tenente Kaito | **Fúria dos Céus** (ave, elétrico) |
| 6 | `vulcao` | Cratera Vulcânica | 12–19 | norte da montanha | fumaça (Monja Mei) | Ferreiro Olaf | Forjadora Petra | **Senhor das Brasas** (réptil, fogo) |
| 7 | `ruinas` | Ruínas Assombradas | 15–22 | sul da vila | portão lacrado (Vigia Imani) | Arqueóloga Farah | Colecionador Silas | **Rei Espectral** (fantasma) |
| 8 | `santuario` | Santuário Celeste | 20–30 | sul das ruínas | ponte das nuvens apagada | Irmã Seraphine | Barão Aldric | **Guardiã da Alvorada** (deus), a final |

Os níveis são dos monstros selvagens. A equipe do jogador deve chegar ao Soberano de cada capítulo mais ou menos no nível mais alto da faixa.

## Personagens

**Na vila**
- **Guia Elias:** o mentor. Cuida de quem está começando e junta as notícias das regiões. Sabe mais do Sino do que conta no começo: foi aprendiz da antiga Ordem da Alvorada.
- **Curandeira Amara:** cura a equipe de graça. É doce, mas brava quando alguém maltrata monstros.
- **Vendedor Kenji:** vende poções e consumíveis e compra materiais. Piadista e sempre de olho numa promoção.
- **Cientista Nadia:** faz as mutações. Estuda as coleiras, com certa inveja da tecnologia da Ferrolho.
- **Mestra Soraya:** comanda o Coliseu (PvP e ranking).
- **Jardineira Hana** (horta), **Ravi** (sonha com um monstro Mítico), **Carteira Dalia** (correio), **Carpinteiro Tomasz**, **Guarda Idris**, **Vigia Imani**: moradores que dão cor e missões pequenas.

**A rival: Kira.** Treinadora talentosa e orgulhosa, que admira a "tecnologia" da Ferrolho.
- **Rio:** desafia o jogador.
- **Montanha:** usa uma coleira num dos monstros e vê o monstro dela tremer de medo. Tira a coleira e muda de lado.
- **Vulcão:** vira aliada.
- **Ruínas:** aceita uma revanche amigável.
- **Santuário:** está ao lado do jogador no fim.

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
| `cap2_rio` | 2. Águas Paradas | Mateo · docilizar 1 peixe no rio · Kira · Engenheira Greta · Dama das Águas · Mateo · Guia | Fragmento da Onda | Sentinela do Rio |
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

Todo chefe é uma **criatura única**, inteira e feita à mão, sem a biologia de partes dos monstros comuns: o Dragão da Tormenta é um dragão completo, a Dama das Águas é uma serpente marinha completa, que rasteja em S com o corpo todo no chão e o pescoço erguido como uma naja. Cada um tem forma, cores, animações e um **kit de 4 habilidades** próprios (na luta de chefe, na versão de chefe: áreas maiores e efeitos mais longos) e todos lutam no **porte enorme**. Os que andam no chão fazem a arena tremer com as passadas (a Fúria dos Céus e o Dragão da Tormenta voam: batem as asas no ar, com a sombra no chão), e todos entram com apresentação, barra de chefe (com as fases) e aviso na tela quando carregam um golpe. O chefe não pisca a cada golpe que leva: pisca quando recebe um efeito (um controle ou um efeito negativo). Vencido, ele cambaleia com estouros de luz, a tela treme e clareia, desaba com uma nuvem de poeira e uma onda de choque, a fúria sai do corpo em fumaça escura e ele fica deitado, calmo; só então aparece a vitória.

| Chefe | Criatura | Porte | Kit (básica · passiva · especial 1 · especial 2) |
|---|---|---|---|
| Rei do Bosque | lobo ancestral coberto de musgo, com coroa de galhos | Enorme | Garras Musgosas · Pelagem de Musgo · Uivo do Rei · Bote Selvagem |
| Dama das Águas | serpente marinha de véus e barbatanas, com uma pérola na fronte | Enorme | Açoite da Maré · Escamas Perolíferas · Jato Abissal · Maremoto |
| Rainha do Lodo | monte de lama viva de muitos olhos, com coroa de ossos e juncos | Enorme | Cuspe de Lodo · Corpo de Lodo · Miasma Real · Redemoinho de Lama |
| Colosso de Pedra | gigante de rocha curvado sobre os punhos, com um cristal pulsando no peito | Enorme | Punho de Rocha · Couraça Viva · Terremoto · Queda do Colosso |
| Fúria dos Céus | pássaro-trovão de asas abertas e crista de raios | Enorme | Bicada Trovejante · Plumas Estáticas · Rajada de Raios · Mergulho Tempestuoso |
| Senhor das Brasas | salamandra colossal de couro negro rachado de magma | Enorme | Mordida Incandescente · Sangue de Magma · Sopro de Lava · Chuva de Brasas |
| Rei Espectral | rei fantasma de manto em farrapos, coroa flutuante e lanterna de almas | Enorme | Toque Gélido · Forma Espectral · Lamento · Passo Espectral |
| Guardiã da Alvorada | guardiã alada de armadura dourada, com disco de sol, lança e escudo | Enorme | Lança Solar · Presença da Alvorada · Julgamento · Égide da Aurora |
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

Cada prova tem **uma resposta, a função-chave** (em negrito na tabela), e cada raça do mundo tem só algumas: é a natureza dela. Os Peixes vivem de água que cura e acalma, mas não sabem paralisar, proteger nem ferir; as Aves atacam de longe e quebram carapaças, mas não seguram ninguém; os Répteis protegem e paralisam, mas não curam. Assim nenhuma raça sozinha vence todos os chefes, e cada chefe pede uma mistura diferente. Os chefes **resistem a controle fora do golpe carregado**, e o efeito que responde a uma prova só pega neles vindo de quem tem a função-chave (um crítico que sangra, uma reação de elemento que atordoa ou um traço que enfraquece não contam).

| Raça | Funções-chave (o resto são as fraquezas) |
|---|---|
| Peixes | Cura, Cura contínua, Purificação, Enfraquecimento |
| Aves | Tiro, Quebra de defesa, Purificação |
| Répteis | Proteção, Ferimentos, Paralisia |
| Caninos | Ferimentos, Enfraquecimento, Proteção |
| Felinos | Ferimentos, Paralisia, Enfraquecimento |
| Fantasmas | Magia, Tiro, Quebra de defesa, Paralisia |
| Aberrações | Ferimentos, Enfraquecimento, Quebra de defesa |
| Elementais | Magia, Tiro, Proteção |
| Humanoides | Cura, Cura contínua, Tiro |
| Criaturas Míticas | Magia, Cura, Paralisia, Ferimentos |
| Deuses | Cura, Cura contínua, Purificação, Proteção, Magia |

Regras gerais: o dano do golpe carregado e da onda depende do nível do chefe (quem está acima do nível sente menos); chefe recebe metade da cura (um quarto se estiver sangrando ou queimando); luta de chefe não tem Fúria da Arena, e se o tempo acabar o chefe vence. Os números são ajustados com `npm run sim-chefes` (equipes sem plano, planejadas e planejadas com 10 níveis a mais).

**Calibração** (v0.15, chefes únicos e enormes; `npm run sim-chefes`, 60 lutas por caso). *Sem plano*: 3 monstros sorteados da coleção. *Só os iniciais*: os 3 monstros iniciais no nível do chefe (no Boss Global, os dois jogadores com os iniciais). *Planejada*: a melhor equipe da coleção (com os iniciais) para os comportamentos do chefe, ajustada no Laboratório. Soberano com a coleção do capítulo; Boss Global em dupla. Níveis da equipe: 10 abaixo, igual e 10 acima do chefe.

| Chefe | Tipo | Nível | Sem plano (−10 / igual / +10) | Planejada (−10 / igual / +10) | Só os iniciais |
|---|---|---|---|---|---|
| Rei do Bosque | regional | 6 | 2% / 7% / 25% | 63% / 73% / 90% | 65% |
| Dama das Águas | regional | 8 | 0% / 2% / 23% | 67% / 77% / 97% | 0% |
| Rainha do Lodo | regional | 10 | 0% / 0% / 7% | 47% / 77% / 98% | 40% |
| Colosso de Pedra | regional | 13 | 0% / 2% / 2% | 5% / 3% / 43% | 78% |
| Fúria dos Céus | regional | 15 | 3% / 3% / 27% | 60% / 75% / 97% | 45% |
| Senhor das Brasas | regional | 19 | 3% / 8% / 10% | 33% / 62% / 70% | 78% |
| Rei Espectral | regional | 22 | 0% / 0% / 0% | 30% / 73% / 97% | 35% |
| Guardiã da Alvorada | regional | 30 | 7% / 3% / 33% | 43% / 63% / 83% | 72% |
| Hidra do Brejo | global | 18 | 5% / 7% / 15% | 50% / 72% / 98% | 40% |
| Titã de Basalto | global | 25 | 18% / 23% / 35% | 62% / 70% / 80% | 53% |
| Dragão da Tormenta | global | 32 | 13% / 20% / 38% | 57% / 78% / 90% | 23% |
| Arauto do Eclipse | global | 40 | 7% / 3% / 7% | 63% / 73% / 88% | 28% |

Metas: sem plano ~1% / 5% / 15%; planejada ~50% / 75% / 99%; no mesmo nível vale a melhor equipe planejada (a do simulador ou os iniciais). Média dos 12: sem plano 4,8% / 6,5% / 18,5%; planejada 48,3% / 66,3% / 85,9%; a melhor das duas no mesmo nível vence 74,7%. A equipe "planejada" do simulador é uma regra simples e às vezes perde para os próprios iniciais (Colosso, Senhor das Brasas, Guardiã): quem pensa de verdade na equipe vence mais. Contra os Bosses Globais (6 monstros em dupla), equipes sem plano vencem mais que contra os Soberanos, porque 6 monstros sorteados costumam trazer alguma resposta ao comportamento.

**Docilizar um chefe** é bem difícil: só logo depois de vencer, uma tentativa por vitória, e só com a poção especial (Poção Soberana para Soberano, Poção Celeste para Boss Global, as duas vendidas na loja da vila).

### Soberanos (Bosses Regionais)

Solo: o jogador leva até 3 monstros da equipe. Cada jogador enfrenta o **seu** Soberano: sempre a mesma criatura (forma e kit), com os atributos sorteados na faixa da família, só que maior e mais forte. Ele fica guardado até ser vencido (quem perde pode estudar o chefe e voltar preparado); depois da vitória, o próximo é outro, e ele leva 10 minutos para voltar. Docilizado, fica 10% melhor que um monstro comum.

| Soberano | Região | Família | Comportamento | Onde fica |
|---|---|---|---|---|
| Rei do Bosque | bosque | canino, terra | Uivo Ancestral (golpe carregado) + Bote Selvagem (caçada) | clareira do Rei, ao norte |
| Dama das Águas | rio | peixe, água | Águas Curativas (regeneração) + Escamas Cortantes (espinhos) | lago acima da represa |
| Rainha do Lodo | pântano | aberração, terra | Gás do Lodo (onda) + Miasma (sem cura) | coração do lodaçal |
| Colosso de Pedra | montanha | elemental, terra | Couraça de Pedra (carapaça) + Lascas de Pedra (espinhos) + Ira da Montanha (fúria) | fundo da mina |
| Fúria dos Céus | planície | ave, elétrico | Tempestade Crescente (fúria) + Corpo de Tempestade (forma etérea) | olho da tempestade |
| Senhor das Brasas | vulcão | réptil, fogo | Erupção (golpe carregado) + Couro em Brasa (espinhos) | borda da cratera |
| Rei Espectral | ruínas | fantasma, água | Lamento (onda rápida) + Forma Espectral (forma etérea) + Lamento Mudo (silêncio) | salão do eco |
| Guardiã da Alvorada | santuário | deus, fogo | Égide da Alvorada (carapaça) + Égide Radiante (espinhos) + Sentença (caçada) → Julgamento (golpe carregado) + Sentença → Luz Ardente (onda) + Chama Purificadora (sem cura) | diante do Sino |

Os aliados de cada capítulo dão a dica do comportamento (Tamsin, Mateo, Vovó Ingrid, Monja Mei, Maeve, Olaf, Farah e Seraphine).

### Bosses Globais (covis)

Criaturas **únicas**, feitas à mão (forma, kit e traços fixos), cada uma no seu covil (um chefe por área). Só em grupo, de 2 a 6 jogadores: são 6 monstros no total (dupla 3+3, trio 2+2+2, com mais gente 1 ou 2 de cada). Um grupo por vez; vencido, o chefe some e volta depois de 10 a 20 minutos. Combinam 2 ou 3 comportamentos, às vezes trocando por fase. Docilizado, fica uns 20% acima da média da família e é único: cada jogador tem no máximo um, que não pode ser trocado nem sofrer mutação.

| Chefe | Covil (entrada) | Nível | Comportamentos | Abre quando |
|---|---|---|---|---|
| Hidra do Brejo | Toca da Hidra (sul do pântano) | 18 | Cabeças que Renascem (regeneração) + Bafo do Brejo (onda) + Bote das Cabeças (caçada) | capítulo 5 concluído |
| Titã de Basalto | Caldeira do Titã (leste do vulcão) | 25 | Pele de Basalto (carapaça) + Terremoto (golpe carregado) + Colosso Imparável (imparável: o Terremoto não se interrompe) | capítulo 7 concluído |
| Dragão da Tormenta | Pico da Tormenta (norte da planície) | 32 | Relâmpago Supremo (golpe carregado, 2 controles) + Tormenta (fúria) + Trovão Ensurdecedor (silêncio) | história concluída |
| Arauto do Eclipse | Véu do Eclipse (leste do santuário) | 40 | Véu (carapaça) + Penumbra (sem cura) + Sombra (onda) → Eclipse Total (golpe carregado) + Corpo de Sombra (forma etérea) → Fúria do Eclipse + Devorar (caçada) | história concluída e Dragão vencido |

## Mapas: o que cada um tem

- **Vila Alvorada** (segura): praça com o poço e a estátua do Sino; casa do Guia; clínica da Curandeira; loja com barracas de feira; laboratório da Cientista; o Coliseu; horta com espantalho; lago com vitórias-régias; caixa do correio. Saídas: bosque (leste), rio (oeste, a ponte), montanha (norte) e ruínas (sul).
- **Bosque Verdejante:** trilha sinuosa, acampamento da Tamsin (barraca e fogueira), acampamento dos lenhadores da Ferrolho (toras, tocos, a máquina), lago, clareira do Rei. Monstros: caninos, felinos, aves e répteis.
- **Rio Cristalino:** o rio corta o mapa com pontes; cais do Mateo com barco; represa da Ferrolho ao norte; bancos de areia e juncos. Monstros: peixes na margem, aves e répteis.
- **Pântano Sombrio:** lama, poças, árvores secas e cogumelos; casa da Vovó Ingrid; laboratório do Doutor Mortimer. Monstros: aberrações, fantasmas, répteis e peixes.
- **Montanha Rochosa:** trilha em zigue-zague entre penhascos, mosteiro, mina da Ferrolho (trilhos, carrinhos e tochas) e cristais. Monstros: aves, répteis, caninos e elementais.
- **Planície Tempestuosa:** campos de capim alto, rancho com cercas e moinho, campo de para-raios da Ferrolho. Monstros: caninos, felinos, aves e elementais elétricos.
- **Cratera Vulcânica:** rios de lava, casa do Ferreiro Olaf e a forja das coleiras (máquinas, bandeiras e tochas). Monstros: elementais, répteis e aberrações de fogo.
- **Ruínas Assombradas:** cemitério, colunas, altares e tochas; acampamento da Farah. Monstros: fantasmas, aberrações, humanoides e felinos.
- **Santuário Celeste:** ilhas sobre as nuvens ligadas por pontes, pátio com a fonte sagrada, o Sino da Alvorada no alto. Monstros: míticos, deuses (raros), humanoides e elementais.
- **Covis dos Bosses Globais** (um chefe em cada, sem monstros soltos): **Toca da Hidra** (poço escuro com ilha e passarela), **Caldeira do Titã** (platô de basalto cercado de lava, com ponte), **Pico da Tormenta** (subida de pedra com para-raios até o topo) e **Véu do Eclipse** (ilha de colunas e estátuas sobre as nuvens).

## Regras para escrever falas

- Frases curtas: o balão é pequeno no celular. Cada página tem no máximo umas 3 linhas.
- `{player}` é o nome do personagem e `{npc}` o nome do NPC.
- Os moradores comentam o que está acontecendo: use `if` com o estado dos capítulos (`{ "quest": "cap2_rio", "state": "done" }`).
- Presentes de diálogo saem uma vez só. Recompensa de verdade vai na missão.
- Uma opção que "sai" da conversa (sem `next`) sempre fecha com educação ("Até mais!").
