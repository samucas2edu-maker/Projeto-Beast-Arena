# Beast Arena na Google Play

Guia do lançamento: o que já está pronto no repositório, as decisões que são suas e o passo a passo no Play Console, no Google Cloud e no GitHub, na ordem em que as coisas precisam acontecer.

## O que já está pronto

| Peça | Onde |
|---|---|
| **App Android** (TWA: abre o jogo publicado em tela cheia, sem a barra do navegador) com o **Google Play Billing** | `android/` (projeto Gradle) |
| **Compilação do APK e do AAB** no GitHub, com conferência do pacote, da versão, da cobrança e dos Digital Asset Links | `.github/workflows/android.yml` |
| **Pagamentos conferidos no servidor**: entrega uma vez por compra, **pagamentos pendentes** (Pix, boleto) entregues quando a Google aprovar, confirmação na Play com nova tentativa, estornos, assinatura e **avisos em tempo real** da Play | `server/payments.js`, `js/store.js` |
| **Páginas legais** na web: política de privacidade, termos de uso e exclusão de conta (o nome do responsável e o e-mail vêm de variáveis do servidor) | `privacidade.html`, `termos.html`, `excluir-conta.html` |
| **Convidado ou conta Google** (v0.40): começa a jogar como convidado, sem conta; vinculando a conta Google, o progresso passa a ficar nela. Sem senha; o jogo pede à Google só o identificador da conta (nada de e-mail, nome ou foto). Até vincular: sem compras, sem conversar, sem trocas e sem Mercado; convidado sem jogar há 90 dias é apagado. A exclusão pela web entra com a conta Google | `server/google.js`, `server/auth.js` |
| **Ficha da loja**: título, descrições, novidades, ícone 512, gráfico de destaque 1024x500 e 7 capturas de tela | `android/loja/` |
| O jogo **sabe que está dentro do app**: esconde o "Instalar", avisa quando a cobrança da Play não abre e responde mesmo sem internet (exigência do Chrome) | `js/pwa.js`, `js/store.js`, `sw.js` |

**Importante sobre versões.** O jogo de verdade roda no servidor: corrigir ou mudar o jogo **não exige app novo** (o app só abre o site). Um app novo na Play só é preciso quando algo em `android/` muda ou quando a Google exige (o SDK alvo sobe todo ano, por volta de agosto, e a biblioteca de cobrança também; desde 31/08/2026 a Play só aceita a Play Billing Library 8 ou mais nova, e o app já usa a 8).

## Decisões que são suas (antes do primeiro envio)

1. **Nome do pacote** do app (padrão `com.beastarena.jogo`). Depois de publicado, **nunca muda**. Troque em `android/gradle.properties` (`beast.package`) ou na variável `ANDROID_PACKAGE` do GitHub.
2. **Endereço do jogo**: `www.beast-arena.com` (o domínio comprado na HostGator; o servidor fica na Railway, veja o passo 1). O endereço do app não deve mudar depois de publicado.
3. **Responsável e e-mail de contato** que aparecem na política de privacidade e nos termos (variáveis `RESPONSAVEL` e `CONTATO_EMAIL` do servidor; nunca no repositório).
4. **Tipo de conta de desenvolvedor**: pessoal ou organização (veja o passo 2).
5. **Preços** dos produtos (os de `conteudo/loja.json` são só referência; quem vale é o Play Console). Os **passes** entregam cerca de **3 vezes o preço** (pedido do dono do jogo, 13/10/2026). A conta: tudo vira cristais, e o cristal vale o preço do Tesouro de Cristais (R$ 99,99 por 1.500, a taxa mais barata). A energia vale o preço da Loja de Cristais (30 cristais por 120), o cosmético exclusivo o de um parecido da Loja (aura 120, cor de nome 60), o item exclusivo 100 (o que o jogo dá a quem já tem) e ouro, DNA e XP o dos Bônus da Loja no nível 50 (o +50% de XP da temporada conta como ~300 vitórias); minhocas, títulos e XP de profissão ficam de fora. Deu Passe de Temporada R$ 34,99 (entrega ~R$ 103), Festival da Pesca Premium R$ 13,99 (~R$ 42) e Passe de 30 Dias R$ 26,99 (~R$ 80); a assinatura, a R$ 19,90, entrega ~3,4 vezes pela mesma conta. Mudou o que um passe dá? Refaça a conta e o preço, no Play Console e em `conteudo/loja.json`. Desde a v0.47 o resultado da conta, em reais, fica no `value` de cada pacote em `conteudo/loja.json` e vira o selo **"% de valor"** da Loja (o servidor divide pelo preço: Pacote Inicial ~R$ 21 por R$ 9,99 = 210%, Passe de Temporada e Passe de 30 Dias 290%, Festival da Pesca 300% e Assinatura ~R$ 67 por R$ 19,90 = 330%): mudou o preço ou o que um pacote dá, refaça o `value` também.
6. **Data da estreia**: ponha em `conteudo/passe.json › start` o dia do lançamento (a primeira temporada do passe vira a 1). Depois do lançamento não mexa mais nessa data: ela muda o número da temporada e zera o passe de todos.
7. **Revisão jurídica** da política e dos termos (veja "Revisão jurídica" no fim).

