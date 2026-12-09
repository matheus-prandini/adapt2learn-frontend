// functions/index.js
// serveGame: atende /games/** (firebase.json). Serve só bundle de jogo
// extraído no bucket, em public/games/{id}/{versao}/ (imutável) ou no apelido
// public/games/{id}/ (versão padrão, links de hoje). As regras ficam em
// caminho.js, testadas sem rede. ADR 0009 do backend, #184 passo 3.
const functions = require("firebase-functions");
const admin     = require("firebase-admin");
const zlib      = require("zlib");
const { pipeline } = require("stream");
const { resolverCaminho, cabecalhos, informarTamanho, comprimirNaHora } = require("./caminho");
admin.initializeApp();

exports.serveGame = functions.https.onRequest(async (req, res) => {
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
    // O arquivo sai em stream, sem passar inteiro pela memória (256 MiB). Acima
    // de 30 MiB vai sem Content-Length (chunked) e, se o tipo encolhe,
    // comprimido na hora: entre o Hosting e a function a resposta é cortada em
    // 32 MiB mesmo em stream (#191). Abaixo, com o tamanho (barra de progresso
    // do Unity).
    const comprimir = comprimirNaHora({
      tamanho: meta.size, cabecalhos: h, aceita: req.headers && req.headers["accept-encoding"],
    });
    if (comprimir) {
      res.setHeader("Content-Encoding", "gzip");
      res.setHeader("Vary", "Accept-Encoding");
    } else if (informarTamanho(meta.size)) {
      res.setHeader("Content-Length", meta.size);
    }
    if (req.method === "HEAD") {
      // Os mesmos cabeçalhos do GET; o tamanho cru só quando o GET não comprime.
      if (!comprimir) res.setHeader("Content-Length", meta.size);
      return res.status(200).end();
    }
    res.status(200);
    const etapas = [file.createReadStream()];
    if (comprimir) etapas.push(zlib.createGzip({ level: 6 }));
    return pipeline(...etapas, res, (err) => {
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
