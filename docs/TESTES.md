# Testes

> Saiu do `CLAUDE.md` raiz em 13/12/2026 (front #258, adapt2learn#668), sem
> mudar o texto: a seção "Testes". O raiz guarda o resumo e aponta para cá.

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
- `utils/preCarga.test.js` — quem recebe as telas adiantadas (só aluno), quando
  (ocioso, uma por vez) e a parada em silêncio se a rede cair (front #287).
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
