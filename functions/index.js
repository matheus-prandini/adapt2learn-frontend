// functions/index.js
// serveGame: atende /games/** (firebase.json). Serve só bundle de jogo
// extraído no bucket, em public/games/{id}/{versao}/ (imutável) ou no apelido
// public/games/{id}/ (versão padrão, links de hoje). As regras ficam em
// caminho.js, testadas sem rede. ADR 0009 do backend, #184 passo 3.
const functions = require("firebase-functions");
const admin     = require("firebase-admin");
const { pipeline } = require("stream");
const {
  resolverCaminho, cabecalhos, planoDaEntrega, aceitaGzip, janelaDaUrlAssinada,
  POLITICA_DE_REFERER,
} = require("./caminho");
admin.initializeApp();

exports.serveGame = functions.https.onRequest(async (req, res) => {
  res.setHeader("Referrer-Policy", POLITICA_DE_REFERER);
  // Diz que esta serveGame serve objeto gravado em gzip (fe#236): a cópia e o
  // deploy_game só gravam comprimido depois de ver este cabeçalho.
  res.setHeader("X-ServeGame-Gzip", "1");
  if (req.method !== "GET" && req.method !== "HEAD") {
    return res.status(405).send("Method not allowed");
  }
  const alvo = resolverCaminho(req.path);
  if (!alvo) {
    return res.status(404).send("Not found");
  }
  if (alvo.redirecionar) {
    const qs = req.originalUrl && req.originalUrl.includes("?")
      ? req.originalUrl.slice(req.originalUrl.indexOf("?"))
      : "";
    return res.redirect(301, alvo.redirecionar + qs);
  }
  try {
    const file = admin.storage().bucket().file(alvo.objeto);
    const [exists] = await file.exists();
    if (!exists) {
      return res.status(404).send("Not found");
    }
    const [meta] = await file.getMetadata();
    const h = cabecalhos(alvo.arquivo, alvo.versionado, meta.contentType);
    for (const [k, v] of Object.entries(h)) res.setHeader(k, v);
    // Como sai (regras em planoDaEntrega, fe#236): objeto gravado em gzip sai
    // cru para quem aceita gzip; acima do teto da resposta da function (#191),
    // o navegador vai ao bucket por URL assinada; stream sem tamanho e 302 não
    // ficam em cache (o CDN guardaria um corte por um ano).
    const plano = planoDaEntrega({
      tamanho: meta.size,
      codificacaoDoObjeto: meta.contentEncoding,
      aceitaGzip: aceitaGzip(req.headers && req.headers["accept-encoding"]),
      metodo: req.method,
      ligado: process.env.ARQUIVO_GRANDE_POR_URL_ASSINADA,
      cabecalhos: h,
    });
    if (plano.vary) res.setHeader("Vary", "Accept-Encoding");
    if (plano.cache) res.setHeader("Cache-Control", plano.cache);
    if (plano.contentEncoding) res.setHeader("Content-Encoding", plano.contentEncoding);
    if (plano.modo === "head") {
      if (plano.tamanho !== null) res.setHeader("Content-Length", plano.tamanho);
      return res.status(200).end();
    }
    if (plano.modo === "assinada") {
      try {
        const [url] = await file.getSignedUrl({
          version: "v4",
          action: "read",
          ...janelaDaUrlAssinada(Date.now()),
          responseType: h["Content-Type"],
        });
        return res.redirect(302, url);
      } catch (err) {
        console.error("serveGame: URL assinada indisponível, seguindo em stream:", err && err.message);
      }
    }
    // O arquivo sai em stream, sem passar inteiro pela memória (256 MiB). Acima
    // de 30 MiB vai sem Content-Length (chunked); abaixo, com ele (barra de
    // progresso do Unity). O gzip gravado sai cru só no modo "cru".
    if (plano.tamanho !== null) res.setHeader("Content-Length", plano.tamanho);
    res.status(200);
    const leitura = file.createReadStream({ decompress: plano.modo !== "cru" });
    return pipeline(leitura, res, (err) => {
      if (!err) return;
      console.error("serveGame stream error:", err.message);
      if (!res.headersSent) return res.status(500).send("Internal server error");
      res.destroy(err);
    });
  } catch (err) {
    console.error("serveGame error:", err && err.message);
    return res.status(500).send("Internal server error");
  }
});
