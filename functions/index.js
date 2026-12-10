// functions/index.js
// serveGame: atende /games/** (firebase.json). Serve só bundle de jogo
// extraído no bucket, em public/games/{id}/{versao}/ (imutável) ou no apelido
// public/games/{id}/ (versão padrão, links de hoje). As regras ficam em
// caminho.js, testadas sem rede. ADR 0009 do backend, #184 passo 3.
const functions = require("firebase-functions");
const admin     = require("firebase-admin");
const { pipeline } = require("stream");
const {
  resolverCaminho, cabecalhos, informarTamanho, porUrlAssinada, PRAZO_DA_URL_ASSINADA_MS,
  POLITICA_DE_REFERER,
} = require("./caminho");
admin.initializeApp();

exports.serveGame = functions.https.onRequest(async (req, res) => {
  res.setHeader("Referrer-Policy", POLITICA_DE_REFERER);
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
    // Acima do teto da resposta da function (#191), o navegador vai buscar
    // direto no bucket, por URL assinada de vida curta. O 302 não fica em cache
    // (a URL expira). Sem a permissão de assinar, cai no stream, como antes.
    if (req.method === "HEAD") {
      res.setHeader("Content-Length", meta.size);
      return res.status(200).end();
    }
    const ligado = process.env.ARQUIVO_GRANDE_POR_URL_ASSINADA;
    if (porUrlAssinada({ tamanho: meta.size, ligado, metodo: req.method, cabecalhos: h })) {
      try {
        const [url] = await file.getSignedUrl({
          version: "v4",
          action: "read",
          expires: Date.now() + PRAZO_DA_URL_ASSINADA_MS,
          responseType: h["Content-Type"],
        });
        res.setHeader("Cache-Control", "no-store");
        return res.redirect(302, url);
      } catch (err) {
        console.error("serveGame: URL assinada indisponível, seguindo em stream:", err && err.message);
      }
    }
    // O arquivo sai em stream, sem passar inteiro pela memória (256 MiB). Acima
    // de 30 MiB vai sem Content-Length (chunked); abaixo, com ele (barra de
    // progresso do Unity).
    if (informarTamanho(meta.size)) res.setHeader("Content-Length", meta.size);
    res.status(200);
    return pipeline(file.createReadStream(), res, (err) => {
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
