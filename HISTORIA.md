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

**A segunda parte: a Canção Verdadeira (capítulos 9 a 13, v0.32).** Com o Sino tocando de novo, um eco estranho volta do oeste: a canção do Sino de trás para frente. A ponte de nuvens do oeste do Santuário desce sozinha até a **Colina Nevada**, onde o **Mestre Halvard**, o último astrônomo da Ordem da Alvorada, conta a lenda que ninguém conta mais. Há mil anos, além do Paraíso, vivia **A Verdade**: um olho imenso, cercado de anéis que giram, que via cada coisa como ela é. Ver a verdade toda de uma vez enlouquecia pessoas e monstros, e a Ordem fez um pacto: A Verdade fecharia o olho e dormiria no **Vazio**; em troca, deu à Ordem uma lasca de um dos anéis, e com ela a Ordem forjou o Sino. A canção do Sino é a voz da Verdade dormindo, e é por isso que ela acalma os monstros.

O **Doutor Mortimer**, o agente da Ferrolho do pântano, fugiu quando a companhia caiu e quer acordar A Verdade para "ler" a vontade de cada monstro como uma receita e reescrevê-la: obediência perfeita, sem coleira, sem poção, sem medo. A trilha dele leva o jogador pela Colina Nevada (o observatório da Ordem e o Tigre da Nevasca), pelo **Laboratório Destruído** (onde a Quimera Ômega, feita com um pouco de cada Soberano, escapou e envenenou o ar), pelo **Núcleo da Terra** (onde a perfuratriz contratada pelo Mortimer acordou a Tartaruga-Mundo e de onde a Coluna de Luz sobe ao céu), pelo **Paraíso** (onde a Baleia Celeste canta para A Verdade continuar dormindo e a máquina do Mortimer desafinou o canto) e pelo **Vazio**, onde a máquina termina a canção ao contrário e A Verdade acorda. O primeiro olhar dela é para o Mortimer, que vê tudo o que é: um menino com medo de monstros que cresceu achando que controlar era o mesmo que não ter medo. Olhando para tudo ao mesmo tempo, A Verdade enlouquece, e só um grupo de treinadores a acalma. Antes de fechar o olho, ela mostra ao vale o que viu: monstros e pessoas sempre se entenderam, e quem inventou as coleiras foi o medo. O Sino passa a cantar inteiro, sem eco, e o Mortimer se redime (desmonta a máquina, devolve o Mapa Estelar ao Halvard e vai ajudar a Doutora Yara a transformar o laboratório numa casa de cura).

**Depois da história:**
- os Soberanos se acalmam, mas continuam sendo os monstros mais fortes de cada região, e voltam de tempos em tempos, cada vez de um jeito (Bosses Regionais, enfrentados sozinho; 11 desde a v0.32, com o Tigre, a Quimera e a Tartaruga das terras novas);
- quatro criaturas únicas acordam em covis escondidos, fortes demais para um treinador só (Bosses Globais, só em grupo), e a Baleia Celeste e A Verdade voltam de tempos em tempos no Paraíso e no Vazio;
- o fundo do Vazio (o abismo, níveis 91 a 100) guarda os monstros mais fortes que já existiram: é lá que a equipe sobe até o nível 100;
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
| 8 | `santuario` | Santuário Celeste | 44–50 | sul das ruínas | ponte das nuvens apagada | Irmã Seraphine | Barão Aldric | **Guardiã da Alvorada** (deus) |
| 9 | `colina` | Colina Nevada | 51–58 | oeste do santuário (ponte de nuvens) | a ponte só desce quando o Sino volta a tocar (capítulo 8) | Guia das Neves Astrid, Mestre Halvard | — (os rastros do Mortimer) | **Tigre da Nevasca** (felino, água) |
| 10 | `laboratorio_destruido` | Laboratório Destruído | 59–66 | norte da colina | nevasca na passagem (Astrid) | Doutora Yara, Guarda Bram | Vigia Oksana (a serviço do Mortimer) | **Quimera Ômega** (aberração, elétrico) |
| 11 | `nucleo` | Núcleo da Terra | 67–74 | elevador do laboratório | elevador sem energia (Yara) | Mineira Zola | Capataz Krell (contratado pelo Mortimer) | **Tartaruga-Mundo** (réptil, fogo) |
| 12 | `paraiso` | O Paraíso | 75–82 | Coluna de Luz (sul do núcleo) | a Coluna ainda fraca (Zola) | Oráculo Nayeli, Guardião Ilan, Guia Elias | — (a máquina do Mortimer) | **Baleia Celeste** (deus, água): Boss Global, em grupo |
| 13 | `vazio` | O Vazio | 83–100 | borda do Paraíso | só a canção da Baleia abre (Nayeli) | Guia Elias, Kira | Doutor Mortimer | **A Verdade** (mítica, elétrico): Boss Global, em grupo, a final |

Os níveis são dos monstros selvagens. Desde a v0.23 as regiões são uma **escada**: cada uma começa no nível em que a anterior termina, as áreas da entrada ficam no nível de quem chega e as do fundo, de 4 a 6 níveis acima; o Soberano fica no topo da faixa (7, 13, 19, 25, 31, 37, 43 e 50) e a equipe do jogador chega a ele mais ou menos nesse nível. Desde a v0.24 a experiência depende da diferença de nível (inimigo 5 ou mais níveis abaixo do monstro mais fraco da luta não dá experiência; mais de 5 acima, −10% por nível).

Desde a v0.32 a escada vai **até o 100**: Colina Nevada 51–58, Laboratório Destruído 59–66, Núcleo da Terra 67–74, O Paraíso 75–82 e O Vazio 83–100 (a margem, 83–90, é a da história; o abismo, 91–100, é o de depois dela, onde a equipe sobe até o 100). Os Soberanos novos ficam no topo da faixa (58, 66 e 74) e os dois Bosses Globais da história ficam acima do Paraíso: a Baleia Celeste (84) e A Verdade (90), os dois em grupo. A história leva do 1 a perto do 88 em ~37 h de jogo de graça (~21 h pagando o Passe e a assinatura), o dobro de antes; levar uma equipe do 1 ao 100 continua levando ~70 h de graça e ~37 h pagando (`npm run sim-ritmo`).

## Personagens

