# CI e deploy

> Saiu do `CLAUDE.md` raiz em 13/12/2026 (front #258, adapt2learn#668), sem
> mudar o texto: a seção "CI & deploy". O raiz guarda o resumo e aponta para cá.

- `.github/workflows/ci.yml` — `npm test` + lint + `format:check` +
  `contrato:checar` + `typecheck` + build + `carga:checar` (teto da carga
  inicial do aluno: entrada **e** modulepreload do `build/index.html`, ver
  `scripts/carga-inicial.mjs`; medir só o chunk de entrada engana). Dispara em **`pull_request`
  (qualquer base)** e manualmente.
- `.github/workflows/triagem.yml` — na abertura ou reabertura de issue, põe
  `triagem` quando ela não tem rótulo de fluxo e, na abertura sem a linha
  `**Valor:**`, comenta pedindo a linha (`scripts/triagem-por-evento.mjs`;
  #257, par da #667 do backend). Só `issues: write`, sem segredo; nunca
  imprime o corpo da issue.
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
  `/admin`) e do professor (sem "Minha escola", barrado em `/escola`, #133). Cada execução deixa uma turma `E2E <run>-<tentativa>`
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
- `.github/workflows/linha-thread.yml` — confere a linha `Thread:` no corpo
  da PR, no comentário de auditoria (de outra thread, P7) e no comentário de
  liberação da issue (de quem não a abriu, P1), e põe `merge-autonomo` na PR
  mergeada sem `escala-matheus` (#256, par de adapt2learn#659). Lógica em
  `scripts/linha-thread.mjs`; regras em `docs/TIME_NO_PROJETO.md`.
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
