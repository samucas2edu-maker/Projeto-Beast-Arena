'use strict';
// =============================================================
// Tutorial: dicas que aparecem uma vez, na hora certa (primeira vez no
// mundo, na primeira luta, ao ganhar DNA...). A tela mostra (js/tips.js);
// o servidor guarda quais o jogador já viu (p.tips, comando tips.seen),
// então elas não voltam em outro aparelho. "Rever as dicas" nas
// Configurações zera a lista.
// target: o que fica em destaque na tela (seletor CSS; sem ele, só o balão)
// after: só aparece depois dessa outra dica
// =============================================================
const TIPS = {
  // o joystick vem ligado (v0.31.1): a primeira dica o mostra; com ele desligado, anda-se tocando no chão
  mundo:       { title: 'Bem-vindo!', target: '.wh-joy:not(.hidden)', get text() {
    return (typeof Settings !== 'undefined' && !Settings.v.joystick ? 'Toque no chão para andar' : 'Arraste o joystick para andar') + ' e toque nas pessoas para conversar. Quem tem "!" em cima tem algo para você: comece pelo Guia Elias. Em Configurações você muda o lugar do joystick ou volta a andar tocando no chão.';
  } },
  missao:      { title: 'Missões', target: '.wh-quest', after: 'mundo', text: 'A missão que você está fazendo aparece aqui. Toque nela para ver o Diário com todas as missões.' },
  selvagem:    { title: 'Monstros selvagens', text: 'Fora da vila, monstros andam pelo mapa. Toque em um para lutar contra ele.' },
  prebatalha:  { title: 'Quem vai lutar?', text: 'Selvagens lutam como um Alfa (um só que vale por 3) ou em bando: leve a equipe inteira (toque nos cards). Tanque + Suporte + alguém de dano formam a Formação Completa — o quadro embaixo mostra a sinergia. Depois toque em Lutar!' },
  bando:       { title: 'Bandos', after: 'prebatalha', text: 'Às vezes os selvagens andam em bando (3 a 6, com um líder): caçam juntos e são bem mais difíceis que um monstro sozinho, mas a vitória rende mais. Golpes em área e controle em grupo ajudam, e derrubar o líder abala o bando. Depois da vitória você escolhe qual docilizar.' },
  luta:        { title: 'Luta automática', target: '.battle-controls', text: 'Seus monstros lutam sozinhos, cada um pela sua função, traços e habilidades: o Tanque segura, o Suporte cura, os outros atacam. Use 2x e 4x para acelerar e Detalhes para ver o que cada um vai fazer (contra chefes e jogadores a luta vai até o fim, sem acelerar).' },
  docilizar:   { title: 'Docilizar', text: 'Venceu! Agora use uma poção para trazer o monstro para a sua equipe. Na primeira vez, use a Poção do Aprendiz: ela docila com certeza, só para você ver como funciona. Nas outras, a chance é a docilidade dele vezes a eficácia da poção (cada poção é boa até um nível: acima dele, perde força), e o nível pesa: do nível do seu monstro mais forte na luta ou abaixo, ele aceita fácil; acima, fica bem mais difícil. Se ele recusar, a luta recomeça com ele a 15% da vida.' },
  equipe:      { title: 'Sua equipe', target: '#tabbar button:nth-child(2)', text: 'Até 3 monstros lutam; os outros ficam na reserva. Planejar vale mais que nível: funções diferentes, traços que combinam com a função e elementos que reagem entre si. Em Equipe você escolhe quem luta e vê a ficha de cada um.' },
  cura:        { title: 'Nocauteados', text: 'Monstros nocauteados não lutam. A Curandeira Amara, na vila, cura todos de graça (Menu › Atividades › Voltar à vila).' },
  dna:         { title: 'DNA', target: '.res-dna', text: 'Vitórias e monstros libertados dão DNA. No Laboratório da Cientista Nadia, o DNA faz mutações e melhora atributos, traços e habilidades.' },
  cristais:    { title: 'Cristais', target: '.res-crystal', text: 'Cristais são a moeda especial: compram atalhos na Loja de Cristais e valem no Mercado de Jogadores. O + leva à Loja, onde estão os pacotes de cristais.' },
  // a Loja (v0.47): na primeira vez que abre
  loja:        { title: 'Loja', text: 'Toque num pacote para ver tudo o que vem nele e comprar pela Google Play. Os selos mostram a promoção (com data), o mais comprado pelos jogadores, quanto o pacote vale (% de valor) e quando a oferta acaba. A Loja tem o botão dela no mapa, à direita, com as ofertas do momento embaixo.' },
  laboratorio: { title: 'Laboratório', target: '.subtabs', text: 'Na Build, toque numa habilidade para ver o que ela faz; Trocar habilidade e Mutação mudam a build. Atributos, Traços e Níveis melhoram o monstro. Tudo com DNA.' },
  chefe:       { title: 'Chefes', text: 'Chefes têm comportamentos especiais (golpe carregado, ondas, cura...). Leia o painel e monte a equipe certa: vence quem tem estratégia, não só força.' },
  mercado:     { title: 'Mercado de Jogadores', target: '.subtabs', text: 'Aqui os preços são dos jogadores: venda ouro, DNA, monstros e itens das profissões por cristais, ou compre de quem está vendendo.' },
  profissoes:  { title: 'Profissões', text: 'Todo treinador pode aprender as 11 profissões (do nível 1 ao 10). Coleta: compre uma ferramenta de nível 1 na Oficina das Profissões, na vila, e toque nos recursos do mapa. Fabricação: aprenda receitas e faça na bancada da Oficina.' },
  // a montaria (v0.32.1): o botão do canto do mapa monta e desce com um toque (aparece com a primeira sela)
  montaria:    { title: 'Sua montaria', target: '.wh-mount-btn:not(.hidden)', text: 'Este botão monta e desce da sua montaria com um toque. Montado, você anda mais rápido (e algumas montarias nadam, voam ou navegam). Para trocar de montaria, toque em Montar em outra sela, na Bolsa: ela já entra no lugar e você sai montado.' },
  barco:       { title: 'Barco de Madeira', after: 'montaria', text: 'Com o barco você navega na água funda: peixes longe da margem, pesca em água funda, ilhas e a Dama das Águas no meio do Lago Cristalino. Para entrar na água, toque no botão da montaria e ande até ela; em terra você anda a pé. Na água não dá para descer: volte à margem antes. Selas que nadam ou voam também atravessam a água.' },
  // v0.44 (pedido do dono do jogo: "o tutorial deve englobar todas as mecânicas"): uma dica para cada sistema na
  // primeira vez que ele aparece
  loja:        { title: 'Empório', text: 'Cada poção de docilização é boa até um estágio do jogo: acima dele, perde força. As mais fortes chegam à loja quando o seu monstro mais forte chega ao nível delas. Aqui você também vende o que não usa.' },
  tracos:      { title: 'Traços de batalha', text: 'Seu monstro aprendeu um traço de batalha! Cada monstro tem um traço natural (o jeito de lutar) e dois de batalha, aprendidos pelo que ele faz nas lutas: derrubar, curar, aguentar dano, esquivar... O novo entra no lugar do mais antigo; tranque no cadeado (na ficha ou no Laboratório) o que você quer manter.' },
  energia:     { title: 'Energia', target: '#topbar .res-energy', text: 'A energia (o raio, em cima) paga as atividades especiais: chefes, Coliseu, eventos e a coleta das profissões. Explorar, lutar com selvagens e treinadores e a história nunca gastam. Ela volta sozinha (1 a cada 6 minutos) e as missões diárias dão mais.' },
  diarias:     { title: 'Missões diárias', text: 'Todo dia há missões rápidas (vencer lutas, coletar, usar o Laboratório...). Cada uma dá energia e outros prêmios, e elas recomeçam no dia seguinte.' },
  ranqueado:   { title: 'Ranqueado', text: 'Partidas ao vivo contra outro domador: cada um escolhe 6 monstros (todos no nível 100), vê os 6 do outro e escolhe 3 para começar. Quem perde a rodada coloca os do banco; acaba quando um lado fica sem monstros. Comece pelas 5 partidas de colocação e suba do Bronze até a Besta.' },
  coliseu:     { title: 'Coliseu', text: 'No Coliseu você enfrenta a defesa de outros jogadores e sobe no ranking da temporada. Monte a sua defesa: é ela que os outros enfrentam quando você não está.' },
  eventos:     { title: 'Eventos', text: 'Eventos voltam de tempos em tempos, cada um com a sua trilha de prêmios (como o Festival da Pesca). Os pontos de uma edição não passam para a próxima: aproveite enquanto dura.' },
  passe:       { title: 'Passe de Temporada', text: 'Vitórias, chefes, Coliseu, missões e a recompensa diária dão pontos no passe, e cada nível tem um prêmio. "Pegar tudo" pega de uma vez os que você já alcançou.' },
  viagem:      { title: 'Viagem rápida', text: 'Leva você num instante a um lugar que você já visitou (fora de combate).' },
  chat:        { title: 'Chat', text: 'O balão do canto de baixo à direita abre e fecha o chat. Embaixo, escolha para onde vai a sua mensagem: Mapa (quem está aqui), Mundo (todos os jogadores), Grupo ou um sussurro. As abas separam as conversas e o número mostra as novas. Toque no nome de alguém para sussurrar, ver o perfil ou bloquear.' },
  grupo:       { title: 'Amigos e grupo', text: 'Adicione amigos, converse e forme um grupo: no grupo vocês se veem dentro dos estabelecimentos e enfrentam juntos os Bosses Globais e a Ilha dos Desafios.' },
  coleta:      { title: 'Coletando', after: 'profissoes', text: 'Espere a barra encher (de 1 a 60 segundos, conforme a raridade e o nível). Andar interrompe. Cada recurso gasta um pouco de energia e cada jogador coleta um recurso uma vez; quando todos coletaram, outro nasce no lugar 30 segundos depois.' },
};
const TIP_IDS = Object.keys(TIPS);