**Na vila**
- **Guia Elias:** o mentor. Cuida de quem está começando e junta as notícias das regiões. Sabe mais do Sino do que conta no começo: foi aprendiz da antiga Ordem da Alvorada.
- **Curandeira Amara:** cura a equipe de graça. É doce, mas brava quando alguém maltrata monstros.
- **Vendedor Kenji:** vende poções e consumíveis e compra materiais. Piadista e sempre de olho numa promoção.
- **Cientista Nadia:** faz as mutações e ensina cada treinador novo a usar o DNA (a lição do Laboratório, v0.44). Estuda as coleiras, com certa inveja da tecnologia da Ferrolho.
- **Capitã Marisol** (v0.37): a barqueira do píer do lago. Leva grupos de treinadores à Ilha dos Desafios, mas nunca um sozinho ("ninguém enfrenta aquilo sozinho!"). Fala alto, ri mais alto ainda e conhece o mar como ninguém.
- **Mestra Soraya:** comanda o Coliseu (PvP e ranking).
- **Artesã Iolanda:** cuida da Oficina das Profissões, a bancada ao ar livre perto da estrada do bosque. Sabe um pouco de cada ofício e acha que todo treinador deveria aprender pelo menos um ("ou onze"). Vende as ferramentas de começo e as receitas comuns; as receitas raras, diz ela, "o vale guarda para quem anda por ele" (caem de monstros e chefes).
- **Jardineira Hana** (horta), **Ravi** (sonha com um monstro Mítico), **Carteira Dalia** (correio), **Carpinteiro Tomasz**, **Guarda Idris**, **Vigia Imani**: moradores que dão cor e missões pequenas.

**A rival: Kira.** Treinadora talentosa e orgulhosa, que admira a "tecnologia" da Ferrolho.
- **Rio:** desafia o jogador.
- **Montanha:** usa uma coleira num dos monstros e vê o monstro dela tremer de medo. Tira a coleira e muda de lado.
- **Vulcão:** vira aliada.
- **Ruínas:** aceita uma revanche amigável.
- **Santuário:** está ao lado do jogador no fim.

**Artesã Iolanda e o tutorial das profissões (v0.29):** quem quer aprender um ofício, ela ensina construindo uma coisa de verdade: um Barco de Madeira. Dá um machado, uma picareta e a receita do casco; o jogador corta galhos na clareira das toras, tira minério na pedreira, aprende a receita, faz o casco na bancada e entrega a ela, que termina o barco ("um banco, dois remos, uma demão de piche"). O Mateo manda os treinadores até ela logo que chegam ao rio (desde a v0.44; antes, só quando a Dama das Águas acordava): com a represa, os peixes ficaram presos longe da margem e o barco dele encalhou na areia.

**Aliados das regiões:** Guarda-florestal Tamsin (bosque), Mateo (rio), Vovó Ingrid (pântano), Monja Mei (montanha), Rancheira Maeve (planície), Ferreiro Olaf (vulcão), Arqueóloga Farah (ruínas) e Irmã Seraphine (santuário). Espíritos dos antigos guardiões aparecem nas ruínas.

**A Companhia Ferrolho:**
- **Barão Aldric:** o dono. Acredita em "progresso a qualquer custo". No fim, reconhece o erro e promete replantar o que derrubou.
- **Agentes:** Capataz Dragan (lenhadores), Engenheira Greta (represa), Doutor Mortimer (experiências), Chefe de Mina Gunnar (mina de cristais), Tenente Kaito (para-raios), Forjadora Petra (a forja das coleiras) e Colecionador Silas (ladrão de relíquias).
- **Operários da Ferrolho:** treinadores comuns, com falas de quem só está cumprindo ordens.

**Na segunda parte (capítulos 9 a 13, v0.32):**
- **Guia das Neves Astrid** (Colina Nevada): recebe quem desce a ponte de nuvens, pede que o jogador mostre aos monstros da colina que é de confiança e abre a passagem do norte quando o Tigre se acalma.
- **Mestre Halvard** (observatório da Ordem, na Colina Nevada): o último astrônomo da Ordem da Alvorada. Conta a lenda da Verdade e do pacto, dá a dica do Tigre ("a couraça conta golpes, não força") e manda o jogador atrás do Mortimer. Toda noite conta as estrelas do Paraíso no telescópio.
- **Guarda Bram** e **Doutora Yara** (Laboratório Destruído): o Bram guarda o portão e só deixa entrar quem aguenta o ar de lá dentro; a Yara foi assistente do Mortimer, se arrepende de cada dia, faz um antídoto com Olhos Estranhos e explica a Quimera (purificar o veneno, alcançar quem foge). No fim, quer transformar o laboratório numa casa de cura.
- **Vigia Oksana** (Laboratório Destruído): ainda guarda o elevador ao norte com as ordens do Mortimer.
- **Mineira Zola** e **Capataz Krell** (Núcleo da Terra): a Zola mora lá embaixo desde sempre (e deve um café à Yara); o Krell foi pago para furar até a Coluna de Luz ("furar é comigo, parar não é comigo"), conta que a perfuratriz acordou a Tartaruga-Mundo e, desligada a máquina, passa a furar poços de água para a Zola.
- **Oráculo Nayeli** e **Guardião Ilan** (O Paraíso): a Nayeli viu o jogador chegar em sonho, explica a Baleia Celeste e os ecos dos guardiões e pede que ele docilize um monstro do Paraíso; o Ilan protege a Baleia e só deixa chegar perto quem o vence.
- **Guia Elias** sobe junto no fim: espera o jogador no Paraíso (perto da Coluna de Luz) e na entrada do Vazio, e volta à praça da vila para o epílogo (enquanto isso, a praça fica sem ele).
- **Kira** acompanha a segunda parte inteira: pede um treino no lago congelado da Colina, espera na Coluna de Luz e está na margem do Vazio no fim.
- **Doutor Mortimer** volta como o vilão da segunda parte: enfrenta o jogador diante do olho, no Vazio, vê A Verdade acordar e se redime.

## Capítulos (missões principais)

Cada capítulo é uma missão `main` com etapas em ordem (`conteudo/missoes.json`). O último passo é sempre levar o fragmento ao Guia Elias. Na mesma conversa, o Guia já oferece o capítulo seguinte. O fragmento é item de história (não vende, não troca).

