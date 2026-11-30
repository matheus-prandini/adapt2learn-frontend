# CLAUDE.md — adapt2learn-frontend

Contexto para o Claude Code trabalhar neste repositório. É o **frontend web** da
plataforma Adapt2Learn. O backend vive em `../adapt2learn` e tem o seu próprio
`CLAUDE.md`; o contrato entre os dois é a fronteira mais cara deste código, e
mexer num lado sem ler o outro é como as regressões mais graves apareceram até
hoje. Leia os dois.

## O que é

SPA em React que atende três públicos na mesma base:

- **Aluno** — login, seleção de jogo, aquecimento, questionário, relatório.
  Páginas _eager_: primeiro paint rápido é o que importa numa escola com
  internet ruim.
- **Professor** — área de criação (`/creation`): upload de documentos, geração
  de exemplos, banco de word-challenges.
- **Admin / pesquisador** — `/admin`: plano de controle do estudo (alocação,
  ativação de onda, banco de palavras, métricas, personalização). Carregado
  _lazy_ em `App.jsx` — MUI, Recharts, react-select e react-dropzone nunca
  entram no bundle inicial do aluno.

Os jogos **não estão aqui**. São bundles externos (Unity/WebGL e afins)
servidos em `/games/**`; o frontend apenas os abre por navegação completa,
passando parâmetros na query string. Ver [Contrato com os jogos](#contrato-com-os-jogos).

Tamanho atual: 70 arquivos, ~9.1k linhas em `src/`.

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
npm run build        # saída em build/ — NÃO dist/; firebase.json aponta para build
```

`.env.local` (não commitar): `VITE_API_BASE_URL` aponta o app para outro
backend; `DEV_PROXY_API_TARGET` / `DEV_PROXY_GAMES_TARGET` trocam o alvo do
proxy do dev server. A chave web do Firebase em `src/firebase.js` está no fonte
de propósito — chave web de Firebase é pública por construção, e o que protege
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
  utils/contentOptions catálogo disciplina→subárea e allowlist por escola
  constants/schools    fonte única das escolas e séries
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

Superfície consumida hoje (prefixo `/api`): `/me` · `/games` (+ `/deploys`) ·
`/documents` (+ `/school/{id}`, `/examples`) · `/examples` · `/upload` ·
`/sessions` · `/questionnaire` · `/users` · `/builds/{op}/status` ·
`/events/platform` · `/events/game/custom` · `/metrics/overview` ·
`/personalization/{config,preview,generate}` · `/word-challenges` (+ `/list`,
`/responses`) · `/study/{participants,activate,deactivate,audit,config,precompute,allocate,bank-health,word-bank}`.

**Essa lista não é verificada por nada.** Um endpoint renomeado no backend só
aparece aqui em runtime, na tela do aluno. Foi essa classe de falha que
produziu o incidente em aula do piloto do Gael. Se você for mexer em rota,
mexa nos dois repos no mesmo passe.

## Contrato com os jogos

- O jogo é aberto por **navegação completa** (`window.location.href`), não por
  rota de SPA — ver `redirectToGame` em `pages/Warmup.jsx`.
- Os parâmetros vão na query string: `user_id`, `school_id`, `game_id`,
  `discipline`, `subarea`, `session_number`. **Renomear qualquer um desses
  quebra os bundles externos**, que são versionados em outro lugar e não
  acompanham este repo.
- Jogos que usam Word Challenges em runtime leem esses parâmetros com
  `api/wordChallengesGameBridge.js` (`parseWordChallengeGameParams`).
- Em produção o Firebase Hosting reescreve `/api/**` para o Cloud Run e
  `/games/**` para a function `serveGame` (`firebase.json`). Em
  desenvolvimento esses rewrites não existem: o proxy do `vite.config.js` os
  replica, e como a requisição sai do Node não há preflight nem CORS.
- Os bundles vivem no bucket do Storage e entram em `public/games/` por
  `gsutil rsync` **no deploy** (`.github/workflows/sync_deploy.yml`). Logo
  `public/games/` fica **vazio** em dev e no CI, e o build não depende dele.

## CI & deploy

- `.github/workflows/ci.yml` — `npm test` + lint + `format:check` + build.
  Dispara em **`pull_request` (qualquer base)** e manualmente.
- `.github/workflows/sync_deploy.yml` — sincroniza os jogos do GCS, builda e
  publica no Firebase Hosting, em **push na `main`**.
- `.github/workflows/deploy_game.yml` — publica a versão de **um** jogo
  (`workflow_dispatch`, recebe `game_id` e `version`).

**Cuidado real:** o CI **não** roda em push na `main`, e o deploy **roda**. Um
push direto na `main` publica sem ter passado por teste nenhum. Trabalhe por
PR.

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
  deduplicação, ordenação pt-BR, allowlist por escola, e a **lacuna do acento**
  fixada de propósito (ver abaixo).
- `pages/admin/confirmationPhrase.test.js` — a frase de confirmação da ativação.

São 93 testes, em ~150 ms. Rodam sem rede e sem Firebase: onde o módulo sob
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
- Escola e série saem de `constants/schools.js` — não redigite a lista.
- Rode `npm run lint` e `npm run format:check` antes de fechar mudança.
- `react-hooks/set-state-in-effect` está **desligada** de propósito
  (`eslint.config.js` explica): ela condena o padrão de fetch-em-effect que
  este código usa deliberadamente. Não a religue sem trocar a arquitetura de
  dados.

## Cuidados / não confie cegamente

- **`src/api/config.js` cita `src/setupProxy.js`, que não existe mais.** É
  resquício do CRA; o proxy real está em `vite.config.js`.
- **`typescript` ^4.9.5 está nas devDependencies e não há `tsconfig.json`.**
  Nada é type-checked. `src/types/wordChallenges.d.ts` serve só de documentação
  para os JSDoc — não confunda com checagem de tipo de verdade.
- **`formatPedagogicalForDisplay`** em `wordChallengeNormalize.js` está
  `@deprecated`; use `parsePedagogicalMeta`.
- **`normalizeContentKey` não remove acento.** Ela faz NFC (unifica a _forma_
  do acento) e caixa — não transliteração. Logo "Matematica" no documento do
  professor e "Matemática" no banco de palavras produzem **duas disciplinas**
  no select do aluno, cada uma com metade das subáreas. Está fixado por teste
  (`contentOptions.test.js`, "acento não é removido") para não mudar sozinho.
  Fechar a lacuna é NFD + remover `\p{Diacritic}` — mas isso muda o que o
  aluno vê e o que a allowlist por escola casaria, então é decisão de produto.
- **A allowlist de subáreas por escola está vazia hoje**
  (`SCHOOL_SUBAREA_ALLOWLIST` em `utils/contentOptions.js`): nenhuma escola
  está restrita. Era restrição temporária de estudo. Se um estudo precisar
  travar de novo, é lá.
- **`PersonalizationPanel.jsx` tem valores do piloto fixos no estado inicial**
  (`subarea: 'Geometria Plana'`, `activeSince: '2026-01-01'`). São defaults de
  formulário, não configuração do sistema — a config real vem de
  `/personalization/config`.
- **Dados de aluno são de menores.** Nada de nome, data de nascimento ou UID
  em log, em comentário, em fixture de teste ou em mensagem de commit. Use
  valores sintéticos.
