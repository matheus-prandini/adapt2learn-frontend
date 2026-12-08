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
| produção | o `sync_deploy.yml` publica só o Hosting (`--only hosting`). A function sai **só à mão**, pelo `deploy_servegame.yml` (Run workflow), que confere o hash acima e publica como `servegame@` (backend #185). Permissões da SA de deploy: `scripts/servegame-deploy-pelo-ci.sh`, no backend |
| homologação | `deploy_homologacao.yml` publica a function pelo `gcloud functions deploy --gen2`, na mesma forma da de produção, e depois o Hosting pelo `firebase deploy --only hosting`. O `firebase deploy` não serve para a function: ele lê a API v1 do `index.js` e publicaria uma de 1ª geração. Ela roda como `servegame@`, que só lê o bucket (#99), sem mexer no `index.js` |

Não publique a function pelo `firebase deploy` nem sem `--service-account`:
ela voltaria a rodar como a SA padrão do Compute, que é editor do projeto.
