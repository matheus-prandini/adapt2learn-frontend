// functions/caminho.js
// Regras puras da serveGame (ADR 0009 do backend, #184 passo 3). Sem Firebase
// aqui, para serem testadas sem rede: functions/caminho.test.js.
//
// A serveGame serve só bundle de jogo extraído, e mais nada:
// - /games/{id}/{versao}/{arquivo}  ->  public/games/{id}/{versao}/{arquivo}
//   (versão imutável: cache de um ano)
// - /games/{id}/{arquivo}           ->  public/games/{id}/{arquivo}
//   (apelido da versão padrão, para os links de hoje: cache curto)
// Todo o resto é recusado: ZIP de deploy, ícone, `deploys/`, `..`, arquivo
// oculto, id ou caminho fora do padrão.
"use strict";

const ID = /^[A-Za-z0-9]{1,64}$/;
const VERSAO = /^[0-9]{14}$/;
// Cada pedaço do caminho do arquivo: letras, dígitos, ponto, hífen e
// sublinhado, sem começar por ponto (nem `.`, `..` ou arquivo oculto).
const PEDACO = /^[A-Za-z0-9_-][A-Za-z0-9._-]{0,199}$/;
const RECUSADOS = /\.(zip|7z|rar|tar|tgz)$/i;

const CACHE_IMUTAVEL = "public, max-age=31536000, immutable";
const CACHE_APELIDO = "public, max-age=300";

/**
 * Traduz o caminho pedido para o objeto do bucket.
 * @param {string} caminho req.path, ex.: "/games/abc/20250713153206/Build/x.js"
 * @returns {{ objeto: string, versionado: boolean, arquivo: string } | { redirecionar: string } | null}
 *   null quando o pedido é recusado; `redirecionar` quando falta a barra final
 *   da pasta do jogo.
 */
function resolverCaminho(caminho) {
  if (typeof caminho !== "string" || !caminho.startsWith("/games/")) return null;
  const resto = caminho.slice("/games/".length);
  if (resto.includes("\\") || resto.includes("//") || resto.includes("%")) return null;
  const pedacos = resto.split("/");
  const id = pedacos.shift();
  if (!ID.test(id || "")) return null;

  let versionado = false;
  let versao = null;
  if (pedacos.length > 0 && VERSAO.test(pedacos[0])) {
    versionado = true;
    versao = pedacos.shift();
  }

  // "/games/abc" e "/games/abc/2025..." sem a barra final: redireciona, senão
  // os caminhos relativos do bundle (Build/…) resolveriam fora da pasta do jogo.
  if (pedacos.length === 0) return { redirecionar: `${caminho}/` };

  // "/games/abc/" e "/games/abc/2025.../" abrem o index.html.
  if (pedacos.length === 1 && pedacos[0] === "") {
    pedacos.length = 0;
    pedacos.push("index.html");
  } else if (pedacos[pedacos.length - 1] === "") {
    pedacos[pedacos.length - 1] = "index.html";
  }

  if (pedacos[0] === "deploys") return null;
  if (!pedacos.every((p) => PEDACO.test(p))) return null;
  const arquivo = pedacos.join("/");
  if (RECUSADOS.test(arquivo)) return null;

  const base = versionado ? `public/games/${id}/${versao}` : `public/games/${id}`;
  return { objeto: `${base}/${arquivo}`, versionado, arquivo };
}

const TIPOS = {
  ".html": "text/html; charset=utf-8",
  ".htm": "text/html; charset=utf-8",
  ".js": "application/javascript",
  ".mjs": "application/javascript",
  ".json": "application/json",
  ".css": "text/css; charset=utf-8",
  ".wasm": "application/wasm",
  ".data": "application/octet-stream",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
  ".txt": "text/plain; charset=utf-8",
  ".mp3": "audio/mpeg",
  ".ogg": "audio/ogg",
  ".wav": "audio/wav",
  ".mp4": "video/mp4",
  ".webm": "video/webm",
  ".ttf": "font/ttf",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
};

function extensao(nome) {
  const i = nome.lastIndexOf(".");
  return i > nome.lastIndexOf("/") ? nome.slice(i).toLowerCase() : "";
}