| id | Capítulo | Etapas (resumo) | Fragmento | Título |
|---|---|---|---|---|
| `boas_vindas` | Prólogo: Bem-vindo à Vila Alvorada | falar com o Guia | — | — |
| `primeiros_passos` | Prólogo: Primeiros passos | Curandeira Amara · comprar uma poção no Empório do Kenji · vencer 2 selvagens no bosque · docilizar 1 (a Poção do Aprendiz) · a lição do Laboratório com a Cientista Nadia · voltar ao Guia | — | — |
| `lab_tutorial` | Laboratório: o primeiro DNA (tutorial do Laboratório, v0.44) | a Nadia dá 80 de DNA · trocar a habilidade de uma parte · subir uma parte para 2 estrelas · trancar um traço · contar a ela | — | — (o prêmio é um Tônico) |
| `cap1_bosque` | 1. O Bosque Inquieto | Tamsin · vencer 3 selvagens · Operário · Capataz Dragan · Rei do Bosque · Tamsin · Guia | Fragmento da Folha | Guarda do Bosque |
| `oficina_barco` | Ofícios: O Barco de Madeira (tutorial das profissões, v0.29) | Artesã Iolanda dá machado, picareta e a receita · 2 Galhos de Pinho · 1 Minério de Cobre · aprender a receita · fabricar o Casco de Barco na bancada · entregar o casco | — | — (o prêmio é o Barco de Madeira) |
| `cap2_rio` | 2. Águas Paradas | Mateo · fazer o Barco de Madeira com a Iolanda (desde a v0.44, logo no começo: os peixes ficaram presos longe da margem e o barco do Mateo encalhou) · de barco, docilizar 1 peixe no rio · Kira · Engenheira Greta · Dama das Águas, de barco, no meio do lago · Mateo · Guia | Fragmento da Onda | Sentinela do Rio |
| `cap3_pantano` | 3. A Névoa Verde | Vovó Ingrid · juntar 3 Ectoplasmas · Assistente · Doutor Mortimer · Rainha do Lodo · Vovó Ingrid · Guia | Fragmento da Névoa | Alquimista do Pântano |
| `cap4_montanha` | 4. O Coração da Montanha | Monja Mei · vencer 4 selvagens na montanha · Kira · Gunnar · Colosso de Pedra · Monja · Guia | Fragmento da Rocha | Pilar da Montanha |
| `cap5_planicie` | 5. Tempestade Presa | Maeve · docilizar 1 monstro na planície · vencer 3 monstros elétricos · Tenente Kaito · Fúria dos Céus · Maeve · Guia | Fragmento do Trovão | Raio da Planície |
| `cap6_vulcao` | 6. A Forja das Coleiras | Kira · Ferreiro Olaf · vencer 4 selvagens na cratera · Forjadora Petra · Senhor das Brasas · Olaf · Guia | Fragmento da Chama | Chama da Cratera |
| `cap7_ruinas` | 7. Ecos da Ordem | Farah · juntar 3 Páginas da Canção (com os espíritos) · Colecionador Silas · Rei Espectral · Farah · Guia | Fragmento do Eco | Eco das Ruínas |
| `cap8_santuario` | 8. O Sino da Alvorada | Irmã Seraphine · Sentinela da Ferrolho · Barão Aldric · falar com Aldric · Guardiã da Alvorada · entregar os 8 fragmentos a Seraphine · Guia | Fragmento do Céu (com Aldric) | Luz da Alvorada |
| `cap9_colina` | 9. A Canção Invertida | Astrid · vencer 4 selvagens na colina · treino com a Kira no lago congelado · Mestre Halvard (a lenda) · Tigre da Nevasca · Halvard | — | Estrela da Colina |
| `cap10_laboratorio` | 10. O Laboratório Destruído | Guarda Bram · Doutora Yara · juntar 3 Olhos Estranhos · Yara · Vigia Oksana · Quimera Ômega · Yara | — | Antídoto Ômega |
| `cap11_nucleo` | 11. O Coração do Mundo | Mineira Zola · acalmar 3 elementais · Capataz Krell · falar com o Krell · Tartaruga-Mundo · Kira na Coluna de Luz | — | Coração do Mundo |
| `cap12_paraiso` | 12. O Canto da Baleia | Guia Elias no Paraíso · Oráculo Nayeli · docilizar 1 monstro do Paraíso · Guardião Ilan · Baleia Celeste (em grupo) · Nayeli · Elias | — | Voz do Paraíso |
| `cap13_vazio` | 13. A Verdade | Elias no Vazio · Kira · vencer 5 monstros do Vazio · Doutor Mortimer · falar com o Mortimer · A Verdade (em grupo) · Mortimer · Elias · voltar à vila (epílogo com o Guia) | — | Testemunha da Verdade |

Os títulos são palavras que servem para qualquer pessoa ("a guarda", "o guarda"), para ninguém precisar escolher gênero.

Na segunda parte o capítulo seguinte é oferecido por quem fecha o anterior: o Guia oferece o 9, o Halvard o 10, a Yara o 11, a Kira (na Coluna de Luz) o 12 e o Elias (no Paraíso) o 13. Os capítulos 12 e 13 terminam em Bosses Globais: são os primeiros chefes da história enfrentados em grupo (de 2 a 6 treinadores). Enquanto o Guia Elias está no Paraíso e no Vazio (do começo do capítulo 12 até a última etapa do 13), ele não aparece na praça da vila.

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
| Depois da história | Caçada aos Soberanos (diária, v0.33) | todo dia um chefe do vale no nível 90, o mesmo para todos (v0.35), cada um sozinho; na aba Eventos (ver abaixo, em Chefes) |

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
| Tigre da Nevasca | tigre-dentes-de-sabre colossal, de pelagem de neve listrada, com cristais de gelo nas costas e hálito de geada | Enorme | Presas de Gelo · Pelagem Ártica · Rugido Glacial · Bote da Nevasca |
| Quimera Ômega | experimento de laboratório: leão, bode e serpente remendados com tubos, tanques de líquido mutagênico que brilha e uma coleira | Enorme | Cuspe Corrosivo · Sangue Mutagênico · Nuvem Tóxica · Salto de Fuga |
| Tartaruga-Mundo | tartaruga colossal com uma montanha em brasa no casco, cristais, rios de lava e a fumaça saindo do vulcão | Enorme | Mordida Tectônica · Casco-Montanha · Tremor do Núcleo · Erupção do Casco |
| Baleia Celeste | baleia do céu que nada no ar, com constelações na pele, barbatanas douradas e um halo | Enorme | Nota Celeste · Pele Estrelada · Maré Celeste · Bênção das Estrelas |
| A Verdade | um olho gigante que flutua no centro de quatro anéis que giram, cada um no seu sentido e na sua velocidade, longe do olho | Enorme | Lampejo da Verdade · Anéis da Verdade · Revelação · Fragmentos da Verdade |

