# Contrato com o backend: o arquivo e a quebra de propósito

> Saiu do `CLAUDE.md` raiz em 13/12/2026 (front #258, adapt2learn#668), sem
> mudar o texto: as subseções "O contrato é um arquivo, e a fronteira é
> checada" e "Quando o backend quebra o contrato de propósito". O raiz guarda
> as convenções, o resumo das regras e o que não é conferido.

## O contrato é um arquivo, e a fronteira é checada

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

## Quando o backend quebra o contrato de propósito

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
