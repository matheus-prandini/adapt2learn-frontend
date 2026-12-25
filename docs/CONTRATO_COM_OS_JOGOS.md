# Contrato com os jogos

> Saiu do `CLAUDE.md` raiz em 13/12/2026 (front #258, adapt2learn#668), sem
> mudar o texto: a seção "Contrato com os jogos". O raiz guarda o resumo e aponta para cá.

- O jogo é aberto por **navegação completa** (`window.location.href`), não por
  rota de SPA — ver `aberturaDoJogo` em `utils/urlDoJogo.js`, usada por
  `pages/GameSelect.jsx`.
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
  como antes. Os outros cinco vão sempre. Vale no `GameSelect`, o único
  lugar que abre o jogo.
