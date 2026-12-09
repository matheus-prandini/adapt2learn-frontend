// functions/index.js
// serveGame: atende /games/** (firebase.json). Serve só bundle de jogo
// extraído no bucket, em public/games/{id}/{versao}/ (imutável) ou no apelido
// public/games/{id}/ (versão padrão, links de hoje). As regras ficam em
// caminho.js, testadas sem rede. ADR 0009 do backend, #184 passo 3.
const functions = require("firebase-functions");
const admin     = require("firebase-admin");
const { resolverCaminho, cabecalhos, informarTamanho } = require("./caminho");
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
    if (req.method === "HEAD") {
      res.setHeader("Content-Length", meta.size);
      return res.status(200).end();
    }
    // O arquivo sai em stream, sem passar inteiro pela memória (256 MiB). Acima
    // do limite de resposta sem stream do Cloud Run (32 MiB), vai sem
    // Content-Length (chunked); abaixo, com ele (barra de progresso do Unity).
    if (informarTamanho(meta.size)) res.setHeader("Content-Length", meta.size);
    res.status(200);
    const leitura = file.createReadStream();
    leitura.on("error", (err) => {
      console.error("serveGame stream error:", err && err.message);
      if (!res.headersSent) return res.status(500).send("Internal server error");
      res.destroy(err);
    });
    return leitura.pipe(res);
  } catch (err) {
    console.error("serveGame error:", err && err.message);
    return res.status(500).send("Internal server error");
  }
});
