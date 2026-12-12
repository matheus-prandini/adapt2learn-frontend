# serveGame

Esta é a Cloud Function que atende `/games/**` no Hosting (`firebase.json`).
Até 07/12/2026 ela só existia no console; o código foi baixado do que estava no
ar e versionado aqui (sha256 do `index.js` de então:
`6e8b9a12edfb21cdbffd75e5dcf7dfc7b8bcedba77010c6779e78af8076b0a73`).

Desde a ADR 0009 do backend (#184 passo 3), o código daqui é o **revisado para
ir ao ar**, conferido por hash no `deploy_servegame.yml`:

```
sha256(index.js)   = 1f4110a7d6cb7b3452ad3c8ce53002eef3a7b3dc69a2261997b13bd47c6721b1
sha256(caminho.js) = 411b6a50dbe102cb811b3f13e992423c13b362a05b214fc41d7c90ed8977a41a
```

Antes do gzip gravado (fe#236) eram `449f4cfdb4bdd18bf5c7ca51a7e5dce88ce1086b6cd5e41a77f5b0bd3d163a9d` e `55af6b233a6ba5d73c457c6a412682f950248243591037ac031eba409f428390`. Com a URL assinada (#196), antes da `Referrer-Policy` (#205), eram `23f6fd2b8573c7452eb3d7bdd96c4c721c98bfc6bcdecc6b36f5cb1050c1404e` e `7c702a0bab9c83ecfc9019d9a42d2fdaff5ad9558e9ea524bb3376c5136e0b74`. Com gzip na hora (#192, que não bastou para a #191) eram `fc79427629fe53c25e59b51d1c78be127f14683ca61578634c927fc7dc6769a2` e `f4ad5eb30111248b6921b8f5030ac50a744aad0ad2fa3ad38cbf90d87bf135e5`. Com stream e sem gzip (#177) eram `4cea2f9240b4ab963e235d9d8e1c0354ad38ce7c2598e064d5afbaa4e0d31d35` e `1e5a8eb4f496a29b2ddf441c2ff629401adb1d6ffc8f51b9a24c0be1e0d4ad51`. Antes do stream (#177) eram `99ccfd1fd1b307e1de7d31e6c3511f6ab42128a60953b12dc729f0188c2145b3` e `fb37a1467ec62e0203416f0669960eed7f092a2c1f1242a8ed479392e080a3de`.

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
sem compressão passa disso. HEAD leva sempre o tamanho.

Toda resposta (arquivo, HEAD, 404, 301, 405 e o 302 da URL assinada) leva
`Referrer-Policy: strict-origin-when-cross-origin` (ADR 0016 passo 3, #205):
na própria origem o `Referer` segue inteiro; para fora (Storage, Firebase Auth,
servidor do autor do jogo) vai só a origem, sem o caminho nem a query, que hoje
leva o `user_id`. `same-origin` foi recusado: sem `Referer` nenhum, uma chave
com restrição por domínio deixaria o jogo sem entrar.

### Arquivo acima de 30 MiB: URL assinada (#191)

A resposta de uma function de 2ª geração tem **teto de 32 MB**, com ou sem
stream ([cotas](https://firebase.google.cn/docs/functions/quotas?hl=en)): o
`build.wasm` de 70 MB chegava cortado, com 200, e o jogo não abria. Comprimir
na hora (#192) não bastou: o wasm encolhe só ~1,6× e a compressão estourou o
prazo (503). Por isso, com a variável `ARQUIVO_GRANDE_POR_URL_ASSINADA=on` na
function, um GET acima de 30 MiB (fora `.br`/`.gz` do Unity) vira **302 para
uma URL assinada v4 do objeto, válida por 1 hora**, com `Cache-Control:
no-store` e o tipo certo (`response-content-type`). O navegador baixa direto do
Storage, sem teto. Se a assinatura falhar (falta a permissão), segue em stream,
como antes. Regra pura: `porUrlAssinada` em `caminho.js`.

**Para ligar** (quem tem acesso ao projeto; homologação primeiro):

1. A `servegame@` assina com a própria conta (sem chave): ela precisa de
   `iam.serviceAccounts.signBlob` sobre si mesma.

   ```bash
   gcloud iam service-accounts add-iam-policy-binding \
     "servegame@${PROJETO}.iam.gserviceaccount.com" --project "$PROJETO" \
     --member "serviceAccount:servegame@${PROJETO}.iam.gserviceaccount.com" \
     --role roles/iam.serviceAccountTokenCreator
   ```

2. O loader do Unity baixa o wasm com `fetch` de outra origem: o bucket precisa
   de CORS de leitura para o site.

   ```bash
   cat > /tmp/cors.json <<'JSON'
   [{"origin": ["https://<site>.web.app", "https://<site>.firebaseapp.com"],
     "method": ["GET"], "responseHeader": ["Content-Type"], "maxAgeSeconds": 3600}]
   JSON
   gcloud storage buckets update "gs://${BUCKET}" --cors-file=/tmp/cors.json
   ```

   Confira antes se o bucket já tem CORS (`gcloud storage buckets describe
   "gs://${BUCKET}" --format="default(cors_config)"`): o comando substitui a
   regra inteira, então junte as origens que já estiverem lá.

3. Ligar a variável. Na homologação, a variable de repositório
   `STAGING_SERVEGAME_URL_ASSINADA=on`, que o `deploy_homologacao.yml` passa à
   function no próximo lote. Em produção, a variable de repositório
   `SERVEGAME_URL_ASSINADA=on`, que o `deploy_servegame.yml` passa à function
   por `--update-env-vars` (as outras variáveis dela ficam como estão; vazia =
   não mexe, `off` = desliga), depois dos passos 1 e 2 no projeto de produção
   (fe#234).

A prova é o `observar_rede_dos_jogos.yml` nos jogos grandes: canvas sem
`CompileError`. E duas travas conferem o 302 sozinhas (fe#234): o smoke do
`deploy_servegame.yml` e a trava do `sync_deploy.yml`
(`scripts/trava-dos-jogos.mjs`) fazem um GET, sem seguir redirecionamento, no
maior arquivo acima de 30 MiB de cada versão copiada, e só passam com 302 para
`https://storage.googleapis.com/`. Sem a URL assinada, o `sync_deploy` não
publica um Hosting sem jogos.

**Produção, na ordem** (Gael principal, `build.wasm` acima de 32 MiB, fe#234):

1. Passo 1 acima com `PROJETO=adapt2learn-api`.
2. Passo 2 acima com `BUCKET=adapt2learn-api.firebasestorage.app` e as origens
   `https://adapt2learn-api.web.app` e `https://adapt2learn-api.firebaseapp.com`
   (conferir o CORS que já existe antes de substituir).
3. Variable de repositório `SERVEGAME_URL_ASSINADA=on`.
4. Run workflow do `deploy_servegame.yml`. O passo "Smoke de arquivo grande
   pelo site" tem de dar OK (302 para o Storage).
5. `sync_deploy.yml` de novo, com a tag.

Os `.br` e `.gz` do Unity saem com `Content-Encoding` e o tipo da extensão de
dentro (`x.wasm.br` é `application/wasm`).

### Arquivo gravado em gzip na publicação (fe#236)

Os builds chegam sem compressão, e nem a function nem o CDN do Hosting
comprimem. Por isso a publicação (`scripts/publicar-versao.mjs`, usado pelo
`copiar-versoes-ativas.mjs` e pelo `deploy_game.yml`) pode gravar `.wasm`,
`.data`, `.js`, `.mjs`, `.json`, `.html` e `.htm` já em gzip -9, com
`Content-Encoding: gzip` no objeto, o md5 e o tamanho do original em metadado
(`a2l-original-md5`, `a2l-original-tamanho`) e `Cache-Control` imutável. A
`serveGame` (regra pura: `planoDaEntrega`):

- pedido com `Accept-Encoding: gzip`: manda os bytes comprimidos crus
  (`createReadStream({ decompress: false })`), com `Content-Encoding: gzip`,
  `Vary: Accept-Encoding` e o `Content-Length` do comprimido. O navegador
  descomprime antes de entregar ao loader do Unity: o jogo recebe os bytes do
  build. Comprimido abaixo de 30 MiB volta a sair pela function, com o cache da
  versão, sem 302;
- sem gzip no pedido: descomprime (tamanho desconhecido) ou, com a URL
  assinada ligada, manda ao Storage, que descomprime sem teto;
- acima de 30 MiB **depois** de comprimido: a URL assinada de sempre.

**O CDN só guarda resposta inteira.** Stream sem `Content-Length` (acima de 30
MiB) pode ser cortado em 32 MB pela function, e o CDN guardou um corte por um
ano em 12/12/2026: agora ele sai com `Cache-Control: no-store`, como o 302.

**A URL assinada repete no dia** (`janelaDaUrlAssinada`): o início é fixo no
dia (UTC) e ela vale até o fim do dia seguinte. Com o `Cache-Control` gravado
no objeto, o navegador reaproveita o arquivo grande na segunda abertura.

**A ordem importa.** A `serveGame` de antes devolveria o objeto em gzip
descomprimido com o `Content-Length` do comprimido, e o jogo não abriria. Por
isso esta manda `X-ServeGame-Gzip: 1` em toda resposta, e a publicação só grava
em gzip depois de ver esse cabeçalho no site (`serveGameServeGzip`): sem ele, o
passo falha sem escrever. Gravar em gzip é opcional por ambiente:
`STAGING_JOGOS_COMPRIMIDOS=on` (homologação, no lote e no
`copiar_versoes_ativas.yml`) e `JOGOS_COMPRIMIDOS=on` (produção, no
`deploy_game.yml` e no `copiar_versoes_ativas.yml`). As versões já copiadas
crus se recomprimem pelo `copiar_versoes_ativas.yml` com `recomprimir`
(ensaio primeiro): só a versão ativa, md5 conferido antes de subir.

Produção, na ordem: (1) homologação inteira primeiro, com o
`observar_rede_dos_jogos.yml` mostrando os jogos abrindo; (2) Run do
`deploy_servegame.yml`, e conferir `X-ServeGame-Gzip: 1` em
`curl -sI https://adapt2learn-api.web.app/games/smokeservegame/nao-existe.txt`;
(3) `copiar_versoes_ativas.yml` em produção com `recomprimir`, ensaio e depois
`aplicar`; (4) variable `JOGOS_COMPRIMIDOS=on`, para as versões novas.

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