## Passo a passo

### 1. Servidor publicado com HTTPS (Railway e o domínio da HostGator)
O jogo fica em **`www.beast-arena.com`** e `beast-arena.com` (sem www) redireciona para ele. O motivo: a Railway liga o domínio por um registro CNAME, e a HostGator não aceita CNAME no domínio sem www. O app da Play e os Digital Asset Links usam só o `www`.

**Na Railway** (o repositório já tem `railway.json`: monta pelo `Dockerfile` e confere `/api/health`):
1. **New Project › Deploy from GitHub repo** e escolha `Projeto-Beast-Arena`. Em **Settings › Source**, o branch `main` (depois de juntar o pull request do lançamento).
2. **Volume** (sem ele, o banco some a cada atualização): no serviço, **Attach Volume** (ou **+ Create › Volume**) com o caminho **`/app/data`**. Ligue as cópias automáticas do volume (aba **Backups** do volume), além das cópias diárias que o próprio jogo grava em `/app/data/backups`.
3. **Variables** do serviço:
   ```
   PORT=8080
   TRUST_PROXY=1
   RESPONSAVEL=Seu nome ou o nome da empresa
   CONTATO_EMAIL=um e-mail de contato do jogo
   GOOGLE_CLIENT_ID=<ID do cliente OAuth>            (veja "Login com a conta Google", abaixo)
   GOOGLE_CLIENT_SECRET=<chave secreta do cliente>   (nunca no repositório)
   GOOGLE_REDIRECT_URI=https://www.beast-arena.com/api/auth/google/callback
   ADMIN_USERS=seu_usuario
   ```
   O `ADMIN_USERS` é o nome de usuário que o jogo cria para a sua conta (algo como `jogador_k3m9x2`): entre uma vez com a sua conta Google (ou vincule-a ao seu convidado), veja em **Menu › Ajustes › Conta** e ponha aqui. Desde a v0.47.1 vale também o nome do seu personagem, se ele já existe (por exemplo `ADMIN_USERS=Samu`). O cargo de administrador vale depois que o servidor reiniciar com a variável nova; o registro do servidor (**Deployments › View logs**) mostra a linha `[admin] conta ... (personagem ...) agora é administradora`, para conferir que é a sua conta. O cargo fica gravado no banco: depois disso, a variável pode sair (e deve: desde a v0.51 o nome do personagem só vale enquanto o servidor não tem nenhum administrador, e o registro avisa quando ele é ignorado). Com o cargo, **Menu › Ajustes › Moderação › Admin › Liberar tudo** faz da sua conta a conta de teste (moedas, todos os itens, as profissões no 10, o passe premium, um monstro perfeito nível 90 de cada raça e todos os mapas, sem concluir a história).
4. **Settings › Networking › Custom Domain**: `www.beast-arena.com`, porta **8080**. A Railway mostra o **CNAME** que a HostGator precisa (algo como `xxxx.up.railway.app`) e, às vezes, um registro **TXT** de verificação.
5. Um serviço só, com uma réplica só (o banco é um arquivo SQLite no volume). O plano Hobby da Railway basta para começar.

**Na HostGator** (cPanel do domínio, **Editor de Zona** do `beast-arena.com`):
1. O registro **`www`** hoje é um CNAME para `beast-arena.com`: troque o destino pelo CNAME que a Railway mostrou. Se ela pediu um TXT, crie igual.
2. Em **Domínios › Redirecionamentos**: permanente (301), de `beast-arena.com` para `https://www.beast-arena.com/`, com a opção **"Não redirecionar www"**.
3. Espere a propagação (de minutos a algumas horas). A Railway emite o certificado HTTPS sozinha quando enxerga o CNAME.

