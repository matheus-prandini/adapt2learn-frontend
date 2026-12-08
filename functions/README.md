# serveGame

Esta é a Cloud Function que atende `/games/**` no Hosting (`firebase.json`).
Até 07/12/2026 ela só existia no console. O código aqui foi baixado do que
está no ar em produção (2ª geração, `nodejs22`, `us-central1`, 256 MiB) e é
**cópia fiel**:

```
sha256(index.js) = 6e8b9a12edfb21cdbffd75e5dcf7dfc7b8bcedba77010c6779e78af8076b0a73
```

Por isso a pasta fica fora do prettier e do eslint. Reformatar mudaria o hash,
e o hash é o que prova que o código versionado é o que está no ar.

## O que ela faz

Para um caminho `/games/<caminho>` que **não** é arquivo estático do build,
ela lê o objeto `games/<caminho>` do bucket e o devolve. Os bundles dos jogos
(`public/games/`) já vão como arquivo estático no build.

Mudanças de comportamento dela são discutidas na issue #99 do backend. Esta
pasta só versiona o que está no ar.

## Onde ela é publicada

| ambiente | como |
| --- | --- |
| produção | **não muda**: o `sync_deploy.yml` continua publicando só o Hosting (`--only hosting`). A function em produção segue a que já está no ar |
| homologação | `deploy_homologacao.yml` publica a function pelo `gcloud functions deploy --gen2`, na mesma forma da de produção, e depois o Hosting pelo `firebase deploy --only hosting`. O `firebase deploy` não serve para a function: ele lê a API v1 do `index.js` e publicaria uma de 1ª geração. Ela roda como `servegame@`, que só lê o bucket (#99), sem mexer no `index.js` |

Publicar esta pasta em produção, por exemplo trocando o `sync_deploy.yml` para
`--only hosting,functions`, é decisão do Matheus. Antes, confira que o hash do
`index.js` no ar ainda é o de cima.
