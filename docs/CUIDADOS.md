# Cuidados: não confie cegamente

> Saiu do `CLAUDE.md` raiz em 13/12/2026 (front #258, adapt2learn#668), sem
> mudar o texto: a seção "Cuidados / não confie cegamente". O raiz guarda o resumo e aponta para cá.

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