**Os anéis da Verdade** (v0.32) não fazem parte do corpo: são desenhados por cima do olho, a cada quadro, pelo tempo (`overlay` no registro do modelo, `js/models/bosses.js`), em duas camadas (a metade de trás de cada anel atrás do olho e a da frente na frente). Por isso não mudam de rumo quando ela vira de lado ou de costas: só o olho vira, e os anéis continuam girando. Cada anel tem o seu eixo, o seu sentido e a sua velocidade, e o menor fica a uma distância do olho: nenhum encosta nele. Ela flutua alto o bastante para os anéis não tocarem o chão; no nocaute os anéis caem junto e se apagam.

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
| Miasma (`noheal`) | de tempos em tempos a cura da equipe cai muito por alguns segundos | **Purificação**: o Purificar e a Chuva Curativa tiram (a Canção Serena não purifica desde a v0.42) |
| Silêncio (`silence`) | de tempos em tempos a equipe fica sem especiais | **Cura contínua**: cura no ataque básico ou na passiva (Pulso Vital, Aura Curativa) |
| Imparável (`unstoppable`) | nem o golpe carregado se interrompe com controle | **Proteção**: escudos, Proteger e Casulo seguram o golpe |
| Caçada (`hunt`) | salta no monstro com menos vida (quase nunca o tanque) e o golpeia com força (Provocar não segura) | **Proteção**: Proteger, Troca de Lugar, Casulo e escudos (quem esquiva escapa) |
| Couraça de golpes (`hitshield`, v0.32) | ergue uma couraça que segura todo o dano e só quebra com um número de golpes em poucos segundos (conta os acertos, não o dano; danos ao longo do tempo e reflexos não contam); se não quebrar, a Nevasca Absoluta tira 99% da vida de cada um (atravessa escudos); quebrada, ele fica atordoado um instante | **Golpes rápidos**: ataques muito rápidos ou que acertam várias vezes, e Acelerar a equipe |
| Ar tóxico (`toxic`, v0.32) | a arena envenena sem parar: a cada poucos segundos cada um ganha uma dose de Intoxicado (uma fração da vida por segundo por dose); as doses acumulam e nunca acabam sozinhas | **Purificação**: zera as doses (Purificar, Chuva Curativa) |
| Fuga (`flee`, v0.32) | foge o tempo todo, mais rápido que a maioria, para o canto mais longe de todos, e só bate em quem chega perto | **Velocidade**: investidas, saltos, Acelerar e deixar Lento (e dano alto, para derrubá-lo antes do veneno) |
| Golpe em cadeia (`crush`, v0.32) | conjura um golpe altíssimo num alvo só (mira o de menos vida); se derrubar, golpeia de novo na hora o próximo | **Provocação**: Provocar (e quem chama a atenção: Guardião, Presença Imponente) leva o golpe para um tanque de muita vida |
| Canto dos Ecos (`summon`, v0.32) | o chefe tem muita vida e pouco dano, mas chama a versão fraca de outro chefe para lutar com ele (um eco de cada vez, com os comportamentos dele; some quando quem chamou cai) | as provas de quem vier: uma equipe que responde a muitas provas |
| Verdade Caótica (`chaos`, v0.32) | a cada conjuração sorteia o dano dela (de muito pouco a mais que o dobro; o número aparece na hora) e, quanto menos vida ela tem, maior a chance de um dano imenso; de tempos em tempos rompe a equipe toda | **Proteção**: contra ela cada escudo segura o triplo, e quem tem escudo o ergue quando ela anuncia um golpe forte; equipes cheias de escudos aguentam o caos |

As cinco provas da v0.32 foram pedidas pelo dono do jogo, uma para cada chefe do 51 ao 100, cada uma mais épica que a anterior: a Couraça de Gelo pede dano rápido em vez de dano forte, o ar tóxico e a fuga pedem velocidade e dano antes que o veneno vença, o golpe em cadeia pede um tanque que provoque, o Canto dos Ecos traz de volta os outros chefes (a equipe tem que responder a muitas provas) e o caos da Verdade pede escudos. Três funções-chave novas respondem a elas: **Golpes rápidos** (`rajada`: Garras Velozes, Bicada, Rajada de Golpes, Tempestade de Penas, Chuva de Espinhos, Espinhos de Ouriço, Ritmo de Caça, Grito de Guerra e Vento a Favor), **Velocidade** (`velocidade`: Investida, Voo Rasante, Mergulho, Salto Esmagador, Passo Sombrio, Bote Preciso, Rajada de Asas, Correntes de Ar, Agilidade, Ritmo de Caça, Grito de Guerra, Vento a Favor e o Toque Gélido, que deixa Lento) e **Provocação** (`provocacao`: Provocar, Presença Imponente e Guardião); a Purificação passou a responder também ao ar tóxico e a Proteção ao caos.

Cada chefe junta **provas diferentes**, e cada prova quebra uma parte da equipe "de sempre" (tanque que provoca, suporte que só cura, dano corpo a corpo, controles): contra os Espinhos o dano corpo a corpo se volta contra quem bate, contra a Forma Etérea o dano físico some, o Miasma tira a força de quem só cura, o Imparável ignora os controles e a Caçada passa por cima do tanque e cai em quem é frágil. Assim a equipe montada para um chefe perde muito para outro, e planejar vale mais que subir de nível.

Cada prova tem **uma resposta, a função-chave** (em negrito na tabela), e cada raça do mundo traz só algumas: é a natureza dela. Desde a v0.18 cada raça tem uma **função primária e uma secundária**, e as funções-chave saem das habilidades que a biologia dela dá. Os Peixes enfraquecem, purificam e envenenam com Toxina, mas quase não curam; as Aves atiram e quebram carapaças, mas não seguram ninguém; os Répteis paralisam e envenenam, mas não curam nem protegem; só os Deuses e os Humanoides curam de verdade. Assim nenhuma raça sozinha vence todos os chefes, e cada chefe pede uma mistura diferente. Os chefes **resistem a controle fora do golpe carregado**; o efeito que responde a uma prova pega neles vindo de **qualquer** monstro (até a v0.17, só de quem levava a função-chave).

| Raça | Funções (primária · secundária) | Funções-chave (o resto são as fraquezas) |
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

**Medição da v0.32** (os cinco chefes do 51 ao 100, com as provas pedidas pelo dono do jogo; `npm run sim-chefes`, 30 lutas por caso; Bosses Globais em dupla):

| Chefe | Tipo | Nível | Sem plano (−10 / igual / +10) | Planejada (−10 / igual / +10) | Só os iniciais |
|---|---|---|---|---|---|
| Tigre da Nevasca | regional | 58 | 0% / 17% / 70% | 47% / 73% / 87% | 43% |
| Quimera Ômega | regional | 66 | 3% / 20% / 97% | 17% / 80% / 100% | 30% |
| Tartaruga-Mundo | regional | 74 | 0% / 0% / 23% | 0% / 70% / 100% | 77% |
| Baleia Celeste | global | 84 | 0% / 20% / 93% | 0% / 70% / 100% | 70% |
| A Verdade | global | 90 | 0% / 20% / 87% | 0% / 73% / 100% | 57% |

Média dos 5: sem plano 0,6% / 15,4% / 74%; planejada 12,8% / 73,2% / 97,4%; só os iniciais 55,4%. No mesmo nível a equipe planejada fica perto da meta (~75%) em todos. Sem a função-chave, a Tartaruga-Mundo não perdoa (sem plano, 0% no mesmo nível: o golpe em cadeia derruba um atrás do outro). Os iniciais vão bem contra os chefes novos porque respondem às provas novas: o Pedregulho provoca (a Tartaruga) e as Escamas Reativas dele erguem escudo a cada golpe recebido (o triplo contra A Verdade), a Faísca investe (Velocidade) e a Nascente cura. A Verdade foi refeita depois da primeira medição: com os escudos valendo o mesmo de sempre, a equipe sem escudo vencia 41% e a cheia de escudos 67% (o sorteio decidia mais que o plano); agora cada escudo segura o triplo contra ela, a IA ergue escudos quando ela anuncia um golpe forte e o golpe imenso tem o tamanho que um escudo segura, e ela ficou mais forte (vida 14, dano 0,65): as equipes planejadas, com 2 ou 3 monstros de escudo, vencem ~73% e as sorteadas, com nenhum ou um, ~20%.

