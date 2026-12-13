# CLAUDE.md — adapt2learn-frontend

Contexto para o Claude Code trabalhar neste repositório: o **frontend web** da
plataforma Adapt2Learn.

O backend é um repositório separado (`adapt2learn`) com o seu próprio
`CLAUDE.md`. **O contrato entre os dois é a fronteira mais cara deste código** —
foi mexendo num lado sem ler o outro que apareceram as regressões mais graves.
Se você tem os dois em disco (`../adapt2learn`), leia os dois. Se você é uma
thread de Projeto na nuvem, você **não** tem o outro repositório: trate a seção
[Contrato com o backend](#contrato-com-o-backend) como a única fonte que você
tem, e diga explicitamente quando um achado precisa ser confirmado lá.

## A plataforma: o que é, e para quem

**Adapt2Learn é a plataforma que leva desafios educacionais personalizados para
dentro de jogos digitais.** Ela não é o jogo, e este repositório não é a
plataforma inteira: é a camada por onde as pessoas entram.

Três públicos, com necessidades opostas, na mesma base de código:

| público                 | o que faz aqui                                                                    | o que isso exige                                                                                                                                                   |
| ----------------------- | --------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Aluno**               | login, seleção de jogo, aquecimento, questionário, relatório                      | primeiro paint rápido em escola com internet ruim; páginas _eager_; alternativa do **tipo que o jogo declara** (hoje, numérica); nada que dependa de leitura longa |
| **Professor**           | `/creation`: upload de documentos, geração de exemplos, banco de word-challenges  | tolerância a erro de digitação e acento; retorno visível de operação demorada                                                                                      |
| **Pesquisador / admin** | `/admin`: alocação, ativação de onda, banco de palavras, métricas, personalização | não contaminar braço de estudo; carregado _lazy_, para não entrar no bundle do aluno                                                                               |

**O público do aluno é a restrição que manda em tudo.** São **menores**, em dois
estudos em campo:

- **Gael** — ensino médio, 61 alunos, E.E. Messias Pedreiro (Uberlândia/MG).
- **Maze Revolution** — numeracia acessível, **16 participantes com Síndrome de
  Down**, desenho intrassujeitos de 12 semanas.

Duas regras saem disso, e nenhuma é preferência de estilo:

1. **A alternativa tem de ser do tipo que o jogo declara**
   (`alternativas_aceitas`, ADR 0014 do backend). Os jogos de hoje declaram só
   numérica: para eles, uma alternativa com texto **não aparece —
   silenciosamente, sem erro** — e o item vira pergunta sem resposta visível na
   tela do aluno. Gerar item com alternativa em texto ainda espera decisão do
   Matheus (passo 5 da ADR 0014).
2. **Dado de aluno é dado de menor.** Nada de nome, data de nascimento ou uid em
   log, comentário, fixture de teste ou mensagem de commit. Sintético sempre.

E uma consequência que é fácil não ver: **velocidade é acessibilidade aqui**,
não performance. Uma tela que só funciona rápido não funciona.

## As três fronteiras desta plataforma

```
┌─────────────────────────┐        ┌──────────────────────────┐       ┌───────────────┐
│  adapt2learn-frontend   │  /api  │   adapt2learn (backend)  │       │  os jogos     │
│  SPA React + Vite       │ ─────► │   FastAPI + Firestore    │       │  Unity/WebGL  │
│  aluno · professor ·    │  HTTP  │   auth, sessões, itens,  │       │  bundles      │
│  admin  ← você está aqui│ ◄───── │   eventos, personalização│ ◄──── │  externos     │
└─────────────────────────┘  JSON  └──────────────────────────┘ /api  └───────────────┘
            │                                                              ▲
            └──────────────── navegação completa + query string ───────────┘
```

1. **Daqui para o backend, por HTTP** — tudo em `src/api/`. Ver
   [Contrato com o backend](#contrato-com-o-backend). O contrato está em
   `contrato/openapi.json`, copiado do backend, e `npm run typecheck` confere
   `src/api/` contra ele. **As chamadas feitas de dentro de componentes não são
   conferidas** (ver a seção).
2. **Daqui para o jogo, por query string** — ver
   [Contrato com os jogos](#contrato-com-os-jogos). Renomear um parâmetro quebra
   bundles externos que não acompanham este repositório.
3. **Do jogo para o backend, direto** — o jogo busca item e registra resposta na
   API sem passar por aqui. Você não está nesse caminho, e é por isso que um bug
   de item não se conserta nesta base.

O que **não** está aqui: os jogos (bundles externos servidos em `/games/**`), a
geração de questões, o EduKG, o I-GPLATO e toda a camada de pesquisa. Isso é do
backend, e lá há uma trava de CI que separa pesquisa de plataforma.

## As threads do Projeto, e o papel desta

**O que está sendo decidido, em 06/12/2026:** o time de agentes deixou de rodar
por tarefa agendada e passa a viver como **threads de um Claude Project**, com
um coordenador distribuindo. A unidade mudou — execução de cron é curta e sem
memória; uma thread persiste e acumula o conhecimento do repositório que cada
execução reaprendia do zero.

Para você isso significa uma coisa: **este arquivo é a entrada da thread.**
Antes, o contrato chegava pelo prompt do cron, por caminho absoluto no Mac do
Matheus. Uma thread na nuvem tem só este repositório.

O retrato oficial do time (o mesmo do contrato do backend,
`docs/TIME_DE_AGENTES.md`; estrutura aprovada pelo Matheus em 13/12/2026,
adapt2learn#658):

| thread                | repositório                       | faz                                                                                                                                           | não faz                                          |
| --------------------- | --------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------ |
| **Coordenador**       | os dois                           | roteia o trabalho, libera issue de código vivo, leva ao Matheus os cards da faixa 3                                                           | implementa ou revisa                             |
| **Produto**           | os dois                           | escreve a issue com a linha de valor e o critério de aceite (postura de requisitos)                                                           | libera a própria issue                           |
| **Backend**           | `adapt2learn`                     | implementa com autoauditoria                                                                                                                  | revisa ou libera                                 |
| **Frontend** ← esta   | `adapt2learn-frontend`            | implementa com autoauditoria → **[`docs/TIME_NO_PROJETO.md`](docs/TIME_NO_PROJETO.md)**                                                       | revisa ou libera                                 |
| **Revisor**           | os dois                           | audita e mergeia a PR, item a item                                                                                                            | triagem, CI da `main`                            |
| **Guardião da linha** | os dois                           | dono do CI da `main`, do smoke e dos alunos simulados na homologação; libera bug e lacuna; com a linha vermelha, trava merges e abre o revert | implementa feature                               |
| **Arquitetura**       | os dois                           | ADR com número e alternativa recusada; desenha a forma, não escreve código                                                                    | revisa a implementação do próprio desenho        |
| **Pesquisa** (aberta) | `adapt2learn`, camada de pesquisa | implementa issue de pesquisa; o critério de aceite é resultado de estudo, não CI verde                                                        | liga variante em escola com estudo sem o Matheus |
| **Avaliação**         | `adapt2learn`                     | roda a bateria de alunos simulados e escreve a régua antes do resultado                                                                       | avalia o método que ela mesma escreveu           |

Segurança, acessibilidade e operação deixam de ser posturas que a thread
aciona quando lembra: viram rotinas semanais, uma por semana, com a saída em
issue.

**Tudo o que o time faz gera valor para o cliente** (Matheus, 09/12/2026;
princípio 12 do `CLAUDE.md` do backend). Aluno, professor, coordenação,
escola ou pesquisador: toda issue e toda PR diz, em **uma linha**, que valor
entrega e para quem (`**Valor:** <para quem> — <o quê>`). Refatoração, teste,
infra e decisão de arquitetura entram pelo que destravam ou protegem para o
cliente. Se não dá para escrever a linha, a issue não está pronta: volta como
pergunta.

**Issue nova entra com `triagem`, e bug não espera o Matheus.** A cada rodada
de revisão de PRs (30 min), o QA varre **toda issue aberta sem
`pronto-para-implementar`** dos dois repositórios, e não só as com `triagem`:
plausível e sem gatilho da faixa 3 da ADR 0005 do backend vai para
`pronto-para-implementar`; o que bate gatilho vira `escala-matheus` e o QA
avisa o coordenador na hora, que leva ao Matheus; vaga fica com comentário.
Ninguém libera a issue que abriu: a do QA é liberada pelo coordenador ou pelo
Matheus. Achado de segurança deste repositório, que é público, continua indo
como issue no backend. (#154 do backend; Matheus, 08/12/2026, 13h44 BRT)

**Passo do Matheus feito fecha a issue na hora.** Quando um passo de issue com
`passo-do-matheus` ou `escala-matheus` é concluído (o Matheus confirma no chat
ou numa thread), a thread que acompanhou fecha a issue ou tira o rótulo no
mesmo momento, com um comentário do que foi feito e de como foi conferido; o
que sobrar fica escrito, com dono. A varredura diária do QA confere esses dois
rótulos contra o histórico e, na dúvida, pergunta à thread de produto. Assim o
quadro do Telegram mostra só o que ainda depende dele. (Matheus, 11/12/2026;
mesma regra no `CLAUDE.md` do backend)

**Leia [`docs/TIME_NO_PROJETO.md`](docs/TIME_NO_PROJETO.md) antes de entregar
qualquer coisa** — é lá que estão os dois tipos de mudança (só-teste vira PR e o
revisor mergeia; código vivo também, pelos portões da ADR 0005 do backend, e
escala ao Matheus só pela criticidade), os guarda-corpos e cada checklist. **As
seis** valem também no backend: o risco é dos dois lados. Com as três que vivem
em threads próprias — revisor técnico, analista de qualidade e arquiteto de
soluções —, o time tem nove posturas, e sete valem nos dois repositórios.

A que mais engana é **acessibilidade**. Metade dela não está nesta base: quem
decide _o que o aluno lê e calcula_ é o backend, na geração. Achado de geração
você relata e manda para a thread de backend — não compensa na interface.

## O tamanho e o corte do bundle

SPA em React: 70 arquivos, ~9.1k linhas em `src/`.

O corte que importa: as páginas do **aluno** são _eager_ e as de **admin** são
_lazy_ em `App.jsx` — MUI, Recharts, react-select e react-dropzone **nunca**
entram no bundle inicial do aluno. Esse corte é acessibilidade, não
micro-otimização: o aluno abre a plataforma numa escola com internet ruim.

## Stack & comandos

- **React 18** + **react-router 6** + **Vite 8** (migrado do CRA; sobrou coisa
  da era CRA — ver [Cuidados](#cuidados--não-confie-cegamente)). Node **22.x** no CI.
- **MUI 7** + Emotion nas telas de admin. As telas do aluno usam o kit próprio
  em `src/components/ui/` sobre `src/theme/tokens.js` — não misture os dois num
  componente novo sem motivo.
- **Firebase só Auth e Storage.** `firebase/firestore` não é importado em lugar
  nenhum, e isso é decisão de arquitetura: `firestore.rules` no backend nega
  todo acesso de cliente. **Todo dado passa pela API.** Se você se vir
  precisando do Firestore no cliente, o endpoint que falta é no backend.
- vitest · eslint 10 (flat config) · prettier.

```bash
npm run dev          # Vite em :3000 (strictPort), com proxy de /api e /games
npm test             # vitest run
npm run lint         # baseline hoje: 0 erros, 4 warnings de react-refresh
npm run format:check
npm run typecheck    # src/api/ contra contrato/openapi.json (tsconfig.api.json)
npm run contrato:tipos  # regenera src/types/api.d.ts a partir do contrato
npm run build        # saída em build/ — NÃO dist/; firebase.json aponta para build
```

`.env.local` (não commitar): `VITE_API_BASE_URL` aponta o app para outro
backend; `DEV_PROXY_API_TARGET` / `DEV_PROXY_GAMES_TARGET` trocam o alvo do
proxy do dev server. A chave web do Firebase de produção (`src/firebaseConfig.js`) está no fonte
de propósito, e é o padrão quando nenhuma `VITE_FIREBASE_*` é definida (a
homologação define as quatro) — chave web de Firebase é pública por construção, e o que protege
os dados são as rules (que negam tudo) mais a verificação de token no backend.

## Arquitetura

```
src/
  api/                 fronteira com o backend — leia esta pasta primeiro
  auth/ProfileContext  estado de auth + /me, carregado UMA vez por sessão
  components/
    PrivateRoute       exige login e, opcionalmente, papel
    PersonalizationPanel  liga/desliga a personalização e roda o dry-run
    ui/                kit próprio (Button, Card, Field, Alert, AppShell…)
  pages/               telas do aluno
    admin/             plano de controle do estudo
    teacher/           área de criação
  theme/               tokens + muiTheme + ThemeContext (claro/escuro)
  utils/contentOptions catálogo disciplina→subárea e oferta da escola
  constants/schools    séries (as escolas vêm de GET /schools)
```

Duas regras que o código já segue e que é fácil quebrar sem perceber:

1. **`/me` é carregado uma vez, no `ProfileProvider`** — não refaça `/me` no
   `useEffect` de uma página. E o `loading` de lá é **derivado dos dados**, não
   uma flag setada em efeito: existe um render entre o Firebase resolver o
   usuário e o efeito de `/me` começar, e uma flag ainda falsa nesse render
   fazia o `PrivateRoute` com `roles` mandar professor/admin para `/` num F5.
2. **Toda rota autenticada passa pelo `PrivateRoute`**; as de professor/admin
   também exigem papel (`TEACHER_ROLES`). Esconder um caminho na tela não
   afrouxa nada — quem recusa de fato é a API.

## Contrato com o backend

Tudo em `src/api/`. Convenções que valem para qualquer chamada nova:

- **`httpClient.js` é o único lugar que fala `fetch`.** Ele anexa o
  `Authorization: Bearer <idToken>` do Firebase, põe `Content-Type: application/json`
  quando o corpo é string (FormData fica intacto) e converte `!ok` em
  **`ApiError` com o `status` HTTP preservado** — é o que deixa quem chama
  distinguir "não cadastrado" (404) de "backend fora" (5xx) sem inspecionar
  mensagem. `mapApiError` traduz 401/403/404/502 para português.
- **`studyApi.js` tem um parser próprio, e isso é intencional.** O backend
  devolve `detail` como **objeto** nos 409 (`planned_date`/`effective_date`
  quando é calendário, `offending_uids` quando é domínio de controle). O
  `parseJsonOrThrow` comum interpola esse objeto na mensagem e produz
  `"[object Object]"`; o parser de lá preserva o objeto em `err.detail` para o
  diálogo mostrar qual é a divergência. Não "simplifique" unificando os dois.
- **`events.js` é best-effort por design.** Analytics nunca pode quebrar nem
  atrasar o fluxo do aluno: falha vira `console.warn`, a Promise sempre
  resolve, e quem chama **não deve aguardá-la** antes de navegar (`keepalive`
  garante o envio no unload).
- **`wordChallengeNormalize.js` existe para não derrubar render.** A API já
  devolveu `pedagogical` como string e como objeto, e `id` como `id` ou `_id`;
  a lista já veio como array e como `{items|challenges|results|data}`. Normalize
  na entrada, não no JSX.

### O contrato é um arquivo, e a fronteira é checada

A superfície do backend não é mais uma lista escrita à mão aqui: é
**`contrato/openapi.json`**, cópia do que o backend publica, com o commit de
origem em `contrato/ORIGEM`. (A lista manual que existia já estava errada: citava
`/builds/{op}/status`, que nada chama, e não citava `/signup`, `/warmup_example`
nem `/evaluate_responses`, que são chamados.)

- `npm run contrato:tipos` gera `src/types/api.d.ts` com
  [openapi-typescript](https://openapi-ts.dev/). Gerado: não edite à mão, e o
  prettier o ignora.
- `src/types/contrato.d.ts` traduz as rotas para o formato em que o frontend
  chama (sem `/api`, `{parametro}` vira texto, query string opcional) e expõe
  `CaminhoDaApi<M>`, `CorpoDe<rota, M>`, `RespostaDe<rota, M>` e `QueryDe<rota, M>`.
- `apiFetch` e `apiJson` recebem `CaminhoDaApi<M>`, com `M` vindo de
  `options.method`. `npm run typecheck` (`tsconfig.api.json`: `checkJs` só em
  `src/api/`, sem os testes) roda no CI e recusa caminho que não existe, método
  que a rota não aceita, e corpo ou query com campo errado onde a função está
  anotada com `CorpoDe`/`QueryDe`.
- **A própria checagem é testada.** `src/api/contrato.typecheck.js` (não
  importado, não entra no bundle) lista chamadas que têm de compilar e chamadas
  que têm de falhar, marcadas com `@ts-expect-error`. Se a tipagem afrouxar, a
  marca sobra e o typecheck fica vermelho. Caso novo de "isto não pode passar"
  entra lá.
- **Atualizar o contrato é sempre um PR**: copie o arquivo do backend, escreva o
  commit em `contrato/ORIGEM`, rode `contrato:tipos` e `typecheck`. O CI recusa
  o PR em dois casos: os tipos gerados não batem com o arquivo
  (`npm run contrato:checar`, que é `openapi-typescript --check`), ou `src/api/`
  deixa de compilar contra o contrato novo (`npm run typecheck`).

### Quando o backend quebra o contrato de propósito

O CI do backend (`contrato.yml`, oasdiff `breaking`) recusa PR que remove
campo, troca tipo ou renomeia rota. Ele só deixa passar com o rótulo
**`quebra-contrato`** e com o corpo citando o PR daqui que acompanha
(`adapt2learn-frontend#N`). Então a quebra tem sempre **dois PRs**, e este lado
tem um papel definido:

1. **O PR daqui vem primeiro.** Ele copia o contrato novo, regenera os tipos e
   ajusta `src/api/` até o typecheck passar. O CI daqui é o que prova que o
   frontend aguenta a mudança.
2. **A ordem de merge importa por causa do deploy.** Os dois repositórios
   publicam sozinhos ao entrar na `main`. Se o frontend deixa de usar um campo,
   ele entra primeiro, e funciona com o backend velho e com o novo. Se o
   frontend passa a exigir algo que só o backend novo tem, é o backend que
   entra primeiro. O PR daqui diz no corpo qual dos dois é.
3. **Os jogos não têm PR para citar.** Quebra que alcance rota chamada pelos
   jogos (`/word-challenges`, `/puzzles`, `/igplato/answer`…) é decisão do
   Matheus, mesmo que este lado passe.

`scripts/checar_contrato_api.py`, no backend, **não** ficou redundante. Ele lê
o fonte inteiro do frontend, inclusive as chamadas de dentro de componentes que
o typecheck não alcança. Enquanto houver chamada fora de `src/api/`, os dois se
completam.

O que **não** é conferido, e precisa estar na sua cabeça:

- **Chamadas de dentro de componentes.** Boa parte das chamadas ainda está em
  `pages/` e `components/`, fora de `src/api/`, e o typecheck não olha para
  `.jsx`. A regra "chamada nova entra em `src/api/`" é o que faz a rede crescer.
- **Parâmetro de caminho não para em `/`.** `${string}` casa qualquer texto, então
  `/games/${id}/deploys` com `DELETE` passa porque `DELETE /games/{game_id}` existe.
- **Resposta sem `response_model` no backend sai genérica** (`{[key]: unknown}`):
  aí `RespostaDe` não ajuda, e a normalização em `src/api/` continua necessária.

Um endpoint renomeado no backend continua só aparecendo em runtime se a chamada
estiver num componente. Foi essa classe de falha que produziu o incidente em
aula do piloto do Gael. Se você for mexer em rota, mexa nos dois repos no mesmo
passe.

## Contrato com os jogos

- O jogo é aberto por **navegação completa** (`window.location.href`), não por
  rota de SPA — ver `redirectToGame` em `pages/Warmup.jsx`.
- Os parâmetros vão na query string: `user_id`, `school_id`, `game_id`,
  `discipline`, `subarea`, `session_number`. **Renomear qualquer um desses
  quebra os bundles externos**, que são versionados em outro lugar e não
  acompanham este repo.
- **`user_id` é o uid do aluno, e ele viaja numa URL.** Fica no histórico do
  navegador, pode sair no `Referer` para o domínio do jogo, e o aluno consegue
  editá-lo. Duas consequências: não acrescente identificador novo aí sem
  decisão explícita, e **nunca** trate esse valor como prova de identidade —
  quem responde por identidade é o token no header, conferido no backend.
- Jogos que usam Word Challenges em runtime leem esses parâmetros com
  `api/wordChallengesGameBridge.js` (`parseWordChallengeGameParams`).
- Em produção o Firebase Hosting reescreve `/api/**` para o Cloud Run e
  `/games/**` para a function `serveGame` (`firebase.json`). Em
  desenvolvimento esses rewrites não existem: o proxy do `vite.config.js` os
  replica, e como a requisição sai do Node não há preflight nem CORS.
- Os bundles vivem no bucket do Storage e **não entram no build** (ADR 0009 do
  backend, #184 passo 4): `/games/**` cai sempre na `serveGame`, que serve do
  bucket a versão imutável (`games/<id>/<versao>/`) e o apelido
  (`games/<id>/`). `public/games/` fica vazio em todo lugar.
- **O jogo abre pelo `caminho` versionado** que `GET /games` resolve pela escola
  do token. `caminhoParaAbrir` (`utils/urlDoJogo.js`) sonda a pasta com um HEAD
  (`utils/sondaDoJogo.js`, 3 s) e recua para o `path` (o apelido) quando o
  `caminho` falta, é inválido ou a versão não responde.
- **O `user_id` só sai da URL quando o jogo diz que não o lê** (ADR 0016 do
  backend, passo 2, #204). Antes de navegar, a SPA lê o `parametros_lidos`
  do `game.json` da pasta que vai abrir (`parametrosLidosDoJogo` em
  `utils/sondaDoJogo.js`, mesma origem, 3 s) e `parametrosParaOJogo`
  (`utils/urlDoJogo.js`) tira o `user_id` só se a lista é válida e não o
  contém. Sem manifesto, lista inválida, erro ou prazo estourado: os seis,
  como antes. Os outros cinco vão sempre. Vale no `GameSelect` (sem
  aquecimento) e no `Warmup`.

## CI & deploy

- `.github/workflows/ci.yml` — `npm test` + lint + `format:check` +
  `contrato:checar` + `typecheck` + build + `carga:checar` (teto da carga
  inicial do aluno: entrada **e** modulepreload do `build/index.html`, ver
  `scripts/carga-inicial.mjs`; medir só o chunk de entrada engana). Dispara em **`pull_request`
  (qualquer base)** e manualmente.
- `.github/workflows/sync_deploy.yml` — testa, builda e publica no Firebase Hosting de **produção**, **só a partir de
  uma tag da homologação conferida** (#181, ADR 0013 do backend, passo 4b).
  O Run workflow pede `tag` (`homolog-AAAA-MM-DD.N`, criada pelo job
  `tag (homologação)`), e o primeiro job (`scripts/promover-por-tag.mjs`)
  recusa antes de qualquer build se: o nome não tem o formato, a tag não é
  anotada, a mensagem não cita `run_id` e `backend_sha`, o run citado não é um
  `deploy_homologacao.yml` verde com E2E verde no sha da tag, ou o backend em
  produção (`GET /api/versao`) não está no `backend_sha` nem num descendente
  dele (comparação na API do backend com o secret opcional
  `BACKEND_LEITURA_TOKEN`; sem ele, só a igualdade vale). O checkout e o
  build são do sha da tag, nunca da ponta da `main`, e o `<meta name="version">`
  sai com ele (`A2L_VERSAO_SHA`). **Por enquanto, só pelo Run workflow do
  Matheus** (adapt2learn#275); com a variable `PRODUCAO_AGENDADA=on` volta o
  agendamento de 07:17 BRT (repescagem 07:47), que pega a tag mais nova e só
  publica se o site ainda não serve aquele sha. Agente nenhum dispara
  produção. **Paridade** (adapt2learn#589): o job `paridade` compara as
  variables (`scripts/paridade-de-ambientes.mjs`) e o GCP dos dois projetos
  (script do backend) e para o build se faltar na produção algo que a
  homologação tem; "não lida" não bloqueia, e o input `seguir_sem_paridade`
  segue mesmo assim (no `deploy_servegame`, só as variables). **Trava dos jogos** (#184 passo 4): antes do build, o
  `scripts/trava-dos-jogos.mjs` bloqueia o deploy se algum jogo não tem a
  versão ativa copiada (`.publicada`) ou se ela não abre pelo site (a
  `serveGame` versionada não está no ar). O build não leva mais os jogos.
- `.github/workflows/deploy_homologacao.yml` — publica a `main` na
  **homologação** às 06:17 e 18:17 BRT (repescagem 30 min depois), só com
  novidade, ou na hora pelo Run workflow (projeto GCP separado, só dado sintético): Hosting e a
  `serveGame` de `functions/`. Entra por Workload Identity e é pulado
  enquanto `vars.STAGING_WIF_PROVIDER` não existir.
  Só ele define `VITE_AMBIENTE=homologacao`, que liga a faixa "Homologação ·
  dado sintético · versão" no topo (front #154; `src/workflows.test.js`
  confere). Em todo build, a versão fica em `<meta name="version">` e num
  `console.info`.
  Antes do Hosting, o lote copia a versão ativa de cada jogo para a pasta
  versionada do bucket da homologação (`copiar-versoes-ativas.mjs --aplicar`,
  #184 passo 4), e o E2E testa o jogo abrindo por ela.
  Depois do deploy **e** do E2E verdes, o job `tag (homologação)` cria a tag
  anotada `homolog-AAAA-MM-DD.N` no sha publicado, com `run_id` e o
  `backend_sha` que o E2E testou (lido em `GET /api/versao` antes e depois do
  Playwright; se mudou ou é desconhecido, não marca). É o único job com
  `contents: write` (`scripts/tag-da-homologacao.mjs`, #180, ADR 0013 do backend).
  Preparação e variables: `docs/HOMOLOGACAO.md` do backend.
- `.github/workflows/deploy_servegame.yml` — publica a function `serveGame`
  de **produção** como `servegame@` (só manual; confere o hash do
  `functions/index.js`). Backend #185.
- **E2E da homologação** (front #82) — job `e2e (homologação)` do
  `deploy_homologacao.yml`, depois do deploy: Playwright (`@playwright/test`
  fixado, só Chromium, 1 worker) abre a homologação como aluno e professor
  sintéticos da semente do backend (`e2e/*.spec.js`): aluno até
  o jogo (os seis parâmetros na URL), professor na área de criação, aluno
  barrado em `/creation`, `/admin` e `/turma`, professor que cria turma e
  aluno que entra com o código (#129; no mesmo teste, o aluno sem escola entra
  pela primeira vez por ele e vê a grade sem recarregar, #136, conta
  `aluno-sem-escola`, que o smoke do backend devolve ao estado da semente), e aluno da escola com oferta restrita
  que só vê os jogos dela (#132, conta `aluno.oferta.sintetico`, mesma senha do aluno). E uma partida inteira no jogo de mentira da semente (`jogoSinteticoHomologacao`, #202, adapt2learn#473; `E2E_JOGO_PARTIDA_ID` troca o id): a página do jogo marca a partida, cada chamada e cada alternativa com `data-testid` (`MARCAS_DA_PARTIDA` em `scripts/e2e/regras.mjs`), e o teste reprova chamada fora de 2xx, alternativa não numérica ou partida que não termina; sem o jogo ou sem a marca, é pulado com aviso. Mais três, com as contas
  `coordenacao.sintetica` e `admin.sintetico`: a coordenação vê a equipe em
  "Minha escola", convida um e-mail sintético único por execução e remove o
  convite (#130); o admin da plataforma, em Administração → Escolas, vê a
  ativação da `escola-sintetica-piloto` recusada sem termos, registra os termos
  e a ativa (#131; a semente devolve essa escola a Piloto sem termos, e sem isso
  o teste falha dizendo que é preciso semear); e a guarda de papel da
  coordenação (entra em `/turma`, `/turmas` e `/escola`, não em `/creation` nem
  `/admin`) e do professor (sem "Minha escola", barrado em `/escola`, #133). Cada execução deixa uma turma `E2E <run>`
  na escola sintética: não há rota para desativar turma, e a limpeza é do backend. Antes do
  Playwright, o job devolve o aluno sem escola e a escola de piloto ao estado
  da semente com os scripts do próprio backend (`resetar_aluno_sem_escola`,
  `resetar_escola_piloto`, #195), senão o lote seguinte falha nesses dois casos
  e não sai tag `homolog-*`. Precisa do secret `BACKEND_LEITURA_TOKEN`
  (`contents: read` no backend) e de escrita no Firestore da homologação para a
  `STAGING_DEPLOY_SA`; sem o secret, avisa e segue. **Como ligar:** no environment
  `homologacao` deste repositório, os secrets `HOMOLOG_SENHA_ALUNO`,
  `HOMOLOG_SENHA_PROFESSOR`, `HOMOLOG_SENHA_COORDENACAO` e `HOMOLOG_SENHA_ADMIN`
  (as senhas da semente) e a variable de repositório
  `STAGING_E2E=on`. Opcionais: `STAGING_E2E_URL` (padrão
  `https://<projeto>.web.app`) e `STAGING_E2E_JOGO_ID` (jogo real publicado
  lá, id alfanumérico; o da semente tem hífen e a `serveGame` recusa). **Sem
  trace, sem vídeo e sem relatório HTML**: o retrato da página guarda o valor
  do campo de senha, e o repositório é público; em falha sobem só os `.png`.
  A produção só aceita uma tag cujo run teve o E2E verde (#181). Fora do `ci.yml` de propósito, e o vitest não carrega `e2e/`.
  Na mão: `E2E_BASE_URL=… E2E_ALUNO_SENHA=… E2E_PROFESSOR_SENHA=… E2E_COORDENACAO_SENHA=… E2E_ADMIN_SENHA=… npx playwright test`.
- `.github/workflows/deploy_game.yml` — publica a versão de **um** jogo
  (`workflow_dispatch`, recebe `game_id` e `version`) no bucket: a pasta
  imutável e o apelido. Não builda nem republica a SPA **quando a trava dos
  jogos passa**; enquanto ela não passa (a produção ainda serve os jogos pelo
  Hosting, cujos estáticos ficam na frente do rewrite), republica o Hosting com
  os apelidos, como antes da #81. Antes de publicar, confere o `game.json` da
  versão (ADR 0012 passo 4, #162; `scripts/manifesto-do-jogo.mjs`) contra
  `contrato/game.schema.json` e o recorte `contrato/jogo.openapi.json`, ambos
  copiados do backend: inválido recusa o run; sem manifesto, publica com aviso.
  A seção `ia` (personagens de IA, ADR 0015) segue o esquema, e um
  `ia.agentes[].id` repetido também recusa (o esquema não expressa isso).
  Se o `alternativas` do manifesto diverge do input `alternativas_aceitas`
  (o cadastro do jogo; padrão `numerica`, porque o run não tem token da API),
  o run só avisa no resumo (ADR 0014 passo 2, #183). O admin da plataforma
  vê e edita `alternativas_aceitas` na tela do jogo (`utils/edicaoDoJogo.js`).
  E recusa a versão se um JSON de `StreamingAssets/` (servido a quem abre o
  jogo) tem campo de chave preenchido (`scripts/recusar-chave-no-jogo.mjs`,
  ADR 0015 passo 1, #186) ou de dado pessoal (e-mail, nascimento, documento,
  e nome junto deles; adapt2learn#469); o resumo diz o arquivo e o campo,
  nunca o valor. A cópia das versões ativas passa pelos mesmos portões.
- `.github/workflows/observar_rede_dos_jogos.yml` — abre jogos pedidos na
  **homologação** como o aluno sintético e escreve no resumo o que cada um
  pediu à API (método, caminho normalizado, status; sem corpo, query nem uid),
  bloqueando `/api/` fora da homologação e host da produção (adapt2learn#401).
  Diz também, por chamada, se o `school_id` enviado é igual, diferente ou
  vazio em relação à escola da conta (adapt2learn#118), sem o valor; abre a
  pasta versionada só se ela responder, como a SPA.
  Só manual, sem veredito; config própria (`playwright.observar.config.js`,
  `e2e/observar/*.obs.js`), fora do E2E do lote. Ausência de chamada não prova
  código morto.
- `.github/workflows/copiar_versoes_ativas.yml` — copia a versão ativa de
  **todos** os jogos para `public/games/<id>/<versao>/`, numa execução (#84,
  pré-requisito do passo 4 da adapt2learn#184). Só manual. Os inputs são
  `ambiente` (homologação, que é o padrão, ou produção) e `aplicar`
  (desmarcado = **ensaio**, só lista). A versão ativa é a que tem o mesmo
  conteúdo do apelido `public/games/<id>/`, comparada com as versões já
  publicadas e com os ZIPs, sem ler o Firestore. É idempotente (pula o que
  tem `.publicada`) e nunca apaga nem sobrescreve. Resumo por jogo no run.
  Lógica em `scripts/copiar-versoes-ativas.mjs`.
  A homologação recebeu os jogos só pelo apelido, sem ZIP: lá, o input
  `do_apelido` publica o próprio apelido como versão nova quando nenhum ZIP
  bate (baixa, confere com o bucket, passa pelos mesmos portões; recusado na
  produção), e `jogo` limita a um id.

**Cuidado real:** merge na `main` não publica na hora, mas entra no próximo
lote (homologação no mesmo dia; produção no próximo disparo manual), que só
roda os testes e o build, sem o lint, o typecheck e o teto de carga do
`ci.yml`. Trabalhe por PR. E **merge também é deploy**: nenhum check é obrigatório aqui (a `main` não
tem proteção), então quem mergeia confere o CI verde da PR na mão.

## Testes

`npm test` é vitest com `environment: 'node'` — **sem jsdom e sem
@testing-library, de propósito**. A convenção que o repositório já adotou (ver
o comentário no topo de `src/pages/admin/confirmationPhrase.js`) é: quando uma
regra dentro de um componente é crítica, **extraia-a para um módulo puro** e
teste sem DOM, em vez de o repositório ganhar uma biblioteca de teste de
componente. Siga isso antes de propor jsdom; se propor, proponha explicitamente
e com motivo.

Coberto hoje:

- `api/httpClient.test.js` — tradução de status, `ApiError.status` preservado,
  204, corpo não-JSON, `Content-Type` automático, `Authorization` respeitado.
  Mocka `../firebase` com `vi.mock` (nada de rede, nada de Firebase real).
- `api/studyApi.test.js` — o `detail` estruturado do 409 **não** virar
  `"[object Object]"`; 428 de confirmação; `precompute`/`allocate` passando o
  corpo adiante.
- `api/wordChallengeNormalize.test.js` — as formas que a API já devolveu.
- `api/wordChallengesApi.test.js` — `fetchNextWordChallenge` 404 → `null`,
  escola vazia → `[]`, e a **terminação** do `pollWordChallengesList`.
- `api/wordChallengesGameBridge.test.js` — coerção dos parâmetros de jogo
  (`session_number` `'0'` e texto → `undefined`, nunca `0`).
- `utils/contentOptions.test.js` — catálogo disciplina→subárea das duas fontes,
  deduplicação, ordenação pt-BR, oferta da escola, e a **lacuna do acento**
  fixada de propósito (ver abaixo).
- `pages/admin/confirmationPhrase.test.js` — a frase de confirmação da ativação.

São 110 testes, em ~180 ms. Rodam sem rede e sem Firebase: onde o módulo sob
teste importa `../firebase` ou `./httpClient`, o teste troca só o necessário com
`vi.mock` (`apiFetch`), mantendo `parseJsonOrThrow` e a normalização reais — o
que está sob teste é o caminho inteiro de uma resposta da API, não o mock.

**Não coberto** — saiba disso antes de dizer que "os testes passam": nenhum
render de componente, nada de roteamento ou `PrivateRoute`, nenhum dos efeitos
de fetch das páginas, e os arquivos mais pesados da base seguem sem rede de
proteção: `pages/admin/AdaptacaoTab.jsx` (618 linhas),
`pages/GameDetails.jsx` (534), `pages/Report.jsx` (448),
`pages/teacher/DocumentsSection.jsx` (438), `components/PersonalizationPanel.jsx` (410).

## Convenções

- Chamada nova à API entra em `src/api/`, usando `apiJson`/`apiFetch`. Não
  chame `fetch` direto de componente.
- Normalize a resposta na camada `api/`, não no JSX.
- Polling (há vários: build de jogo, geração de itens, lista de
  word-challenges) **sempre** com guarda de cancelamento. O padrão correto está
  em `PersonalizationPanel.jsx`: `alive` ref + `clearTimeout` no cleanup. Sem
  isso, sair da aba deixa o `setTimeout` recursivo rodando por minutos e
  chamando `setState` no vazio.
- Escola sai de `useEscolas` (`src/hooks/useEscolas.js`, GET /schools, sem lista fixa de reserva); série sai de `constants/schools.js`. Não redigite nenhuma das duas.
- Rode `npm run lint` e `npm run format:check` antes de fechar mudança.
- `react-hooks/set-state-in-effect` está **desligada** de propósito
  (`eslint.config.js` explica): ela condena o padrão de fetch-em-effect que
  este código usa deliberadamente. Não a religue sem trocar a arquitetura de
  dados.

## Cuidados / não confie cegamente

- **`src/api/config.js` cita `src/setupProxy.js`, que não existe mais.** É
  resquício do CRA; o proxy real está em `vite.config.js`.
- **Só `src/api/` é type-checked**, por `tsconfig.api.json`. Não há
  `tsconfig.json` geral, e componente nenhum passa por checagem de tipo.
  `src/types/wordChallenges.d.ts` é escrito à mão e anterior ao contrato: ele
  vale onde `src/api/` o cita, mas não é conferido contra o backend.
- **`formatPedagogicalForDisplay`** em `wordChallengeNormalize.js` está
  `@deprecated`; use `parsePedagogicalMeta`.
- **`normalizeContentKey` ignora acento desde a #9** (NFD + remove
  `\p{Diacritic}`, mais caixa e espaço). "Matematica" e "Matemática" são uma
  disciplina só no select do aluno, mostrada com acento e, no empate, em
  caixa de título (`preferirGrafia`).
  O backend compara as grafias do mesmo jeito (adapt2learn#163): **mudar a chave de um lado sem
  o outro esconde questões do aluno**, porque o valor escolhido aqui é o que
  o backend filtra.
- **O que o aluno pode escolher vem da oferta da escola** (adapt2learn#291):
  `GET /escola/oferta` (`api/ofertaDaEscolaApi.js`), com `null` = tudo em
  cada tipo. A lista fixa por escola que havia aqui saiu. Jogos e documentos
  já chegam filtrados do backend; o banco de palavras não, e por isso o
  `GameSelect` corta o catálogo inteiro com `opcoesDaOferta`. Sem a rota
  (backend antigo, 404 ou 5xx), a tela segue **sem restrição**, nunca com
  lista vazia.
- **Tela nova entra desligada** (adapt2learn#415, front #182): só aparece na
  escola com o recurso ligado, por `recursoLigado(nome, fonte)`
  (`utils/recursos.js`), com a fonte sendo a oferta normalizada (aluno,
  `recursosLigados`) ou o `/me` (equipe, `recursos_ligados`). Sem a chave, com
  erro ou com outro nome: desligado. Os nomes válidos são os de
  `app/core/recursos_conhecidos.py`, no backend.
- **`PersonalizationPanel.jsx` tem valores do piloto fixos no estado inicial**
  (`subarea: 'Geometria Plana'`, `activeSince: '2026-01-01'`). São defaults de
  formulário, não configuração do sistema — a config real vem de
  `/personalization/config`.
- **Dados de aluno são de menores.** Nada de nome, data de nascimento ou UID
  em log, em comentário, em fixture de teste ou em mensagem de commit. Use
  valores sintéticos.
