# Beast Arena na Google Play

Como o jogo vira um app da Google Play e como funcionam as compras com dinheiro. O código já está pronto; o que falta são as contas e configurações feitas por você no Play Console e no Google Cloud.

## Como funciona

- O jogo continua sendo o site servido pelo nosso servidor (PWA). O app da Play é uma **TWA (Trusted Web Activity)**: um app Android pequeno, gerado com o **Bubblewrap**, que abre o site em tela cheia, sem a barra do navegador.
- **Compras com dinheiro** usam o **Google Play Billing**, obrigatório para vender itens digitais em apps da Play. Dentro do app, o Chrome oferece a *Digital Goods API* e o *Payment Request*. O aparelho só pede a compra (`js/store.js`). O **servidor** confere cada compra na Google Play antes de entregar (`server/payments.js`):
  1. O jogador toca num pacote e a janela de pagamento da Google Play aparece.
  2. Paga, o aparelho recebe um `purchaseToken` e manda para `POST /api/store/play`.
  3. O servidor pergunta à Google Play se o token é de uma compra paga (Android Publisher API, com uma conta de serviço).
  4. Se for, entrega o pacote **uma única vez por token** (tabela `purchases`), confirma a compra na Play (*acknowledge*) e o aparelho a "consome" para o pacote poder ser comprado de novo.
  5. Se o app fechar no meio, o aparelho reenvia as compras pendentes ao abrir o jogo; o servidor reconhece o token e não entrega duas vezes.
  6. **Estornos e reembolsos**: de hora em hora o servidor lê as compras canceladas na Play (*voided purchases*) e retira os cristais daquele pacote. O saldo pode ficar negativo, e aí não dá para gastar cristais até voltar a zero. O jogador recebe uma carta explicando.
- **Pacotes**: `conteudo/loja.json`. O id de cada pacote tem que ser **igual** ao id do produto no Play Console. O preço de verdade é o do Play Console; o campo `price` do arquivo é só referência.
- **Passe de Temporada premium** (`passe_temporada`, `"seasonPass": true`): produto comum (consumível). Libera a trilha premium do passe da temporada atual e dá +50% de experiência para os monstros e as profissões até o fim dela; comprado de novo na mesma temporada, vira 150 cristais. Um estorno volta a fechar a trilha premium.
- **Premium de evento** (`passe_pesca`, `"eventPass": "festival_pesca"`, v0.31): produto comum (consumível). Libera a trilha premium da edição de agora do Festival da Pesca; comprado de novo na mesma edição (ou com o evento fora da data), vira 150 cristais. Um estorno volta a fechar a trilha premium daquela edição.
- **Assinatura mensal** (`assinatura_mensal`, `"subscription": { "days": 30 }`): é uma **assinatura** da Play, não um produto comum. O servidor confere o token em `purchases.subscriptionsv2` (estado e data de validade), confirma (*acknowledge*) e guarda até quando ela vale. A Google renova com o **mesmo token**: a cada abertura do jogo o aparelho reenvia o token e o servidor reconfere (sem entregar de novo), e de hora em hora o servidor pergunta de novo pelas assinaturas perto de vencer (ou vencidas há pouco) e atualiza a validade. Cancelada (sem renovar), vale até o fim do período já pago; estornada e revogada, acaba na hora (a leitura dos estornos pergunta à Google). O aparelho **não consome** assinaturas. Benefícios enquanto vale: +50% de experiência para os monstros e as profissões, energia máxima 360 e recuperação 50% mais rápida, viagem rápida grátis, +10 cristais na recompensa diária e o Nome de Assinante.
- **Fora do app** (navegador comum), os pacotes aparecem com o aviso de que a compra é só pelo app. No servidor de desenvolvimento (`npm run dev`) ou com `STORE_TEST=1`, a compra é **simulada, sem dinheiro**, para testar.
- **Banco de dados**: toda mudança de cristais vai para o extrato (tabela `ledger`, com o motivo). As compras ficam em `purchases`, com o número do pedido da Play (`GPA....`). Se a conta for excluída, a compra continua registrada, sem dono, por ser registro financeiro.

## Passo a passo

### 1. Servidor no ar com HTTPS
O app abre o seu domínio, então o servidor precisa estar publicado com HTTPS (veja "Como app instalado" no README): `npm start` atrás de um proxy HTTPS, com `TRUST_PROXY=1` e um disco que não se apaga para a pasta `data/`.

### 2. Gerar o app com o Bubblewrap
Precisa de Node e do Java (o Bubblewrap oferece baixar o que faltar).
```
npm i -g @bubblewrap/cli
bubblewrap init --manifest https://SEU-DOMINIO/manifest.webmanifest
```
- **Application ID** (ex.: `com.seunome.beastarena`): é o nome do pacote Android. Não muda depois de publicado.
- Em `twa-manifest.json`, ligue o Play Billing: `"features": { "playBilling": { "enabled": true } }` e `"alphaDependencies": { "enabled": true }`. Confira a documentação atual do Bubblewrap, porque esses nomes já mudaram entre versões.
- `bubblewrap build` gera o `app-release-bundle.aab` e a chave de assinatura (**guarde a chave e a senha**: sem elas não dá para atualizar o app).

### 3. Ligar o app ao site (Digital Asset Links)
Sem isso, o app mostra a barra do navegador e as compras não funcionam.
- No Play Console, em **Integridade do app › Assinatura do app**, copie o **SHA-256** do certificado de assinatura do app. Copie também o da chave de upload, se quiser testar a versão gerada por você.
- No servidor, configure:
  ```
  ANDROID_PACKAGE=com.seunome.beastarena
  ANDROID_CERT_SHA256=AA:BB:CC:...,11:22:33:...
  ```