**Medição da v0.42** (curas mais caras e cada uma com o seu papel: a Canção Serena não purifica mais e o Purificar é novo; `npm run sim-chefes`, a mesma rodada no código da v0.41 e no da v0.42). As curas mais fracas deixaram três chefes da segunda parte mais difíceis para a equipe planejada no mesmo nível, e eles foram recalibrados para voltar ao que eram (vida e dano em `bosses.json`); a Dama das Águas (81% → 73%) e a Rainha do Lodo (44% → 40%, já abaixo da meta antes; 80 lutas por caso) ficaram dentro da margem e não mudaram:

| Chefe | Planejada no mesmo nível: v0.41 → v0.42 | Vida e dano | Depois de recalibrar (−10 / igual / +10) | Sem plano (−10 / igual / +10) | Só os iniciais |
|---|---|---|---|---|---|
| Quimera Ômega | 80% → 68% (60 lutas) | 5 / 1 → 4,7 / 0,97 | 8% / 74% / 100% | 2% / 18% / 96% | 36% |
| Tartaruga-Mundo | 67% → 55% (60 lutas) | 9,5 / 0,9 → 8,6 / 0,83 | 0% / 66% / 100% | 0% / 0% / 32% | 74% |
| Baleia Celeste | 68% → 38% (40 lutas) | 16 / 0,7 → 12,5 / 0,58 | 2% / 62% / 100% (73% noutra rodada de 40) | 0% / 34% / 94% | 56% |

Depois de recalibrar: 50 lutas por caso. A Baleia sem plano ficou mais fácil (de ~18% para ~34% no mesmo nível): as equipes sem plano curam pouco e sentiram menos as curas novas do que a planejada, que vive delas contra o Canto dos Ecos. Os bandos também mudaram na v0.42 (mais difíceis: ~25% sem plano e ~60% planejada no mesmo nível; `npm run sim-estrategia`), mas nenhum chefe usa as regras de bando.

**Medição da v0.43** (traços: 1 natural e 2 de batalha; **sem recalibrar**; `npm run sim-chefes`, 40 lutas por caso, a mesma rodada no código da v0.41 e no da v0.43, que soma as mudanças da v0.42 e da v0.43). O segundo traço de personalidade, que valia a metade, saiu de todos os monstros, também dos chefes (o jeito de lutar deles, `traitAi`, só usa o traço natural), e o simulador monta equipes novas, sem traços de batalha (que só vêm lutando): mede o pior caso para o jogador. A planejada no mesmo nível ficou em média uns 2 pontos abaixo (73% → 71% nos 15 medidos nas duas versões), dentro da variação de uma rodada para outra (uns 8 pontos com 40 lutas), e nenhum chefe saiu da faixa em que já estava; o Rei Espectral (63% → 53%) continua acima do que foi medido na v0.23 (43%). Medidos de novo na mesma rodada no código da v0.42 e no da v0.43, só com a mudança dos traços: a Dama das Águas, 73% → 78% (40 lutas); o Rei Espectral, 55% → 53%; e a Quimera Ômega, a que mais caiu na tabela, 78% → 71% (100 lutas), perto da meta. Os iniciais também mudam um pouco, porque os chefes perderam o segundo traço (na Dama, 30% → 23% na mesma rodada). Na prática, quem chega a um chefe já aprendeu traços de batalha (o Veterano dá +6% de vida e +3% de Defesa; o Matador de Gigantes, +10% de dano em chefes), que mais do que devolvem esses 2 pontos:

| Chefe | Planejada no mesmo nível (v0.41 → v0.43) | Sem plano no mesmo nível | Só os iniciais |
|---|---|---|---|
| Rei do Bosque | 80% → 78% | 8% → 8% | 20% → 23% |
| Dama das Águas | 88% → 78% | 10% → 13% | 50% → 23% |
| Rainha do Lodo | 43% → 43% | 0% → 0% | 0% → 0% |
| Colosso de Pedra | 100% → 100% | 13% → 10% | 8% → 3% |
| Fúria dos Céus | 73% → 75% | 3% → 0% | 0% → 0% |
| Senhor das Brasas | 80% → 80% | 23% → 20% | 8% → 3% |
| Rei Espectral | 63% → 53% | 0% → 0% | 5% → 0% |
| Guardiã da Alvorada | 70% → 73% | 23% → 20% | 43% → 35% |
| Hidra do Brejo | 10% → 13% | 10% → 8% | 0% → 0% |
| Titã de Basalto | 90% → 88% | 33% → 30% | 0% → 0% |
| Dragão da Tormenta | 83% → 90% | 15% → 15% | 5% → 8% |
| Arauto do Eclipse | 90% → 85% | 28% → 30% | 0% → 0% |
| Tigre da Nevasca | 78% → 73% | 18% → 15% | 38% → 33% |
| Quimera Ômega | 80% → 63% (com 100 lutas, v0.42 → v0.43: 78% → 71%) | 28% → 25% | 28% → 33% |
| Tartaruga-Mundo | 68% → 78% | 0% → 0% | 75% → 75% |
| Baleia Celeste | — → 63% (na v0.42: 62–73%) | — → 35% | — → 60% |
| A Verdade | — → 73% (na v0.32: 73%) | — → 15% | — → 40% |

Média dos 17 na v0.43: sem plano 0% / 14% / 72%; planejada 10% / 71% / 99%; só os iniciais 20%.

**Medição da v0.45** (cada parte do corpo com 2 habilidades só dela, sem repetir na raça, e 61 habilidades novas; `npm run sim-chefes`, 80 lutas por caso, a mesma rodada no código da v0.44 e no da v0.45). Com 2 habilidades por parte em vez de até 3, cada raça tem menos combinações em cada parte (o Humanoide perdeu o Grito de Guerra, a Doação de Vida e o Condutor nos leques; o Réptil, as Escamas Endurecidas em duas cabeças), e o planejador do simulador passou a errar uma escolha: ao montar outra função para um monstro que continuava na mesma função, largava a cura (contra os Espinhos da Dama, a Nascente trocava o Pulso Vital pela Rajada e a equipe caía). Corrigido o planejador (a build não larga a cura e a proteção sem mudar a função, a mesma ideia que ele já usava no Laboratório; trocar cura por escudo continua valendo, que é o que pede A Verdade), três chefes do começo continuaram mais difíceis para a equipe planejada no mesmo nível e foram recalibrados para voltar ao que eram (vida e dano em `bosses.json`); a Hidra do Brejo (já muito abaixo da meta desde a v0.18), o Dragão da Tormenta (acima da meta) e a Baleia Celeste ficaram dentro da margem e não mudaram:

| Chefe | Planejada no mesmo nível: v0.44 → v0.45 | Vida e dano | Depois de recalibrar (−10 / igual / +10) | Sem plano (−10 / igual / +10) | Só os iniciais |
|---|---|---|---|---|---|
| Rei do Bosque | 78% → 68% (60 lutas; na v0.43, 78%) | 9,09 / 0,923 → 8,64 / 0,877 | 28% / 80% / 100% (60 lutas) | 0% / 13% / 97% | 30% (era 27%) |
| Dama das Águas | 76% → 66% | 3,4 / 3,36 → 3,16 / 3,12 | 5% / 71% / 100% | 0% / 20% / 81% | 35% (era 21%) |
| Rainha do Lodo | 43% → 28% | 8,92 / 0,968 → 7,85 / 0,852 | 1% / 40% / 100% | 0% / 3% / 88% | 3% (era 0%) |
| Hidra do Brejo | 8% → 3% | — | — | 0% / 10% / 85% | 0% |
| Dragão da Tormenta | 90% → 84% | — | — | 0% / 16% / 80% | 9% |
| Baleia Celeste | 61% → 54% | — | — | 0% / 34% / 96% | 61% |

Antes de recalibrar, com −10% de vida e dano a Rainha ia a 40% e com −18% a 51%; com −7%, a Dama ia a 74%. Conferidos de novo com a regra final do planejador (60 lutas por caso): Dama 68%, Rainha 45% e A Verdade 70% (a primeira versão da regra, que olhava só a cura, não deixava trocar a Luz Curativa pela Barreira e derrubava A Verdade para 33%). Na rodada completa (30 lutas por caso) a média da planejada no mesmo nível ficou em 65% (71% na v0.44, na mesma rodada); os que mais caíram foram medidos de novo com 60 lutas: o Colosso de Pedra foi de 100% para 78% (agora na meta), a Guardiã da Alvorada ficou igual (72%), o Titã de Basalto foi a 80% e o Rei do Bosque a 68%, recalibrado acima. A Tartaruga-Mundo subiu (80% → 93%). Média dos 17 na v0.45 (30 lutas por caso, antes da recalibração do Rei do Bosque): sem plano 0% / 15% / 72%; planejada 10% / 65% / 98%; só os iniciais 23%. Os iniciais ficam melhores contra a Dama recalibrada (35%), o chefe do capítulo 2, que muita gente enfrenta com eles.

**Medição da v0.46** (o sorteio novo da perfeição: D 30%, C 35%, B 30%, A 4,5%, S 0,4% e SS 0,1%, com a média dos atributos de nascença igual à de antes, `birthStats` em `js/monster.js`; `npm run sim-chefes`, 40 lutas por caso, a mesma rodada no código da v0.45 e no da v0.46). Com mais diferença entre dois monstros da mesma raça, o planejador do simulador, que escolhe entre muitos, às vezes fica com alguns melhores, mas as médias ficaram no ruído e nenhum chefe foi recalibrado: sem plano 0% / 14% / 71% → 1% / 15% / 70%; planejada 11% / 67% / 99% → 9% / 69% / 99%; só os iniciais 22% → 23%. Os que mais mudaram na planejada no mesmo nível (com 40 lutas, até uns 15 pontos ainda é ruído): Dama das Águas 75% → 90%, Rainha do Lodo 43% → 57%, Guardiã da Alvorada 65% → 78%, Quimera Ômega 63% → 73%, Rei do Bosque 78% → 70% e A Verdade 75% → 60%. Os selvagens (`npm run sim-estrategia`, média das quatro táticas no mesmo nível) também: o Alfa sem plano 53% → 56% e planejado 75% → 77%; o bando sem plano 30% → 30% e planejado 60% → 61%.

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
| Tigre da Nevasca (58) | colina | felino, água | Couraça de Gelo (couraça de golpes: 20 acertos em 9 s) → com metade da vida, Couraça Eterna (24 acertos em 9 s, erguida mais vezes) | covil a oeste, depois das pedras de gelo |
| Quimera Ômega (66) | laboratório destruído | aberração, elétrico | Ar Tóxico (ar tóxico) + Fuga (foge) → com metade da vida, o ar envenena mais rápido e a Fuga Desesperada é ainda mais veloz | câmara a leste |
| Tartaruga-Mundo (74) | núcleo | réptil, fogo | Erupção do Casco (golpe em cadeia) → com metade da vida, Fúria do Núcleo (mais forte e mais vezes) | coração do mundo, a oeste |

Os aliados de cada capítulo dão a dica do comportamento (Tamsin, Mateo, Vovó Ingrid, Monja Mei, Maeve, Olaf, Farah e Seraphine; na segunda parte, o Mestre Halvard, a Doutora Yara e o Capataz Krell com a Zola).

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
| Tigre da Nevasca | neve, aurora, noturno, âmbar, sombra, prata real |
| Quimera Ômega | mutagênica (verde), tóxica, ferrugem, albina, carmesim, voltaica |
| Tartaruga-Mundo | brasa, jade, obsidiana, arenito, glacial, musgosa |

Os Bosses Globais têm cores fixas, as mesmas para todos.

### Bosses Globais (covis)

Criaturas **únicas**, feitas à mão (forma, kit e traços fixos), cada uma no seu covil (um chefe por área). Só em grupo, de 2 a 6 jogadores: são 6 monstros no total (dupla 3+3, trio 2+2+2, com mais gente 1 ou 2 de cada). Um grupo por vez; vencido, o chefe some e volta depois de 10 a 20 minutos. Combinam 2 ou 3 comportamentos, às vezes trocando por fase. Docilizado, fica uns 20% acima da média da família e é único: cada jogador tem no máximo um, que não pode ser trocado nem sofrer mutação.

| Chefe | Covil (entrada) | Nível | Comportamentos | Abre quando |
|---|---|---|---|---|
| Hidra do Brejo | Toca da Hidra (sul do pântano) | 34 | Cabeças que Renascem (regeneração) + Bafo do Brejo (onda) + Bote das Cabeças (caçada) | capítulo 5 concluído |
| Titã de Basalto | Caldeira do Titã (leste do vulcão) | 46 | Pele de Basalto (carapaça) + Terremoto (golpe carregado) + Colosso Imparável (imparável: o Terremoto não se interrompe) | capítulo 7 concluído |
| Dragão da Tormenta | Pico da Tormenta (norte da planície) | 52 | Relâmpago Supremo (golpe carregado, 2 controles) + Tormenta (fúria) + Trovão Ensurdecedor (silêncio) | história concluída |
| Arauto do Eclipse | Véu do Eclipse (leste do santuário) | 56 | Véu (carapaça) + Penumbra (sem cura) + Sombra (onda) → Eclipse Total (golpe carregado) + Corpo de Sombra (forma etérea) → Fúria do Eclipse + Devorar (caçada) | história concluída e Dragão vencido |
| Baleia Celeste | O Paraíso (o lago celeste, ao norte) | 84 | Canto dos Ecos (a cada 20 s chama o eco de um dos outros 15 chefes, com 45% da vida e 75% da força dele) → com metade da vida, Coro dos Ecos (a cada 15 s, ecos mais fortes) | capítulo 11 concluído (é o chefe do capítulo 12) |
| A Verdade | O Vazio (o olho, no fundo) | 90 | Verdade Caótica (dano sorteado a cada conjuração e uma ruptura na equipe toda) → com 60% da vida, Verdade Partida → com 25%, Verdade Nua (rupturas mais fortes e mais vezes, e o dano imenso cada vez mais provável) | capítulo 12 concluído (é a final, capítulo 13) |