**Login com a conta Google** (Google Cloud; sem isso só dá para jogar como convidado: sem vincular, sem comprar e sem conversar). O jogo pede só o escopo `openid` (o identificador da conta), então não há escopo sensível para a Google verificar.
1. Em [console.cloud.google.com](https://console.cloud.google.com), crie um projeto (pode ser o mesmo dos passos 7 e 8).
2. Abra a **Google Auth Platform** (no menu: APIs e serviços › Tela de permissão OAuth) e configure: nome do app **Beast Arena**, e-mail de suporte, público **Externo** e e-mail de contato.
3. Em **Branding** (marca): página inicial `https://www.beast-arena.com`, política de privacidade `https://www.beast-arena.com/privacidade.html`, termos `https://www.beast-arena.com/termos.html` e o domínio autorizado `beast-arena.com`. O logotipo é opcional (com logotipo, a Google costuma pedir a verificação da marca).
4. Em **Público-alvo**, **publique o app** (status "Em produção"). Enquanto ele estiver "Em teste", só entram os usuários de teste da lista.
5. Em **Clientes › Criar cliente**: tipo **Aplicativo da Web**, nome "Beast Arena (servidor)" e, em **URIs de redirecionamento autorizados**, `https://www.beast-arena.com/api/auth/google/callback` (para testar no computador com `npm start`, acrescente `http://localhost:8080/api/auth/google/callback`). Origens JavaScript não são necessárias: o login é todo feito pelo servidor.
6. Copie o **ID do cliente** e a **chave secreta do cliente** na hora (o painel pode não mostrar a chave de novo) e ponha na Railway: `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` e `GOOGLE_REDIRECT_URI=https://www.beast-arena.com/api/auth/google/callback`. A chave secreta nunca entra no repositório.
7. Confira: na tela inicial, **Fazer login com o Google** leva à página da Google e volta para o jogo; na primeira vez, o jogo pede o personagem. E **Jogar como convidado** › Menu › Ajustes › Conta › **Continuar com o Google** vincula o convidado (volta com "Conta Google vinculada").

**Conferir**: `https://www.beast-arena.com/api/health` responde com a versão; o login com o Google funciona; as páginas `/privacidade.html`, `/termos.html` e `/excluir-conta.html` mostram o seu nome e e-mail; e o registro da Railway mostra `Beast Arena v... no ar` com o aviso `[lançamento] falta configurar: ...` listando o que ainda falta (as variáveis do login e as dos passos 5, 7 e 8). O GitHub confere a mesma imagem a cada mudança no servidor (`.github/workflows/servidor.yml`: liga o contêiner com um volume, como na Railway). Por fim, no GitHub, crie a variável `BEAST_HOST=www.beast-arena.com` (passo 3).

### 2. Conta de desenvolvedor no Play Console
- Crie a conta em play.google.com/console (taxa única de US$ 25) e faça a verificação de identidade.
- **Conta pessoal** criada depois de 13/11/2023: antes de publicar em produção, a Google exige um **teste fechado com pelo menos 12 testadores por 14 dias seguidos** (passo 10). **Conta de organização** (empresa, com número D-U-N-S) não tem essa exigência.
- Para vender, crie o **perfil de pagamentos** (Configurações › Perfil de pagamentos) com a conta bancária que recebe. Impostos e nota fiscal: confira com um contador.

### 3. O app no GitHub: endereço, pacote e chave de upload
No repositório, em **Settings › Secrets and variables › Actions**:
1. Aba **Variables**: crie `BEAST_HOST` com `www.beast-arena.com` (o domínio do jogo, sem `https://`) e, se trocou o padrão, `ANDROID_PACKAGE`.
2. Aba **Secrets**: crie `ANDROID_KEYSTORE_PASSWORD` com uma senha forte (12 caracteres ou mais). **Anote a senha num lugar seguro.**
3. Em **Actions › App Android › Run workflow**, escolha `acao = criar-chave` e rode. Baixe o artefato **chave-de-upload** (ele some em 1 dia): guarde o arquivo `.jks` e a senha fora do GitHub também (por exemplo, num pendrive e num gerenciador de senhas).
4. Crie o segredo `ANDROID_KEYSTORE_BASE64` com o conteúdo do arquivo `ANDROID_KEYSTORE_BASE64.txt` do artefato.
5. Rode **Run workflow** de novo com `acao = compilar` (ou só envie uma mudança em `android/`). No fim da execução, em **Artifacts**, vem `beast-arena-android-<versão>` com:
   - `beast-arena-<versão>.aab`: o que vai para a Play;
   - `beast-arena-<versão>.apk`: o mesmo app assinado, para instalar direto num celular;
   - `beast-arena-<versão>-teste.apk`: versão de depuração, só para ver se abre (com a barra do navegador e sem compras);
   - `LEIA-ME.md`: o resumo, com o **SHA-256 da chave de upload**.

No seu computador, com o Android Studio, dá para compilar também: abra a pasta `android/`, ponha `beast.host` em `android/gradle.properties` e, para assinar, crie `android/keystore.properties` (fora do git) com `storeFile`, `storePassword` e `keyAlias=upload`.

A **versão do app** é a do jogo (`package.json`) e o `versionCode` é calculado dela (0.39.0 vira 39000; 1.0.0 vira 1000000), então ele sempre sobe. Para mandar de novo a mesma versão, suba a versão do jogo.

### 4. Criar o app no Play Console e o primeiro envio
1. **Criar app**: nome "Beast Arena", idioma padrão Português (Brasil), **Jogo**, **Gratuito** (com compras no app).
2. Em **Testar e lançar › Teste › Teste interno**, crie uma versão e envie o `.aab`. Aceite a **Assinatura de apps do Google Play** (a Google guarda a chave que assina o app; a sua é só a de upload).
3. Adicione você (e quem for testar) na lista de testadores e instale pelo link do teste interno.

### 5. Ligar o app ao site (Digital Asset Links)
Sem isso o app abre com a barra do navegador e **as compras não funcionam**.
1. No Play Console, em **Testar e lançar › Configuração › Integridade do app › Assinatura de apps**, copie o **SHA-256** do "Certificado da chave de assinatura do app".
2. No servidor:
   ```
   ANDROID_PACKAGE=com.beastarena.jogo
   ANDROID_CERT_SHA256=<SHA-256 da assinatura do app>,<SHA-256 da chave de upload>
   ```
   (o da chave de upload, do `LEIA-ME.md`, faz o APK assinado do GitHub também abrir em tela cheia).
3. Confira `https://SEU-DOMINIO/.well-known/assetlinks.json`. Pode levar alguns minutos para o aparelho conferir de novo; reinstale o app se ele ainda abrir com a barra.

### 6. Produtos e assinatura
Em **Monetizar com o Google Play › Produtos › Produtos únicos** (o antigo "Produtos no app"; a página só abre depois do perfil de pagamentos do passo 2), crie um produto para cada pacote de `conteudo/loja.json`, com o **mesmo id**: `cristais_60`, `cristais_330`, `cristais_700`, `cristais_1500`, `pacote_inicial`, `pacote_apoiador`, `passe_30_dias`, `passe_temporada` e `passe_pesca` (o `pacote_apoiador`, da v0.46, é o **Pacote do Apoiador Oficial**: R$ 90,00, o título Apoiador Oficial e o Traje de Apoiador Oficial, que mostra a perfeição dos monstros no mapa). Todos podem ser produtos comuns: o servidor controla o "uma vez por conta" (`pacote_inicial` e `pacote_apoiador`), o "uma vez por temporada" (o passe) e o "uma vez por edição" (o premium dos eventos). Para cada um, em **Criar um produto único**:
1. **Detalhes do produto**: o **ID do produto** (o id do pacote; depois de criado, não muda nem pode ser usado de novo, nem apagando o produto), o **nome** e a **descrição** de `conteudo/loja.json` (até 55 e 200 caracteres). A categoria fiscal fica em **Vendas de apps digitais**; tags, ícone e classificação indicativa são opcionais. Toque em **Avançar**.
2. **Disponibilidade e preços**: a **opção de compra**, com um id que o jogador não vê (todos os pacotes usam `padrao`), do tipo **Comprar**. Em **Opções avançadas**, deixe desmarcado **"Permitir que os usuários comprem mais de um produto em uma única transação"** (a compra de várias unidades: o servidor entrega a quantidade comprada, mas um reembolso parcial tiraria a compra inteira) e marcado **Conteúdo digital**.
3. **Preço**: em **Set prices › Editar preços em massa**, marque todos os países e regiões, toque em **Continuar** e digite o preço em BRL. A Play converte para os outros países e **arredonda** para o costume de cada um (R$ 90,00 virou R$ 89,99): procure **Brasil** na lista e, se o preço mudou, corrija no lápis que aparece ao lado dele.
4. **Ativar**. A opção de compra vem marcada **Compatível com versões anteriores**, a que as bibliotecas e APIs mais antigas da Google enxergam. Deixe uma opção de compra só, com essa marca: o servidor confere pela API antiga (`purchases/products`, em `server/payments.js`) e não usa as opções de compra nem as ofertas.

Em **Produtos › Assinaturas**, crie `assinatura_mensal` com **um plano básico** mensal que renova sozinho (um plano só: o jogo mostra o primeiro plano que a Google devolver). A Play exige que o jogador consiga cancelar (Play Store › Pagamentos e assinaturas) e que os benefícios estejam claros (o texto está em `conteudo/loja.json`):
1. **Criar uma assinatura**: o **ID do produto** (`assinatura_mensal`; também não muda nem pode ser usado de novo) e o **nome** de `conteudo/loja.json`.
2. **Editar detalhes da assinatura**: os **benefícios**, que o jogador vê ao comprar e ao cancelar (até 4, de até 40 caracteres; os de agora resumem a descrição de `conteudo/loja.json`, com a viagem rápida e o Nome de Assinante juntos), e a descrição, que o jogador não vê. A categoria fiscal (**Vendas de apps digitais**) e a classificação (**Serviço**) já vêm marcadas. Toque em **Salvar alterações**.
3. **Adicionar plano básico**: o id `mensal`, do tipo **Renovação automática**, **A cada mês**, e o resto como a Play sugere (7 dias de carência, que o servidor trata como assinatura ativa, e a suspensão de conta calculada sozinha). Em **Set prices**, marque todos os países e regiões, toque em **Definir preço**, digite o preço em BRL e toque em **Atualizar**. Aqui a Play também arredonda (R$ 19,90 virou R$ 19,99): corrija o Brasil no lápis. Toque em **Salvar** e depois em **Ativar**. O primeiro plano vem marcado **Compatível com versões anteriores**.

Em 13/10/2026 os nove produtos e a assinatura foram criados assim e estão ativos. Pacote novo em `conteudo/loja.json` só pode ser comprado depois de criado aqui.

### 7. Conta de serviço (o servidor confere as compras)
1. No Google Cloud Console, use um projeto (o mesmo dos avisos do passo 8) e ative a **Google Play Android Developer API**.
2. Em **IAM e administrador › Contas de serviço**, crie uma conta e uma **chave JSON**. Baixe o arquivo e **não coloque no repositório**.
3. No Play Console, em **Usuários e permissões**, convide o e-mail da conta de serviço com as permissões **Ver dados financeiros** e **Gerenciar pedidos e assinaturas** (no app ou na conta toda). Pode levar algumas horas (às vezes um dia) para valer. A segunda é a que o **reembolso pelo painel da equipe** (v0.51) usa: sem ela, o painel avisa que a Google recusou por falta de permissão.
4. No servidor:
   ```
   PLAY_PACKAGE=com.beastarena.jogo
   PLAY_SERVICE_ACCOUNT_FILE=/caminho/seguro/chave-play.json
   ```
   (ou `PLAY_SERVICE_ACCOUNT` com o conteúdo do JSON, se a hospedagem só aceitar variáveis).

### 8. Avisos em tempo real da Play (recomendado)
Sem eles tudo funciona, mas com até uma hora de atraso (pagamento pendente aprovado, reembolso, renovação). Com eles, é na hora.
1. Invente um segredo comprido, por exemplo com `node -e "console.log(require('crypto').randomBytes(24).toString('hex'))"`, e configure no servidor: `PLAY_RTDN_TOKEN=<o segredo>`.
2. No Google Cloud, em **Pub/Sub › Tópicos**, crie o tópico `play-beast-arena`. Nas permissões dele, dê o papel **Publicador do Pub/Sub** a `google-play-developer-notifications@system.gserviceaccount.com`.
3. Crie uma **assinatura** do tópico do tipo **Push**, com o endereço `https://SEU-DOMINIO/api/play/rtdn?token=<o segredo>`.
4. No Play Console, em **Monetizar com o Google Play › Configuração de monetização**, ponha o nome completo do tópico (`projects/<projeto>/topics/play-beast-arena`), salve e toque em **Enviar notificação de teste**. O registro do servidor mostra `[play] aviso de teste da Google Play recebido`.

### 9. Testar as compras sem cobrança
- Em **Configurações › Teste de licença**, adicione as contas Google de quem vai testar: elas compram sem ser cobradas e escolhem o resultado na janela de pagamento.
- Teste no app instalado pelo teste interno:
  - **compra comum**: Loja de Cristais › Comprar; os cristais chegam e o Extrato mostra "compra: ...";
  - **pagamento pendente**: use o cartão de teste "aprovado depois de alguns minutos". A loja mostra "Pagamento pendente" e, quando a Google aprovar, os cristais chegam sozinhos, com a carta "Pagamento confirmado" (na hora, com os avisos do passo 8; senão, em até uma hora). Com "recusado depois de alguns minutos", chega a carta "Pagamento não concluído";
  - **reembolso**: reembolse a compra no Play Console (Gestão de pedidos); os cristais saem e chega a carta "Compra estornada";
  - **assinatura**: para testadores, uma "mensal" renova a cada 5 minutos; confira em Loja de Cristais › Comprar que a validade avança.
- Administração: `node tools/admin.js compras [usuario]` lista as compras (com as pendentes e as canceladas); `node tools/admin.js cristais <usuario>` mostra o saldo e o extrato.

### 10. Teste fechado (contas pessoais)
Em **Teste fechado**, crie uma lista com pelo menos 12 testadores (contas Google), envie a mesma versão e peça que eles instalem pelo link e joguem. Depois de 14 dias seguidos com os 12 inscritos, o Play Console libera o pedido de **acesso à produção**, com um questionário sobre o teste.

### 11. Ficha da loja
Em **Crescimento › Presença na loja › Ficha principal da loja**, use o que está em `android/loja/`:

| Campo | Arquivo |
|---|---|
| Nome do app (até 30) | `titulo.txt` |
| Descrição curta (até 80) | `descricao-curta.txt` |
| Descrição completa (até 4000) | `descricao-completa.txt` |
| Ícone do app (512x512) | `icone-512.png` |
| Gráfico de destaque (1024x500) | `destaque-1024x500.png` |
| Capturas de tela do celular | `capturas/` (7, em 1080x1920, na ordem dos nomes) |
| Notas da versão | `novidades.txt` |

Categoria: **Jogos › RPG** (ou Estratégia). Os ícones e o gráfico de destaque saem da arte do jogo, em `tools/icones.html`.

A captura `1-titulo.png` ainda mostra a tela de entrada antiga (Entrar / Criar conta, de antes da v0.40): tire outra com os botões novos (**Jogar como convidado** e **Fazer login com o Google**) antes de usá-la. Na etapa **Avaliação** da ficha, a **Declaração de recursos de IA** pergunta se as imagens foram criadas ou editadas com IA: a escolha foi **Não rotular recursos**, porque o ícone, o destaque e as capturas são desenhados pelo próprio código do jogo. Se um dia entrar imagem gerada por IA, rotule-a.

### 12. Conteúdo do app (Política › Conteúdo do app)
- **Política de privacidade**: `https://SEU-DOMINIO/privacidade.html`.
- **Acesso ao app** (Detalhes do login): o jogo abre no **modo convidado** sem login nenhum ("Jogar como convidado"), mas comprar, conversar (chat, grupo, sussurro), trocar e usar o Mercado pedem uma conta Google vinculada, e o próprio formulário avisa que os revisores **não criam contas nem usam contas próprias**. Então responda que há partes restritas e dê uma **conta Google só para a revisão** (sem verificação em duas etapas): entre uma vez no jogo com ela e deixe o personagem criado e o tutorial feito. Em **Conteúdo do app › Detalhes do login**, adicione: nome `Google sign-in (review account)`, o e-mail e a senha dessa conta (digitados por você no Play Console; nunca no repositório) e, no campo de outras informações (tem de ser em inglês): "No login is needed to play: tap 'Jogar como convidado' (play as guest). Buying, chatting, trading and the player market need a linked Google account: on the title screen tap 'Fazer login com o Google' and sign in with the Google account above (its character is already created). The game has no password of its own."
- **Anúncios**: o app não tem anúncios. **ID de publicidade**: não usa.
- **Classificação do conteúdo** (questionário IARC), pelo que o código mostra: categoria **Jogo**. **Violência** contra criaturas fantásticas e também contra personagens com aparência humana (a raça Humanoide tem partes de aventureiro, lutador, monge e anão), em cenário fantástico, estilo pixelado, reações irrealistas, mostrada com frequência e de longe; **sangue ligeiro/limitado** (gotinhas vermelhas no Sangrar e em alguns golpes: `SFX_RAMP.blood` em `js/skillfx.js`), não "sem sangue"; sem guerra realista e sem inocentes indefesos; há personagens sinistros (fantasmas com esqueleto e caveira, as Ruínas Assombradas), então em **Medo**: elementos assustadores, raros. Sem sexualidade, jogos de azar, linguagem ofensiva, substâncias controladas ou humor ofensivo. **Compras digitais: sim**; **itens aleatórios ou compras baseadas em probabilidade: não** (desde a v0.40 nada que se compra com cristais ou com dinheiro depende de sorte: as poções da Loja de Cristais são as garantidas, 100% (Harmonia para selvagens, Soberana e Celeste para chefes), e o Pacote Inicial e as trilhas premium do Passe de Temporada e do Festival da Pesca dão ouro no lugar de poções); **troca entre jogadores com moeda comprada com dinheiro: sim** (Mercado de Jogadores e trocas com cristais). Os usuários interagem (chat e trocas); não compartilha localização.
- **Público-alvo**: 13 a 15, 16 a 17 e 18 anos ou mais (não marque menores de 13: a política de Famílias é bem mais restrita). Se a Google achar que o jogo atrai crianças, ela pode pedir ajustes.
- **Segurança dos dados**:

  | Tipo de dado | Coletado | Para quê |
  |---|---|---|
  | Informações pessoais › IDs de usuário (nome do personagem, nome de usuário interno e o identificador da conta Google) | sim, obrigatório | funcionalidade do app, gerenciamento da conta |
  | Mensagens › outras mensagens no app (chat, sussurros, denúncias) | sim, opcional (só de quem conversa) | funcionalidade do app; segurança e prevenção a fraudes (moderação) |
  | Informações financeiras › histórico de compras | sim, opcional (só de quem compra) | funcionalidade do app (entregar o que foi comprado); prevenção a fraudes |
  | Atividade no app › interações no app (progresso do jogo) | sim, obrigatório | funcionalidade do app |

  **Métodos de criação de conta**: **OAuth** (entrar ou vincular com a conta Google) e **Outro** (conta de convidado, criada sem dados de login: só um nome de usuário interno; convidado sem vínculo e sem jogar há 90 dias é apagado). O login com o Google pede só o identificador da conta (escopo `openid`): o jogo não recebe e-mail, nome nem foto, então nada disso entra na tabela. Nada é compartilhado com terceiros nem vendido; tudo trafega criptografado (HTTPS); o jogador pode pedir a exclusão (no jogo e em `https://SEU-DOMINIO/excluir-conta.html`). Nenhum dos quatro é processado só na hora ("efêmero"): todos ficam guardados. O endereço IP só é usado na memória, na hora, para limitar abusos: não é guardado nem registrado e não serve para saber o local, então não corresponde a nenhum tipo de dado da tabela. (Dado de algum tipo da tabela processado só na hora ainda teria de ser declarado no formulário, marcado como efêmero; a Google só não o mostra na página da loja.)
- **Exclusão de conta**: `https://SEU-DOMINIO/excluir-conta.html`.

### 13. Produção
Em **Produção**, escolha os países (Brasil, e outros se quiser: o jogo é só em português), envie a versão e use o **lançamento gradual** (por exemplo, 20% no começo). Acompanhe **Android vitals** (travamentos) e o registro do servidor nos primeiros dias.

## Como as compras funcionam

- O aparelho só **pede** a compra (Digital Goods API e Payment Request, `js/store.js`) e manda o `purchaseToken` para `POST /api/store/play`. O **servidor** pergunta à Google Play (Android Publisher API, com a conta de serviço) e só então entrega, **uma única vez por token** (tabela `purchases`). Depois o aparelho "consome" a compra para o pacote poder ser comprado de novo.
- **Pagamento pendente** (Pix, boleto): a compra fica guardada com a conta (`status = 'pending'`) e é entregue quando a Google aprovar, mesmo com o jogador fora do jogo: na hora, pelo aviso em tempo real; de hora em hora, pela conferência do servidor; ou quando o aparelho reenviar. O jogador recebe uma carta. Enquanto espera, a loja mostra o pacote como "Pagamento pendente" (a Play também não deixa comprar de novo o mesmo produto). Pagamento cancelado vira `canceled`, também com carta.
- **Confirmação na Play** (*acknowledge*): sem ela, a Google devolve o dinheiro em 3 dias. O servidor confirma ao entregar, registra (`acked`) e tenta de novo de hora em hora o que não deu certo (compra consumida no aparelho já conta como confirmada).
- **Estornos e reembolsos**: na hora pelo aviso em tempo real e de hora em hora pela lista de compras canceladas da Play (a Google mostra só os últimos 30 dias). Desde a v0.51 sai **tudo o que a compra deu**: os cristais, o que os prêmios entregaram (ouro, DNA, energia, itens, mesmo equipados, títulos e visuais), os dias e os cristais do dia do Passe de 30 Dias e, se a compra liberou o premium do passe ou de um evento, o premium e os prêmios premium já pegos. O que já foi gasto deixa o saldo negativo (cristais, ouro e DNA voltam a ser gastos quando chegam a zero). O jogador recebe uma carta com o que saiu.
- **Reembolso pelo painel da equipe** (v0.51, só administrador): Menu › Ajustes › Moderação › Jogador › Registros › Compras › **Reembolsar**. O servidor pede à Google o reembolso do pedido (com o acesso encerrado na hora; a assinatura para de renovar) e tira do jogo, na hora, o que a compra deu. Fica no histórico da moderação.
- **Pacote de uma compra por conta** (o Inicial, o do Apoiador): desde a v0.51 o servidor recusa o segundo e não o confirma na Play, que devolve o dinheiro em até 3 dias.
- **Passe de Temporada premium** (`passe_temporada`): produto comum; libera a trilha premium da temporada atual e +50% de XP até o fim dela; comprado de novo na mesma temporada, vira 150 cristais.
- **Premium de evento** (`passe_pesca`, `"eventPass": "festival_pesca"`): produto comum; libera a trilha premium da edição de agora; repetido ou fora da data, vira 150 cristais.
- **Assinatura mensal** (`assinatura_mensal`): o servidor confere o estado e a validade em `purchases.subscriptionsv2`, confirma e guarda até quando vale. A Google renova com o **mesmo token**: o aparelho reenvia a cada abertura, o servidor reconfere de hora em hora as que estão para vencer e, com os avisos em tempo real, na hora de cada renovação, cancelamento ou revogação. Cancelada, vale até o fim do período pago; revogada, acaba na hora. O primeiro pagamento pendente também fica guardado até a aprovação.
- **Dentro do app**: só o Chrome tem a cobrança da Play, então o app abre o jogo de preferência no Chrome. Se a cobrança não abrir (Play Store ou Chrome desatualizados), a loja avisa. **Fora do app** (navegador comum), os pacotes aparecem com o aviso de que a compra é só pelo app. No `npm run dev` ou com `STORE_TEST=1`, a compra é simulada, sem dinheiro.
- **Selos e promoções da Loja** (v0.47): os selos (bônus de cristais, melhor preço, % de valor, Mais comprado, 1 por conta e o prazo) são calculados pelo servidor; "Mais comprado" só aparece com 3 ou mais compradores diferentes nos últimos 30 dias, então no lançamento nenhum pacote tem. Para fazer uma **promoção**, ponha `promo` no pacote em `conteudo/loja.json` (`name`, `start` em AAAA-MM-DD, `days` de 1 a 60 e `extra`, o prêmio a mais, sem poção; formato no `CONTEUDO.md`) e publique o servidor: **nada muda no Play Console** (o preço é o mesmo e o prêmio a mais vem do jogo). Ganha quem compra dentro das datas, pela hora da compra que a Google informa (o Pix aprovado depois também, se a compra foi feita nas datas); num estorno, os cristais da promoção saem junto.
- **Avisos em tempo real** (`POST /api/play/rtdn?token=...`): o aviso só diz qual compra mudou; o servidor sempre pergunta à Google de novo. Compra que o aparelho ainda não mandou fica esperando ele (sem a conta, não há a quem entregar; sem confirmação, a Google devolve o dinheiro).

## Variáveis de ambiente

| Variável | Para quê |
|---|---|
| `PLAY_PACKAGE` | nome do pacote Android (o mesmo do app) |
| `PLAY_SERVICE_ACCOUNT_FILE` / `PLAY_SERVICE_ACCOUNT` | chave JSON da conta de serviço (arquivo ou texto) |
| `PLAY_RTDN_TOKEN` | segredo da URL dos avisos em tempo real (`/api/play/rtdn?token=`) |
| `ANDROID_PACKAGE` | pacote para o `assetlinks.json` (se não for dado, usa `PLAY_PACKAGE`) |
| `ANDROID_CERT_SHA256` | impressões SHA-256 dos certificados (assinatura do app e upload), separadas por vírgula |
| `RESPONSAVEL`, `CONTATO_EMAIL` | quem responde pelo jogo e o e-mail de contato, nas páginas legais |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | o cliente OAuth "Aplicativo da Web" do login com a conta Google (passo 1); a chave secreta nunca no repositório |
| `GOOGLE_REDIRECT_URI` | o endereço de volta do login, igual ao cadastrado no cliente (`https://SEU-DOMINIO/api/auth/google/callback`); sem ela, vale o endereço com que o aparelho chegou |
| `ADMIN_USERS` | nomes de usuário que viram administradores (o de cada conta aparece em Menu › Ajustes › Conta) ou, desde a v0.47.1, nomes de personagens que já existem (desde a v0.51, só para o primeiro administrador); o cargo fica gravado no banco |
| `STORE_TEST=1` | compras simuladas (sem dinheiro) num servidor que não é o de desenvolvimento |

No GitHub (Actions): variáveis `BEAST_HOST`, `ANDROID_PACKAGE` e, se a chave tiver outro apelido, `ANDROID_KEY_ALIAS`; segredos `ANDROID_KEYSTORE_PASSWORD` e `ANDROID_KEYSTORE_BASE64`.

## Revisão jurídica
Os textos de `privacidade.html` e `termos.html` foram escritos para o jogo como ele é, mas não substituem um advogado. Antes de lançar, peça uma revisão de:
- **LGPD** (Lei 13.709/2018): a política, o canal de contato (encarregado de dados) e os prazos de guarda.
- **ECA Digital** (Lei 15.211/2025, em vigor desde março de 2026): traz regras para produtos digitais que crianças e adolescentes provavelmente usam, como verificação de idade, ferramentas de supervisão dos pais e a proibição de caixas de recompensa. O Beast Arena não vende caixas de recompensa: o que se compra é fixo e, desde a v0.40, nada que se compra com cristais ou com dinheiro depende de sorte (as poções da Loja de Cristais docilizam com certeza, e os pacotes e as trilhas premium dão ouro no lugar de poções). Mostre ao advogado o que sobra: os jogadores ainda podem comprar poções comuns (que funcionam na sorte) uns dos outros com cristais, no Mercado de Jogadores e nas trocas, e confirme o que se aplica a isso, ao cadastro (hoje sem verificação de idade), ao chat e às compras de menores.
- **Código de Defesa do Consumidor**: informações de preço, cancelamento da assinatura e reembolsos (na Play, os reembolsos seguem as regras da Google).

## Cuidados
- A chave da conta de serviço, a chave secreta do cliente OAuth (`GOOGLE_CLIENT_SECRET`), a chave de upload (`.jks`) e as senhas nunca entram no repositório. Guarde a chave de upload fora do GitHub também; se ela se perder, a Play deixa pedir uma nova (Integridade do app › Assinatura de apps › pedir a redefinição da chave de upload).
- Nunca entregue nada com base no que o aparelho diz ter comprado: só o servidor, depois de conferir na Play, entrega.
- Mudou um pacote em `conteudo/loja.json`? Crie um produto novo na Play em vez de reaproveitar um id com conteúdo diferente, para não confundir quem já comprou.
- Faça cópias de segurança da pasta `data/` fora do servidor também.