/**
 * Cabeçalhos da resposta. O Unity gera `.br` e `.gz`: vão com
 * Content-Encoding, e o tipo é o da extensão de dentro (x.wasm.br é wasm).
 * @param {string} arquivo caminho do arquivo dentro do jogo
 * @param {boolean} versionado
 * @param {string} [tipoDoBucket] contentType gravado no objeto
 * @returns {Record<string, string>}
 */
function cabecalhos(arquivo, versionado, tipoDoBucket) {
  let nome = arquivo;
  let codificacao = null;
  const ext = extensao(nome);
  if (ext === ".br" || ext === ".gz") {
    codificacao = ext === ".br" ? "br" : "gzip";
    nome = nome.slice(0, -ext.length);
  }
  const tipo = TIPOS[extensao(nome)] || (codificacao ? null : tipoDoBucket) || "application/octet-stream";
  const saida = {
    "Content-Type": tipo,
    "Cache-Control": versionado ? CACHE_IMUTAVEL : CACHE_APELIDO,
    "X-Content-Type-Options": "nosniff",
  };
  if (codificacao) saida["Content-Encoding"] = codificacao;
  return saida;
}

// O Cloud Run recusa resposta sem stream acima de 32 MiB (vira 500), e entre o
// Hosting e a function a resposta é cortada em 32 MiB mesmo em stream (#191:
// ver comprimirNaHora). Com folga.
const LIMITE_COM_TAMANHO = 30 * 1024 * 1024;

/**
 * Se a resposta leva Content-Length. Com ele, o Cloud Run trata a resposta
 * como inteira e aplica o limite de 32 MiB; sem ele, ela vai em chunked
 * (stream) e não tem limite. Abaixo do limite, o tamanho vai, para o loader do
 * Unity mostrar o progresso. Tamanho desconhecido ou inválido: sem.
 * @param {number | string | undefined} tamanho meta.size do bucket (vem como texto)
 * @returns {boolean}
 */
function informarTamanho(tamanho) {
  const n = Number(tamanho);
  return Number.isSafeInteger(n) && n >= 0 && n <= LIMITE_COM_TAMANHO;
}

// Tipos que já vêm comprimidos: gzip de novo não diminui.
const JA_COMPRIMIDOS = /^(image\/(png|jpeg|gif)|audio\/|video\/|font\/woff2?)/;

/**
 * O cliente aceita gzip? Sem Accept-Encoding, qualquer codificação serve
 * (RFC 9110 §12.5.3). Com ele, gzip (ou `*`) tem de estar lá sem `q=0`.
 * @param {string | undefined} aceita cabeçalho Accept-Encoding do pedido
 */
function aceitaGzip(aceita) {
  if (aceita === undefined || aceita === null) return true;
  let curinga = false;
  for (const parte of String(aceita).toLowerCase().split(",")) {
    const [nome, ...params] = parte.trim().split(";").map((x) => x.trim());
    const q = params.find((x) => x.startsWith("q="));
    const vale = !q || Number(q.slice(2)) > 0;
    if (nome === "gzip" || nome === "x-gzip") return vale;
    if (nome === "*") curinga = vale;
  }
  return curinga;
}

/**
 * Comprime na hora o que passa do limite (front #191). Entre o Hosting e a
 * function, a resposta inteira tem teto de 32 MiB mesmo em stream: o
 * build.wasm de 70 MB chegava cortado em 32 MiB menos os cabeçalhos, com 200.
 * Comprimido, o wasm cabe com folga. Só acima do limite (abaixo nada muda),
 * só o que não vem comprimido do Unity (.br/.gz já têm Content-Encoding) e só
 * tipo que encolhe.
 * @param {{ tamanho: number | string | undefined, cabecalhos: Record<string, string>, aceita?: string }} a
 * @returns {boolean}
 */
function comprimirNaHora({ tamanho, cabecalhos: h, aceita }) {
  const n = Number(tamanho);
  if (!Number.isSafeInteger(n) || n <= LIMITE_COM_TAMANHO) return false;
  if (h["Content-Encoding"]) return false;
  if (JA_COMPRIMIDOS.test(h["Content-Type"] || "")) return false;
  return aceitaGzip(aceita);
}

module.exports = {
  resolverCaminho,
  cabecalhos,
  informarTamanho,
  aceitaGzip,
  comprimirNaHora,
  LIMITE_COM_TAMANHO,
  CACHE_IMUTAVEL,
  CACHE_APELIDO,
};
