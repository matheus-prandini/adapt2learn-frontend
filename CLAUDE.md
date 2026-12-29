# CLAUDE.md — adapt2learn-frontend

Contexto para o Claude Code trabalhar neste repositório: o **frontend web** da
plataforma Adapt2Learn. O backend é outro repositório (`adapt2learn`), com o
seu próprio `CLAUDE.md`. **O contrato entre os dois é a fronteira mais cara
deste código.** Se você tem os dois em disco (`../adapt2learn`), leia os dois;
numa thread na nuvem, trate [Contrato com o backend](#contrato-com-o-backend)
como a única fonte e diga quando um achado precisa ser confirmado lá.

Este arquivo é a entrada; o detalhe está em [Onde está o resto](#onde-está-o-resto).

## A plataforma, e as duas regras do aluno

**Adapt2Learn leva desafios educacionais personalizados para dentro de jogos
digitais.** Ela não é o jogo; este repositório é a camada por onde as pessoas
entram: o **aluno** (login, jogo, questionário, relatório), o
**professor** (`/creation`) e o **pesquisador/admin** (`/admin`, sempre _lazy_).

**O público do aluno manda em tudo.** São **menores**, em dois estudos em campo
(Gael, ensino médio, 61 alunos; Maze Revolution, 16 participantes com Síndrome
de Down). Duas regras saem disso, e nenhuma é preferência de estilo:

1. **A alternativa tem de ser do tipo que o jogo declara**
   (`alternativas_aceitas`, ADR 0014 do backend). Os jogos de hoje declaram só
   numérica: para eles, uma alternativa com texto **não aparece —
   silenciosamente, sem erro** — e o item vira pergunta sem resposta visível na
   tela do aluno. Gerar item com alternativa em texto ainda espera decisão do
   Matheus (passo 5 da ADR 0014).
2. **Dado de aluno é dado de menor.** Nada de nome, data de nascimento ou uid em
   log, comentário, fixture de teste ou mensagem de commit. Sintético sempre.

E **velocidade é acessibilidade aqui**, não performance: o aluno abre a
plataforma numa escola com internet ruim.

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
   [Contrato com os jogos](#contrato-com-os-jogos-resumo). Renomear um parâmetro quebra
   bundles externos que não acompanham este repositório.
3. **Do jogo para o backend, direto** — o jogo busca item e registra resposta na
   API sem passar por aqui. Você não está nesse caminho, e é por isso que um bug
   de item não se conserta nesta base.

O que **não** está aqui: os jogos (bundles externos servidos em `/games/**`), a
geração de questões, o EduKG, o I-GPLATO e toda a camada de pesquisa. Isso é do
backend, e lá há uma trava de CI que separa pesquisa de plataforma.

## O time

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

Detalhe de cada papel, os dois tipos de mudança, os portões da ADR 0005 do
backend e os checklists: **[`docs/TIME_NO_PROJETO.md`](docs/TIME_NO_PROJETO.md)**,
leitura obrigatória antes de entregar qualquer coisa. Toda issue e toda PR diz
em uma linha que valor entrega e para quem (`**Valor:** <para quem> — <o quê>`).
Achado de segurança deste repositório, que é **público**, vai como issue no
backend.

## O corte do bundle

Em `App.jsx`, só o caminho de entrada do **aluno** é _eager_ (Login, Dashboard,
GameSelect). As outras telas dele e todas as de **admin** são _lazy_; o Firebase
Storage e os ícones de cada tela também ficam fora da entrada (front #284). As
lazy do aluno baixam depois, no ocioso (`utils/preCarga.js`, front #287).
MUI, Recharts, react-select e react-dropzone **nunca** entram no bundle
inicial do aluno (teto de 460 kB, `npm run carga:checar`). Esse corte é
acessibilidade, não micro-otimização.

## Stack & comandos

- **React 18** + **react-router 6** + **Vite 8** (migrado do CRA; sobrou coisa
  da era CRA — ver [`docs/CUIDADOS.md`](docs/CUIDADOS.md)). Node **22.x** no CI.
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

`.env.local` (não commitar, e a configuração bloqueia a leitura): `VITE_API_BASE_URL`
e `DEV_PROXY_*_TARGET` trocam o backend e o proxy. A chave web do Firebase
(`src/firebaseConfig.js`) está no fonte de propósito: é pública por construção,
e o que protege os dados são as rules mais o token conferido no backend.

## Arquitetura

`src/api/` é a fronteira com o backend (leia primeiro); `auth/ProfileContext`
guarda auth e `/me`; `components/ui/` é o kit do aluno; `pages/` são as telas
do aluno, com `admin/` e `teacher/` em _lazy_.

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

- **`contrato/openapi.json`** é a cópia do que o backend publica (commit em
  `contrato/ORIGEM`). `npm run contrato:tipos` gera `src/types/api.d.ts`
  (gerado: não edite); `npm run typecheck` recusa em `src/api/` caminho que
  não existe, método errado e corpo ou query com campo errado.
  `src/api/contrato.typecheck.js` testa a própria checagem.
- **Atualizar o contrato é sempre um PR**: copiar o arquivo, escrever
  `contrato/ORIGEM`, rodar `contrato:tipos` e `typecheck`.
- **Quebra de propósito** (rótulo `quebra-contrato` no backend) tem sempre dois
  PRs: o daqui vem primeiro e prova no CI que o frontend aguenta; a ordem de
  merge segue quem precisa de quem, e o PR daqui diz qual; quebra que alcance
  rota chamada pelos jogos é decisão do Matheus.
- `scripts/checar_contrato_api.py`, no backend, **não** é redundante: lê as
  chamadas de dentro de componentes, que o typecheck não alcança.

Detalhe e história: [`docs/CONTRATO_COM_O_BACKEND.md`](docs/CONTRATO_COM_O_BACKEND.md).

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

## Contrato com os jogos (resumo)

O jogo abre por **navegação completa**, com seis parâmetros na query string:
`user_id`, `school_id`, `game_id`, `discipline`, `subarea`, `session_number`.
**Renomear qualquer um quebra bundles externos.** O `user_id` é o uid de um
menor numa URL: nunca é prova de identidade (quem responde é o token no
header), e nada de identificador novo aí sem decisão. Versão do jogo, sonda,
`serveGame` e a regra do `user_id` (ADR 0016):
[`docs/CONTRATO_COM_OS_JOGOS.md`](docs/CONTRATO_COM_OS_JOGOS.md).

## CI e deploy (resumo)

O `ci.yml` roda teste, lint, formato, contrato, typecheck, build e o teto da
carga do aluno em toda PR. **Merge na `main` entra no próximo lote da
homologação** (06:17 e 13:17 BRT), que não roda lint, typecheck nem carga:
quem mergeia confere o CI verde da PR. **Produção só pelo Run workflow do
Matheus**, a partir de uma tag da homologação; agente nenhum dispara produção
nem deploy. Cada workflow, o E2E e os jogos: [`docs/CI_E_DEPLOY.md`](docs/CI_E_DEPLOY.md).

## Testes (resumo)

`npm test` é vitest com `environment: 'node'`, **sem jsdom de propósito**:
regra crítica de componente vai para um **módulo puro** testado sem DOM. Não
há teste de render, de roteamento nem dos efeitos das páginas. O que está e o
que não está coberto: [`docs/TESTES.md`](docs/TESTES.md).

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

## Onde está o resto

| assunto                                               | onde                                                               |
| ----------------------------------------------------- | ------------------------------------------------------------------ |
| papéis do time, tipos de mudança, portões, posturas   | [`docs/TIME_NO_PROJETO.md`](docs/TIME_NO_PROJETO.md)               |
| o contrato como arquivo e a quebra de propósito       | [`docs/CONTRATO_COM_O_BACKEND.md`](docs/CONTRATO_COM_O_BACKEND.md) |
| contrato com os jogos, `serveGame`, versão, `user_id` | [`docs/CONTRATO_COM_OS_JOGOS.md`](docs/CONTRATO_COM_OS_JOGOS.md)   |
| cada workflow, homologação, produção, E2E, jogos      | [`docs/CI_E_DEPLOY.md`](docs/CI_E_DEPLOY.md)                       |
| o que os testes cobrem e o que não                    | [`docs/TESTES.md`](docs/TESTES.md)                                 |
| armadilhas conhecidas (acento, oferta, recursos, CRA) | [`docs/CUIDADOS.md`](docs/CUIDADOS.md)                             |
| fluxos de cada público                                | [`docs/FLUXOS_DO_USUARIO.md`](docs/FLUXOS_DO_USUARIO.md)           |
| travas de máquina (segredo, deploy, push)             | [`.claude/settings.json`](.claude/settings.json)                   |