A Baleia Celeste e A Verdade (v0.32) não têm covil: moram nas regiões da história (o Paraíso e o Vazio) e são os chefes dos capítulos 12 e 13, os primeiros da história enfrentados em grupo. Os ecos da Baleia vêm com os comportamentos do chefe original (a Couraça de Gelo, o ar tóxico, a Caçada...), mais fracos, nunca o próprio Canto, e só um de cada vez; derrubar a Baleia desfaz o eco. A Verdade é a mais épica: com pouca vida, quase todo golpe dela pode ser imenso.

### Caçada aos Soberanos (depois da história, v0.33)

Com A Verdade em paz, os chefes do vale acordam mais fortes. Quem vence A Verdade pela primeira vez abre a **Caçada aos Soberanos**, a missão diária do fim do jogo: todo dia um chefe (qualquer um dos 11 Soberanos ou dos 6 Bosses Globais) volta **no nível 90**, **o mesmo para todos os jogadores** (desde a v0.35), e cada um o enfrenta **sozinho**, com até 3 monstros, no **Campo da Caçada** (desde a v0.49.1; antes, no mapa do chefe): uma clareira escondida entre penhascos, com um círculo de pedra e colunas antigas, aonde os caçadores são levados num instante (o botão "Ir para a Caçada") e de onde a trilha do sul os devolve a onde estavam. O chefe do dia espera no círculo, e a clareira se veste da terra dele: o lodo do pântano para a Hidra, a neve da colina para o Tigre, o céu do Paraíso para a Baleia. Cada caçador (ou cada grupo) tem a sua clareira; o chefe de sempre continua na terra dele, no nível de sempre. O Guia Elias conta no epílogo e explica quando o jogador pede um desafio de verdade. O chefe do dia é sorteado pelo servidor, um só para o vale inteiro (em 17 dias passam todos, numa ordem embaralhada a cada ciclo; o Soberano do dia é o mesmo monstro, com as mesmas cores, para todo mundo), e a caçada fica para sempre na aba Eventos, em primeiro, com um banner animado do chefe de hoje na terra dele; cada tentativa gasta 60 de energia e é um chefe por dia: vencido, amanhã tem outro. O prêmio é o mesmo para todos (4.000 de ouro, 30 cristais e 5 insígnias, mais os materiais do chefe, XP, DNA e o Caçador), e quem leva a poção especial pode docilizar o chefe, que vem **já no nível 90** (um Boss Global continua único).

Na caçada cada chefe luta com a vida e o dano de `cacada` em `bosses.json` (sem ele, os de sempre): obrigatório nos Bosses Globais, feitos para grupos de até 6 monstros, e posto nos Soberanos que o nível 90 deixava fáceis demais (mais vida e dano: Dama das Águas, Colosso, Fúria, Senhor das Brasas e, um pouco, o Rei do Bosque) ou difíceis demais (menos: Rainha do Lodo, Quimera e, um pouco, a Tartaruga-Mundo). Na primeira conta, que só encolhia a vida e o dano dos Bosses Globais, as lutas do Dragão, da Hidra e do Arauto acabavam em 20 a 30 segundos, antes de as provas aparecerem, e uma equipe sorteada vencia quase tanto quanto a planejada (o Arauto: 77% e 77%); esses três ficaram com mais vida e menos dano, as lutas passaram de 40 a 90 segundos e as provas voltaram a pesar (o Arauto: 73% a planejada, 7% a sorteada). A Baleia Celeste é a exceção: ela só chama ecos de outros chefes, então nenhuma equipe de 3 responde a todos, e qualquer equipe forte vence parecido.

**Medição da caçada (v0.33)** (`node tools/sim-chefes.js 30 --cacada`: cada chefe no nível 90 contra uma equipe solo de até 3 monstros nos níveis 80, 90 e 100, com a coleção de todas as regiões; vida e dano como multiplicadores do chefe):

| Chefe | Tipo | Vida e dano na caçada | Sem plano (−10 / igual / +10) | Planejada (−10 / igual / +10) | Só os iniciais |
|---|---|---|---|---|---|
| Rei do Bosque | regional | 9,36 / 0,937 (de 9,09 / 0,923) | 0% / 13% / 90% | 7% / 67% / 100% | 10% |
| Dama das Águas | regional | 6,88 / 4,78 (de 3,4 / 3,36) | 0% / 3% / 33% | 0% / 77% / 100% | 3% |
| Rainha do Lodo | regional | 5,58 / 0,765 (de 8,92 / 0,968) | 0% / 27% / 100% | 0% / 80% / 100% | 10% |
| Colosso de Pedra | regional | 9,29 / 1,912 (de 3,63 / 1,195) | 0% / 0% / 23% | 13% / 77% / 100% | 0% |
| Fúria dos Céus | regional | 18,25 / 1,332 (de 15,3 / 1,22) | 0% / 3% / 27% | 23% / 80% / 97% | 0% |
| Senhor das Brasas | regional | 14,41 / 1,427 (de 5,63 / 0,892) | 0% / 7% / 20% | 13% / 73% / 93% | 0% |
| Rei Espectral | regional | os de sempre (25,8 / 2,484) | 0% / 0% / 10% | 0% / 70% / 100% | 0% |
| Guardiã da Alvorada | regional | os de sempre (2,89 / 0,672) | 0% / 30% / 97% | 0% / 70% / 93% | 37% |
| Hidra do Brejo | global | 6,96 / 1,07 (de 8,25 / 3,883) | 0% / 0% / 40% | 0% / 73% / 100% | 0% |
| Titã de Basalto | global | 2,14 / 0,647 (de 4,82 / 1,144) | 0% / 7% / 63% | 0% / 80% / 100% | 0% |
| Dragão da Tormenta | global | 4,17 / 0,484 (de 11,01 / 2,616) | 0% / 33% / 83% | 3% / 80% / 100% | 27% |
| Arauto do Eclipse | global | 3,95 / 0,712 (de 6,14 / 2,957) | 0% / 7% / 87% | 0% / 73% / 100% | 53% |
| Tigre da Nevasca | regional | os de sempre (6,5 / 0,9) | 3% / 33% / 73% | 23% / 73% / 90% | 37% |
| Quimera Ômega | regional | 4,45 / 0,943 (de 5 / 1) | 0% / 27% / 90% | 10% / 77% / 100% | 60% |
| Tartaruga-Mundo | regional | 9,22 / 0,887 (de 9,5 / 0,9) | 0% / 0% / 43% | 0% / 83% / 100% | 83% |
| Baleia Celeste | global | 1,95 / 0,208 (de 16 / 0,7) | 3% / 67% / 100% | 7% / 73% / 93% | 87% |
| A Verdade | global | 6,22 / 0,368 (de 14 / 0,65) | 0% / 7% / 80% | 0% / 70% / 100% | 47% |

