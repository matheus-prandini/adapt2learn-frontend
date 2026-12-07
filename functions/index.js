// functions/index.js
const functions = require("firebase-functions");
const admin     = require("firebase-admin");
admin.initializeApp();

exports.serveGame = functions.https.onRequest(async (req, res) => {
  console.log(`🕹️  serveGame chamada para: ${req.path}`);
  try {
    // remove o prefixo "/games/" para chegar no caminho do bucket
    const relativePath = req.path.replace(/^\/games\//, "");
    const bucket       = admin.storage().bucket();
    const file         = bucket.file(`games/${relativePath}`);

    // verifica existência
    const [exists] = await file.exists();
    if (!exists) {
      console.log(`Arquivo não encontrado: games/${relativePath}`);
      return res.status(404).send("Not found");
    }

    // obtém metadados
    const [meta] = await file.getMetadata();
    let contentType = meta.contentType || "application/octet-stream";
    const contentLength = meta.size;

    // se for wasm, força o MIME correto
    if (relativePath.toLowerCase().endsWith(".wasm")) {
      contentType = "application/wasm";
    }

    // headers mínimos
    res.setHeader("Content-Type", contentType);
    res.setHeader("Content-Length", contentLength);
    res.setHeader("Cache-Control", "public, max-age=300");

    // baixa todo o arquivo para um buffer e envia cru
    const [buffer] = await file.download();
    return res.send(buffer);

  } catch (err) {
    console.error("serveGame error:", err);
    return res.status(500).send("Internal server error");
  }
});