- Confira em `https://SEU-DOMINIO/.well-known/assetlinks.json`.

### 4. Produtos no Play Console
Em **Monetizar › Produtos › Produtos no app**, crie um produto para cada pacote de `conteudo/loja.json`, com o **mesmo id** (`cristais_60`, `cristais_330`, `cristais_700`, `cristais_1500`, `pacote_inicial`, `passe_30_dias`, `passe_temporada`, `passe_pesca`). Defina o preço e ative. O servidor controla o que é "uma vez por conta" (`"once": true`), "uma vez por temporada" (o passe) e "uma vez por edição" (o premium dos eventos); na Play todos podem ser produtos comuns (consumíveis).

Em **Monetizar › Produtos › Assinaturas**, crie a assinatura `assinatura_mensal` (o mesmo id do arquivo) com um **plano básico** mensal que renova sozinho. Com assinatura, a Play exige que o jogador consiga cancelar (Play Store › Pagamentos e assinaturas) e que os benefícios sejam descritos com clareza; o texto está em `conteudo/loja.json`.

### 5. Conta de serviço (o servidor confere as compras)
1. No Google Cloud Console, use o projeto ligado ao Play Console (ou crie um) e ative a **Google Play Android Developer API**.
2. Em **IAM › Contas de serviço**, crie uma conta e uma **chave JSON**. Baixe o arquivo e **não coloque no repositório**.
3. No Play Console, em **Usuários e permissões**, convide o e-mail da conta de serviço com as permissões **Ver dados financeiros** e **Gerenciar pedidos e assinaturas**. Pode levar algumas horas para valer.
4. No servidor:
   ```
   PLAY_PACKAGE=com.seunome.beastarena
   PLAY_SERVICE_ACCOUNT_FILE=/caminho/seguro/chave-play.json
   ```
   (ou `PLAY_SERVICE_ACCOUNT` com o conteúdo do JSON, se a hospedagem só aceitar variáveis). Com isso, a Loja de Cristais passa a usar a Play dentro do app.

### 6. Testar compras sem cobrança
- Em **Configurações › Teste de licença**, adicione as contas Google de quem vai testar: elas compram sem ser cobradas.
- Publique numa faixa de **teste interno** e instale pelo link de teste.
- Confira no jogo: Loja de Cristais › Comprar › Extrato (cada compra aparece com o motivo "compra: ...").
- Para testar estorno: reembolse a compra no Play Console (**Gestão de pedidos**); em até uma hora os cristais saem e chega a carta.
- Para testar a assinatura: com contas de teste de licença, as assinaturas renovam em minutos (uma "mensal" dura 5 minutos). Assine, espere uma renovação e confira em Loja de Cristais › Comprar que a validade avançou (o servidor pergunta à Google de hora em hora pelas assinaturas perto de vencer, então pode levar até uma hora).

### 7. Ficha da loja e políticas
- **Política de privacidade**: `https://SEU-DOMINIO/privacidade.html`. É um modelo: preencha os campos entre colchetes e peça revisão jurídica (LGPD).
- **Exclusão de conta** (a Play exige um link na web): `https://SEU-DOMINIO/excluir-conta.html`. No jogo: Mais › Conta e segurança.
- **Segurança dos dados** (Data safety). O que o jogo coleta:
  - nome de usuário e senha (a senha só como hash);
  - progresso do jogo;
  - mensagens do chat, para moderação;
  - histórico de compras.

  E como trata esses dados: nada é vendido nem usado para anúncios; tudo trafega com HTTPS; o jogador pode excluir a conta. O IP é usado só para limitar abusos, sem guardar histórico.
- **Classificação indicativa** (questionário IARC): há interação entre jogadores (chat, troca) e compras no app.
- **Público-alvo**: recomendo 13 anos ou mais, por causa do chat e das compras (a política para Famílias é bem mais restrita).

## Variáveis de ambiente

| Variável | Para quê |
|---|---|
| `PLAY_PACKAGE` | nome do pacote Android (o mesmo do app) |
| `PLAY_SERVICE_ACCOUNT_FILE` / `PLAY_SERVICE_ACCOUNT` | chave JSON da conta de serviço (arquivo ou texto) |
| `ANDROID_PACKAGE` | pacote para o `assetlinks.json` (se não for dado, usa `PLAY_PACKAGE`) |
| `ANDROID_CERT_SHA256` | impressões SHA-256 dos certificados, separadas por vírgula |
| `STORE_TEST=1` | compras simuladas (sem dinheiro) num servidor que não é o de desenvolvimento |

## Cuidados
- A chave da conta de serviço dá acesso aos pedidos da Play: guarde fora do repositório, com permissão só de leitura para o servidor.
- Nunca entregue nada com base no que o aparelho diz ter comprado: só o servidor, depois de conferir na Play, entrega.
- Mudou um pacote em `conteudo/loja.json`? Crie um produto novo na Play em vez de reaproveitar um id com conteúdo diferente, para não confundir quem já comprou.
- Antes de lançar, ponha em `conteudo/passe.json › start` o dia da estreia (a primeira temporada vira a 1). Depois do lançamento não mexa mais nessa data: ela muda o número da temporada e zera o passe de todos, inclusive de quem comprou o premium.
- Administração: `node tools/admin.js compras [usuario]` lista as compras; `node tools/admin.js cristais <usuario>` mostra o saldo e o extrato.