Média dos 17: sem plano 0,4% / 15,5% / 62,3%; planejada 5,8% / 75,1% / 98%; só os iniciais 26,7%. No mesmo nível a equipe planejada fica na meta (~75%) em todos; 10 níveis abaixo (equipe de 80) quase nunca vence, porque com 10 níveis de diferença o nível decide (v0.19). Os iniciais vão bem contra os chefes da segunda parte (Tartaruga 83%, Baleia 87%), como na medição da v0.32.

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
- **Colina Nevada** (v0.32; a oeste do Santuário, pela ponte de nuvens): encostas de neve entre penhascos, com pinheirais nevados, pedras e cristais de gelo; o lago congelado ao norte (o gelo se anda por cima, só o meio é água), o observatório da Ordem a noroeste (o Mestre Halvard), o acampamento da Astrid perto da ponte, a leste, e o covil do Tigre a oeste. Monstros: felinos, caninos, aves e elementais, com míticos raros. Saída ao norte: o Laboratório Destruído.
- **Laboratório Destruído** (v0.32): o grande laboratório da Ferrolho em ruínas, com o portão do Guarda Bram ao sul, prédios de paredes quebradas e piso de ladrilho, tanques de cultivo, jaulas, mesas de laboratório, barris e ossos, poças de lodo tóxico (não se anda por elas), o prédio do meio da Doutora Yara, a câmara da Quimera a leste e o elevador de carga ao norte, guardado pela Vigia Oksana. Monstros: aberrações (a maioria), elementais, fantasmas, répteis e humanoides.
- **Núcleo da Terra** (v0.32; o elevador do laboratório desce até ele): galerias entre paredes de rocha, com rios de lava (e pontes), cristais, colunas e rochas vulcânicas; o acampamento da Mineira Zola ao norte, a perfuratriz da Ferrolho no meio (o Capataz Krell), o coração do mundo a oeste (a Tartaruga-Mundo) e a Coluna de Luz ao sul, que sobe ao Paraíso. Monstros: elementais, répteis, aberrações e míticos, com um deus raríssimo.
- **O Paraíso** (v0.32; no alto da Coluna de Luz): ilhas de jardins sobre o mar de nuvens, ligadas por pontes, com flores, árvores, a fonte, o altar, estátuas e colunas brancas; o jardim do meio da Oráculo Nayeli, o Guardião Ilan ao norte, a Baleia Celeste no alto, perto do lago celeste (nordeste), e o Guia Elias perto da Coluna de Luz, ao sul; a borda do Paraíso, ao norte, leva ao Vazio. Monstros: míticos, deuses, aves, elementais e humanoides, e peixes na água.
- **O Vazio** (v0.32; depois da borda do Paraíso; 52×44, o maior dos mapas novos): ilhas de terra escura flutuando sobre o abismo (não se anda nele), ligadas por pontes, com cristais, colunas e rochas. Na margem, ao sul (83–85), ficam o Guia Elias e a Kira; as ilhas do meio (85–90) levam ao olho, ao norte, onde estão o Doutor Mortimer e A Verdade; dos dois lados do olho fica o abismo (91–95 a oeste, 96–100 a leste), onde vivem os monstros mais fortes do vale. Monstros: míticos, fantasmas, aberrações, elementais e deuses.
- **Ilha dos Desafios** (v0.37; só de barco, com a Capitã Marisol, e só para grupos de 2 ou mais treinadores; cada grupo tem a sua): uma ilha no meio do mar, de praia e mata, com o píer e o acampamento ao sul e, ao norte, as ruínas da arena dos antigos campeões, com colunas, tochas e estandartes. Ali se juntaram os monstros mais fortes do vale, sempre em bandos grandes (todos no nível 100) e mais ferozes que os do continente; ninguém os doma. Os treinadores vão em grupo, atrás de cristais e de DNA, e o líder decide quando atacar.
- **Covis dos Bosses Globais** (um chefe em cada, sem monstros soltos): **Toca da Hidra** (poço escuro com ilha e passarela), **Caldeira do Titã** (platô de basalto cercado de lava, com ponte), **Pico da Tormenta** (subida de pedra com para-raios até o topo) e **Véu do Eclipse** (ilha de colunas e estátuas sobre as nuvens).

### Recursos das profissões (v0.20)

Os recursos nascem pelos mapas e combinam com o lugar (`conteudo/recursos.json`): a vila tem plantas, galhos e peixes de nível 1 (bom para começar); o bosque, madeira; o rio, peixes (e água funda para quem nada); o pântano, ervas, algas e madeira; a montanha, minérios e pedras preciosas; a planície, grãos e fibras; o vulcão, metais e a pesca na lava; as ruínas, um pouco de tudo; o santuário e os covis, os níveis mais altos. As terras da segunda parte (v0.32) ficam no topo das profissões: a Colina Nevada (níveis 8 e 9) tem madeira, minério e pesca no lago congelado; o Laboratório Destruído e o Núcleo da Terra (9 e 10), sobretudo minérios (no Núcleo, também a pesca na lava); o Paraíso (10), plantas, madeira e peixes; e o Vazio (10), minérios e plantas. Os nomes seguem uma escada de materiais do nível 1 ao 10 (Cobre, Estanho, Ferro, Prata, Ouro, Platina, Cobalto, Mithril, Adamantita, Oricalco; Pinho a Sequoia Celeste; Trigo ao Grão Celeste...), e os **lendários** têm nomes próprios ligados à região (Lírio Eterno do Pântano, Pedra do Trovão, Carpa de Lava, Flor Celeste...).

## Regras para escrever falas

- Frases curtas: o balão é pequeno no celular. Cada página tem no máximo umas 3 linhas.
- `{player}` é o nome do personagem e `{npc}` o nome do NPC.
- Os moradores comentam o que está acontecendo: use `if` com o estado dos capítulos (`{ "quest": "cap2_rio", "state": "done" }`).
- Presentes de diálogo saem uma vez só. Recompensa de verdade vai na missão.
- Uma opção que "sai" da conversa (sem `next`) sempre fecha com educação ("Até mais!").
