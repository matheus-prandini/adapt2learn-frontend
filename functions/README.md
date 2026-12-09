# serveGame

Esta é a Cloud Function que atende `/games/**` no Hosting (`firebase.json`).
Até 07/12/2026 ela só existia no console; o código foi baixado do que estava no
ar e versionado aqui (sha256 do `index.js` de então:
`6e8b9a12edfb21cdbffd75e5dcf7dfc7b8bcedba77010c6779e78af8076b0a73`).

Desde a ADR 0009 do backend (#184 passo 3), o código daqui é o **revisado para
ir ao ar**, conferido por hash no `deploy_servegame.yml`:

```
sha256(index.js)   = fc79427629fe53c25e59b51d1c78be127f14683ca61578634c927fc7dc6769a2
sha256(caminho.js) = f4ad5eb30111248b6921b8f5030ac50a744aad0ad2fa3ad38cbf90d87bf135e5
```

Com stream e sem gzip (#177, antes da #191) eram `4cea2f9240b4ab963e235d9d8e1c0354ad38ce7c2598e064d5afbaa4e0d31d35` e `1e5a8eb4f496a29b2ddf441c2ff629401adb1d6ffc8f51b9a24c0be1e0d4ad51`. Antes do stream (#177) eram `99ccfd1fd1b307e1de7d31e6c3511f6ab42128a60953b12dc729f0188c2145b3` e `fb37a1467ec62e0203416f0669960eed7f092a2c1f1242a8ed479392e080a3de`.

O teste `src/workflows.test.js` falha se um dos dois arquivos mudar sem o hash
acompanhar. A pasta fica fora do prettier e do eslint, como antes.

## O que ela faz

Serve só bundle de jogo extraído no bucket, e recusa todo o resto (regras em
`caminho.js`, testadas em `caminho.test.js`, sem rede):

| pedido | objeto no bucket | cache |
| --- | --- | --- |
| `/games/<id>/<versao>/<arquivo>` (versão de 14 dígitos) | `public/games/<id>/<versao>/<arquivo>` | um ano, `immutable` |
| `/games/<id>/<arquivo>` (apelido da versão padrão, links de hoje) | `public/games/<id>/<arquivo>` | 5 min |
| `/games/<id>` ou `/games/<id>/<versao>` sem a barra final | redireciona 301 para a com barra, mantendo a query | — |
| ZIP, `deploys/`, ícone de `games/`, `..`, arquivo oculto, id fora de `[A-Za-z0-9]{1,64}` | recusado: 404 | — |

O arquivo sai em stream do bucket, sem passar inteiro pela memória (#177).
Até 30 MiB vai com `Content-Length`; acima, sem ele (chunked), porque o
Cloud Run recusa resposta sem stream maior que 32 MiB, e um `.wasm`/`.data`
sem compressão passa disso. O stream sozinho não bastou: entre o Hosting e a
function a resposta inteira é cortada em 32 MiB, com status 200 e o
`Content-Length` do corte (#191: o `build.wasm` de 70 MB chegava com
33.554.165 bytes). Por isso, acima de 30 MiB, o que não vem comprimido do
Unity e encolhe (wasm, data, js…) sai em **gzip feito na hora**
(`comprimirNaHora`), com `Vary: Accept-Encoding`, a não ser que o cliente
recuse gzip. O HEAD diz o mesmo que o GET: o tamanho cru só quando não comprime.

Os `.br` e `.gz` do Unity saem com `Content-Encoding` e o tipo da extensão de
dentro (`x.wasm.br` é `application/wasm`).

Nenhum jogo vai no build do Hosting (#184 passo 4): versão e apelido são
sempre servidos por aqui, do bucket. Por isso a `serveGame` desta pasta tem de
estar no ar em produção **antes** de um Hosting sem jogos ir ao ar.

## Onde ela é publicada

| ambiente | como |
| --- | --- |
| produção | o `sync_deploy.yml` publica só o Hosting, sem jogo nenhum (`--only hosting`). A function sai **só à mão**, pelo `deploy_servegame.yml` (Run workflow), que confere o hash acima e publica como `servegame@` (backend #185). Permissões da SA de deploy: `scripts/servegame-deploy-pelo-ci.sh`, no backend |
| homologação | `deploy_homologacao.yml` publica a function pelo `gcloud functions deploy --gen2`, na mesma forma da de produção, e depois o Hosting pelo `firebase deploy --only hosting`. O `firebase deploy` não serve para a function: ele lê a API v1 do `index.js` e publicaria uma de 1ª geração. Ela roda como `servegame@`, que só lê o bucket (#99), sem mexer no `index.js` |

Não publique a function pelo `firebase deploy` nem sem `--service-account`:
ela voltaria a rodar como a SA padrão do Compute, que é editor do projeto.
