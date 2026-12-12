#!/usr/bin/env node
/**
 * Mede se algum bundle de jogo pede arquivo por caminho absoluto.
 *
 * Por que existe (adapt2learn#184, passo 1). A versão por escola muda o
 * caminho do jogo de `/games/<id>/` para `/games/<id>/<versao>/`. Um bundle
 * que pede os próprios arquivos por caminho **relativo** (`Build/x.loader.js`,
 * o padrão do Unity WebGL) continua abrindo. Um que pede por caminho
 * **absoluto** (`/games/<id>/Build/…`, `/Build/…`) quebra, e quebrar jogo
 * externo é gatilho 4 da ADR 0005: a mudança volta ao Matheus antes de seguir.
 * Os bundles não estão em nenhum dos dois repositórios, então a resposta só
 * sai olhando os bundles publicados.
 *
 * O que conta como achado, em cada arquivo de texto do bundle (inclusive os
 * comprimidos `.gz` e `.br`, que o Unity gera):
 *
 * - **quebra**: string ou `url(...)` que começa com `/games/`, ou com
 *   `/Build`, `/TemplateData` ou `/StreamingAssets` (as pastas do próprio
 *   bundle), e `<base href="/…">` no HTML;
 * - **conferir**: no HTML, `src`/`href` que começa com `/` e não é nenhum dos
 *   de cima (ex.: `/favicon.ico`). Pode ser inofensivo; quem decide é gente;
 * - **neutro**: string que começa com `/api/`. A API não muda de lugar com a
 *   versão, então chamar `/api/…` por caminho absoluto continua certo.
 *
 * Por onde o jogo chama a API (front #116, ADR 0011 do backend). Cada chamada
 * achada vai para uma de três vias:
 *
 * - **hosting**: `/api/…` sem host antes (passa pela reescrita `/api/**` do
 *   `firebase.json`), ou URL com host do Hosting (`*.web.app`,
 *   `*.firebaseapp.com`) e caminho `/api/…`, que passa pela mesma reescrita;
 * - **run-app**: URL com host `*.run.app` (o Cloud Run direto, sem o Hosting);
 * - **outro-host**: URL com outro host e caminho `/api/…` (domínio próprio,
 *   localhost de desenvolvimento esquecido…). Fica listado, porque um domínio
 *   próprio pode apontar para o Hosting: quem decide é gente.
 *
 * E o jogo cai numa classe: `relativa` (só hosting), `absoluta` (só fora do
 * Hosting), `as-duas` ou `nenhuma`. **Limite conhecido**: no binário, o jogo
 * pode guardar a base (`https://x.run.app`) e o caminho (`/api/…`) em strings
 * separadas e juntá-las em runtime. Por isso host `*.run.app` sozinho, sem
 * caminho, já conta como run-app: um jogo com ele e com `/api/…` solto sai
 * `as-duas`, e não `relativa`.
 *
 * Quais caminhos da API cada jogo chama (front #161, ADR 0012 do backend, passo
 * 1). Cada `/api/…` achado (solto ou depois de um host) vira um caminho
 * normalizado: número, uuid e id longo viram `{param}`, a query sai, e um
 * caminho que termina em `/` (o jogo completa em runtime) aparece com `…` no
 * fim. O método só sai do texto (JS/HTML): `method: "POST"` logo depois do
 * caminho, `.post(` logo antes, ou `fetch(` sem `method`, que é GET. No binário
 * do jogo (`.data`/`.wasm`) as strings não carregam o método: lá sai "método
 * não inferido". O resumo agrega caminho → quantos jogos o contêm.
 *
 * Quais jogos leem `user_id` da URL (front #203, ADR 0016 do backend, passo 1).
 * No texto (JS/HTML, sem os comentários), `user_id` a até ~300 caracteres de
 * uma leitura de query (`location.search`, `location.href`, `URLSearchParams`,
 * `absoluteURL`) ou de outro parâmetro que a plataforma passa ao jogo
 * (`school_id`, `game_id`, `session_number`…); no binário, `user_id` como
 * string inteira perto de uma leitura ou de outro parâmetro (no IL2CPP, as
 * strings de um mesmo método ficam juntas). Sai `lê`, `citado` (`user_id`
 * aparece, sem leitura perto) ou `não achado`, que não prova que o jogo não lê.
 * Só a decisão sai: nenhum valor de query, nenhum trecho.
 *
 * O resultado só tem caminho de arquivo e o trecho do caminho achado. Nada de
 * dado de aluno passa por aqui: bundle é código de jogo.
 *
 * Uso: `node scripts/medir-caminhos-dos-jogos.mjs <pasta-com-um-jogo-por-subpasta>`.
 * Sai 0 depois de medir (o veredito está na saída), 2 se a pasta não tem jogo.
 */
import { brotliDecompressSync, gunzipSync } from 'node:zlib'
import { appendFileSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'

/** Extensões lidas como texto (depois de tirar `.gz`/`.br`). */
const TEXTO = new Set(['.html', '.htm', '.js', '.mjs', '.json', '.css', '.txt'])

/**
 * Extensões lidas como binário (depois de tirar `.gz`/`.br`). O código C# do jogo
 * vira WebAssembly e as strings dele (inclusive URL montada no jogo) ficam no
 * `.data`/`.wasm`: sem ler esses, um caminho absoluto dentro do jogo passaria em
 * branco. A primeira medida (08/12) leu só texto e achou 0 chamadas `/api/` em 18
 * jogos que com certeza chamam a API: a prova de que faltava esta parte.
 */
const BINARIO = new Set(['.data', '.wasm', '.unityweb', '.dat', '.bundle'])

/** Teto do trecho mostrado, para um achado em JS minificado não virar uma linha de 1 MB. */
const TETO_DO_TRECHO = 120

const ASPAS = `["'\`(]\\s*`
const QUEBRA_GAMES = new RegExp(`${ASPAS}(\\/games\\/[^"'\`)\\s]*)`, 'g')
const QUEBRA_PASTA = new RegExp(
  `${ASPAS}(\\/(?:Build|TemplateData|StreamingAssets)(?:\\/[^"'\`)\\s]*)?)(?=["'\`)\\s])`,
  'g'
)
const QUEBRA_BASE = /<base\s[^>]*href\s*=\s*["'](\/[^"']*)["']/gi
const NEUTRO_API = new RegExp(`${ASPAS}(\\/api\\/[^"'\`)\\s]*)`, 'g')
const CONFERIR_HTML = /\b(?:src|href)\s*=\s*["'](\/(?!\/)[^"']*)["']/gi

// URL com domínio que aponta para dentro de /games/ quebra do mesmo jeito.
const QUEBRA_URL = /(https?:\/\/[A-Za-z0-9.-]+(?::\d+)?\/games\/[A-Za-z0-9_.\-/%]*)/g
// No binário não há aspas: o caminho começa onde o caractere anterior não é parte
// de nome (assim `/api/games/...` e `/home/me/Build/...` não contam).
const ANTES = '(?<![A-Za-z0-9_.\\-/])'
const QUEBRA_BIN = new RegExp(
  `${ANTES}(\\/(?:games|Build|TemplateData|StreamingAssets)\\/[A-Za-z0-9_.\\-/%]*)`,
  'g'
)
const NEUTRO_BIN = new RegExp(`${ANTES}(\\/api\\/[A-Za-z0-9_.\\-/%]*)`, 'g')

function corta(trecho) {
  return trecho.length > TETO_DO_TRECHO ? `${trecho.slice(0, TETO_DO_TRECHO)}…` : trecho
}

function extensao(nome) {
  const i = nome.lastIndexOf('.')
  return i < 0 ? '' : nome.slice(i).toLowerCase()
}

/**
 * Nome sem a extensão de compressão, e como descomprimir.
 * @param {string} nome
 * @returns {{ base: string, descomprime: ((b: Buffer) => Buffer) | null }}
 */
export function compressaoDe(nome) {
  const ext = extensao(nome)
  if (ext === '.gz') return { base: nome.slice(0, -3), descomprime: gunzipSync }
  if (ext === '.br') return { base: nome.slice(0, -3), descomprime: brotliDecompressSync }
  return { base: nome, descomprime: null }
}

/** `true` quando o arquivo (já sem `.gz`/`.br`) é lido como binário. */
export function ehBinario(nome) {
  return BINARIO.has(extensao(compressaoDe(nome).base))
}

/** `true` quando o arquivo (já sem `.gz`/`.br`) é lido como texto. */
export function ehTexto(nome) {
  return TEXTO.has(extensao(compressaoDe(nome).base))
}

/**
 * Achados de um texto. `html` liga as regras que só valem em HTML.
 * @param {string} texto
 * @param {{ html?: boolean }} [opcoes]
 * @returns {{ tipo: 'quebra' | 'conferir' | 'neutro', trecho: string }[]}
 */
export function classificarTexto(texto, { html = false } = {}) {
  /** @type {{ tipo: 'quebra' | 'conferir' | 'neutro', trecho: string }[]} */
  const achados = []
  const vistos = new Set()
  const junta = (tipo, regex) => {
    for (const m of texto.matchAll(regex)) {
      const trecho = m[1]
      if (vistos.has(trecho)) continue
      vistos.add(trecho)
      achados.push({ tipo, trecho: corta(trecho) })
    }
  }
  junta('quebra', QUEBRA_GAMES)
  junta('quebra', QUEBRA_PASTA)
  junta('quebra', QUEBRA_URL)
  if (html) junta('quebra', QUEBRA_BASE)
  junta('neutro', NEUTRO_API)
  if (html) junta('conferir', CONFERIR_HTML)
  return achados
}

/**
 * Achados num binário lido como latin1 (um byte, um caractere): as strings ASCII
 * do jogo aparecem como texto, sem aspas em volta.
 * @param {string} texto
 * @returns {{ tipo: 'quebra' | 'neutro', trecho: string }[]}
 */
export function classificarBinario(texto) {
  /** @type {{ tipo: 'quebra' | 'neutro', trecho: string }[]} */
  const achados = []
  const vistos = new Set()
  for (const [tipo, regex] of [
    ['quebra', QUEBRA_BIN],
    ['quebra', QUEBRA_URL],
    ['neutro', NEUTRO_BIN],
  ]) {
    for (const m of texto.matchAll(regex)) {
      if (vistos.has(m[1])) continue
      vistos.add(m[1])
      achados.push({ tipo: /** @type {'quebra' | 'neutro'} */ (tipo), trecho: corta(m[1]) })
    }
  }
  return achados
}

// URL com host, em texto ou binário. O host não pode vir colado a outra letra
// antes do esquema (`xhttps://` não é URL).
const URL_COM_HOST =
  /(?<![A-Za-z0-9])(https?:\/\/([A-Za-z0-9.-]+)(?::\d+)?)(\/[A-Za-z0-9_.\-/%]*)?/g
const HOST_DO_HOSTING = /(?:^|\.)(?:web\.app|firebaseapp\.com)$/i
const HOST_DO_RUN = /\.run\.app$/i

/**
 * Chamadas da API com host, num texto ou num binário lido como latin1. As sem
 * host (`/api/…` solto) já saem como `neutro` de `classificarTexto` e
 * `classificarBinario`; `viaDaApi` junta as duas.
 * @param {string} texto
 * @returns {{ via: 'hosting' | 'run-app' | 'outro-host', trecho: string }[]}
 */
export function chamadasComHost(texto) {
  /** @type {{ via: 'hosting' | 'run-app' | 'outro-host', trecho: string }[]} */
  const achadas = []
  const vistos = new Set()
  for (const m of texto.matchAll(URL_COM_HOST)) {
    const host = m[2].toLowerCase()
    const caminho = m[3] ?? ''
    const ehApi = caminho === '/api' || caminho.startsWith('/api/')
    let via = null
    if (HOST_DO_RUN.test(host)) via = 'run-app'
    else if (!ehApi) continue
    else if (HOST_DO_HOSTING.test(host)) via = 'hosting'
    else via = 'outro-host'
    const trecho = corta(`${m[1]}${caminho}`)
    if (vistos.has(trecho)) continue
    vistos.add(trecho)
    achadas.push({ via, trecho })
  }
  return achadas
}

/**
 * Classe do jogo pela via das chamadas da API.
 * @param {{ api?: { via: string }[] }} medida
 * @returns {'relativa' | 'absoluta' | 'as-duas' | 'nenhuma'}
 */
export function entradaDaApi(medida) {
  const vias = new Set((medida.api ?? []).map(a => a.via))
  const peloHosting = vias.has('hosting')
  const fora = vias.has('run-app') || vias.has('outro-host')
  if (peloHosting && fora) return 'as-duas'
  if (peloHosting) return 'relativa'
  if (fora) return 'absoluta'
  return 'nenhuma'
}

// Caminho da API, em texto ou binário: `/api/…` solto (sem letra, ponto, hífen
// ou barra colado antes, para `/home/api/x` e `x/api/y` não contarem) ou logo
// depois de um host (`https://x.run.app/api/…`).
const CAMINHO_DA_API =
  /(?:(?<=https?:\/\/[A-Za-z0-9.-]+(?::\d+)?)|(?<![A-Za-z0-9_.\-/]))(\/api\/[A-Za-z0-9_.\-/%{}]*)/g
const METODOS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE']
/** Quanto do texto, depois do caminho, ainda conta como a mesma chamada. */
const JANELA_DEPOIS = 200
/** Quanto do texto, antes do caminho, ainda conta como a mesma chamada. */
const JANELA_ANTES = 40
const METODO_DEPOIS = /\bmethod\s*:\s*["'`](GET|POST|PUT|PATCH|DELETE)["'`]/i
const METODO_ANTES = /\.(get|post|put|patch|delete)\s*\(\s*["'`]?$/i
const FETCH_ANTES = /\bfetch\s*\(\s*["'`]?$/

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** `true` quando o trecho do caminho é um identificador, e não nome de rota. */
function ehParametro(segmento) {
  if (/^\d+$/.test(segmento)) return true
  if (UUID.test(segmento)) return true
  if (/^[0-9a-f]{16,}$/i.test(segmento)) return true
  if (/^\{[^{}]*\}$/.test(segmento) || /^%7B.*%7D$/i.test(segmento)) return true
  // id do Firestore e afins: 20 ou mais caracteres, com letra e dígito.
  return /^[A-Za-z0-9_-]{20,}$/.test(segmento) && /\d/.test(segmento) && /[A-Za-z]/.test(segmento)
}

/**
 * Normaliza um caminho achado: tira query e ponto final, junta barra repetida,
 * troca identificador por `{param}` e marca com `…` o que termina em `/` (o
 * jogo completa em runtime). `null` quando não sobra nada depois de `/api/`.
 * @param {string} bruto
 * @returns {string | null}
 */
export function normalizarCaminho(bruto) {
  let caminho = String(bruto)
    .split(/[?#]/)[0]
    .replace(/\/{2,}/g, '/')
    .replace(/\.+$/, '')
  if (!caminho.startsWith('/api/')) return null
  const prefixo = caminho.endsWith('/')
  const segmentos = caminho
    .slice('/api/'.length)
    .split('/')
    .filter(Boolean)
    .map(s => (ehParametro(s) ? '{param}' : s))
  if (segmentos.length === 0) return '/api/…'
  return `/api/${segmentos.join('/')}${prefixo ? '/…' : ''}`
}

/**
 * Método de uma chamada pelo texto em volta, ou `null` quando não dá para dizer.
 * @param {string} antes texto logo antes do caminho
 * @param {string} depois texto logo depois do caminho
 */
export function metodoDaChamada(antes, depois) {
  // A chamada termina no próximo `;`, na próxima chamada ou no próximo caminho
  // da API: o `method` de uma chamada vizinha não é desta.
  const fim = depois.search(/;|\bfetch\s*\(|\/api\//)
  if (fim >= 0) depois = depois.slice(0, fim)
  const explicito = depois.match(METODO_DEPOIS)
  if (explicito) return explicito[1].toUpperCase()
  const doNome = antes.match(METODO_ANTES)
  if (doNome) return doNome[1].toUpperCase()
  if (FETCH_ANTES.test(antes)) return 'GET'
  return null
}

/**
 * Caminhos da API num texto ou num binário lido como latin1, normalizados, com
 * o método quando o texto diz (`binario` desliga a inferência: as strings do
 * jogo compilado não carregam o método).
 * @param {string} texto
 * @param {{ binario?: boolean }} [opcoes]
 * @returns {{ caminho: string, metodo: string | null }[]}
 */
export function caminhosDaApi(texto, { binario = false } = {}) {
  /** @type {{ caminho: string, metodo: string | null }[]} */
  const achados = []
  const vistos = new Set()
  for (const m of texto.matchAll(CAMINHO_DA_API)) {
    const fim = m.index + m[0].length
    // No binário as strings vêm coladas: um achado pode ter vários caminhos.
    for (const pedaco of binario ? separarColados(m[1]) : [m[1]]) {
      const caminho = normalizarCaminho(pedaco)
      if (!caminho) continue
      const metodo = binario
        ? null
        : metodoDaChamada(
            texto
              .slice(Math.max(0, m.index - JANELA_ANTES), m.index)
              .replace(/https?:\/\/[A-Za-z0-9.:-]+$/, ''),
            texto.slice(fim, fim + JANELA_DEPOIS)
          )
      const chave = `${metodo ?? ''} ${caminho}`
      if (vistos.has(chave)) continue
      vistos.add(chave)
      achados.push({ caminho, metodo })
    }
  }
  return achados
}

/**
 * Separa caminhos colados numa string do binário (#167). As strings do C#
 * ficam lado a lado, sem separador, e o extrator lê até o primeiro caractere
 * fora do caminho. Corta em três lugares: no próximo `/api/` (começa outro
 * caminho), no próximo `http` (começa uma URL) e antes do primeiro trecho com
 * ponto (rota desta API não tem ponto: `system.runtime…` é outra string).
 * @param {string} bruto
 * @returns {string[]}
 */
export function separarColados(bruto) {
  const pedacos = String(bruto)
    .split(/(?=\/api\/)/)
    .filter(p => p.startsWith('/api/'))
  return pedacos.map(p => {
    let corte = p.replace(/https?.*$/, '')
    const segmentos = corte.split('/')
    const comPonto = segmentos.findIndex((seg, i) => i > 1 && seg.includes('.'))
    if (comPonto > -1) corte = segmentos.slice(0, comPonto).join('/')
    return corte
  })
}

/**
 * As rotas do contrato (`contrato/openapi.json`) como listas de trechos, com
 * `*` no lugar de cada `{parametro}`.
 * @param {unknown} openapi
 * @returns {string[][]}
 */
export function rotasDoContrato(openapi) {
  const caminhos = /** @type {any} */ (openapi)?.paths
  if (!caminhos || typeof caminhos !== 'object') return []
  return Object.keys(caminhos)
    .filter(c => c.startsWith('/api/'))
    .map(c =>
      c
        .slice('/api/'.length)
        .split('/')
        .filter(Boolean)
        .map(seg => (/^\{[^{}]+\}$/.test(seg) ? '*' : seg))
    )
}

const casaRota = (segs, rota) =>
  segs.length === rota.length &&
  segs.every((seg, i) => rota[i] === '*' || seg === '{param}' || seg === rota[i])

/**
 * Confere um caminho normalizado com o contrato (#167). `confere`: é uma rota
 * do contrato (ou, terminado em `…`, o começo de uma). `cortado`: só um começo
 * dele é rota; devolve esse começo, o maior. `fora`: nada confere; devolve o
 * caminho como veio. Sem rotas (contrato ausente), `sem-contrato`.
 * @param {string} caminho
 * @param {string[][]} rotas
 * @returns {{ caminho: string, contrato: 'confere' | 'cortado' | 'fora' | 'sem-contrato' }}
 */
export function conferirComContrato(caminho, rotas) {
  if (!rotas || rotas.length === 0) return { caminho, contrato: 'sem-contrato' }
  const prefixo = caminho.endsWith('/…')
  const corpo = caminho.replace(/\/…$/, '').slice('/api/'.length)
  const segs = corpo === '…' ? [] : corpo.split('/').filter(Boolean)
  if (prefixo || segs.length === 0) {
    const algumaComeca = rotas.some(
      r =>
        r.length > segs.length &&
        segs.every((seg, i) => r[i] === '*' || seg === '{param}' || seg === r[i])
    )
    return { caminho, contrato: algumaComeca ? 'confere' : 'fora' }
  }
  for (let k = segs.length; k >= 1; k--) {
    const parte = segs.slice(0, k)
    if (rotas.some(r => casaRota(parte, r))) {
      return k === segs.length
        ? { caminho, contrato: 'confere' }
        : { caminho: `/api/${parte.join('/')}`, contrato: 'cortado' }
    }
  }
  return { caminho, contrato: 'fora' }
}

/**
 * Passa os caminhos de um jogo pelo contrato e junta de novo (o corte pode
 * fazer dois caminhos virarem um só). Guarda a pior marca de cada um.
 * @param {{ caminho: string, metodos: string[] }[]} caminhos
 * @param {string[][]} rotas
 */
export function caminhosConferidos(caminhos, rotas) {
  const ordem = { confere: 0, 'sem-contrato': 1, cortado: 2, fora: 3 }
  /** @type {Map<string, { metodos: Set<string>, contrato: string }>} */
  const porCaminho = new Map()
  for (const c of caminhos) {
    const { caminho, contrato } = conferirComContrato(c.caminho, rotas)
    const item = porCaminho.get(caminho) ?? { metodos: new Set(), contrato }
    for (const m of c.metodos) item.metodos.add(m)
    if (ordem[contrato] > ordem[item.contrato]) item.contrato = contrato
    porCaminho.set(caminho, item)
  }
  return [...porCaminho.entries()]
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([caminho, { metodos, contrato }]) => ({
      caminho,
      metodos: METODOS.filter(m => metodos.has(m)),
      contrato,
    }))
}

/** Rótulo do método no relatório. */
export const METODO_NAO_INFERIDO = 'método não inferido'

/**
 * Junta os caminhos achados nos arquivos de um jogo: um por caminho, com os
 * métodos inferidos em ordem fixa (vazio = não inferido em nenhum arquivo).
 * @param {{ caminho: string, metodo: string | null }[]} achados
 * @returns {{ caminho: string, metodos: string[] }[]}
 */
export function juntarCaminhos(achados) {
  /** @type {Map<string, Set<string>>} */
  const porCaminho = new Map()
  for (const { caminho, metodo } of achados) {
    if (!porCaminho.has(caminho)) porCaminho.set(caminho, new Set())
    if (metodo) porCaminho.get(caminho).add(metodo)
  }
  return [...porCaminho.entries()]
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([caminho, metodos]) => ({
      caminho,
      metodos: METODOS.filter(m => metodos.has(m)),
    }))
}

// --- user_id na URL (front #203, ADR 0016 passo 1) -------------------------

/** Como o resumo chama cada resultado do detector de `user_id`. */
export const LEITURA_DO_USER_ID = Object.freeze({
  le: 'lê',
  citado: 'citado',
  nada: 'não achado',
})

const JANELA_DO_USER_ID = 300
const USER_ID = /(?<![A-Za-z0-9_])user_id(?![A-Za-z0-9_])/g
const LEITURA_DE_QUERY =
  /location\.search|location\.href|URLSearchParams|absoluteURL|(?<![A-Za-z0-9_])(?:school_id|game_id|session_number|discipline|subarea)(?![A-Za-z0-9_])/

/**
 * Tira comentário de JS/HTML, para `user_id` citado só em comentário não contar.
 * Aproximado de propósito: não entende string; `//` logo depois de `:` (URL)
 * fica.
 * @param {string} texto
 */
export function semComentarios(texto) {
  return texto
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/(^|[^:\\])\/\/[^\n]*/g, '$1')
}

/**
 * Se o texto (ou o binário lido em latin1) lê `user_id` da URL.
 * @param {string} texto
 * @param {{ binario?: boolean }} [opcoes]
 * @returns {'le' | 'citado' | 'nada'}
 */
export function leituraDoUserId(texto, { binario = false } = {}) {
  const fonte = binario ? texto : semComentarios(texto)
  let citado = false
  for (const m of fonte.matchAll(USER_ID)) {
    citado = true
    const ini = Math.max(0, m.index - JANELA_DO_USER_ID)
    const fim = Math.min(fonte.length, m.index + m[0].length + JANELA_DO_USER_ID)
    if (LEITURA_DE_QUERY.test(fonte.slice(ini, fim))) return 'le'
  }
  return citado ? 'citado' : 'nada'
}

// --- school_id (adapt2learn#118) ---------------------------------------------

/**
 * De onde o jogo tira a escola que manda à API (adapt2learn#118). A plataforma
 * passa `school_id` na URL do jogo, com a escola do token; o passo 2 da #118
 * recusa (403) a escola que diverge do token. Um jogo que manda escola **sem**
 * tirá-la da URL (valor fixo, outra fonte) é o que quebraria.
 */
export const ORIGEM_DA_ESCOLA = Object.freeze({
  'da-url': 'da URL da plataforma',
  'manda-sem-url': '**manda, sem leitura da URL achada**',
  'nao-manda': 'não manda',
})

const ESCOLA = /(?<![A-Za-z0-9_])(?:school_id|schoolId|SchoolId)(?![A-Za-z0-9_])/g
const LE_ESCOLA_NO_TEXTO =
  /\.get\(\s*['"`]school_id['"`]\s*\)|[?&]school_id=([^&'"`]*)?['"`]?\s*\)?\s*\.exec|\[\s*['"]school_id['"]\s*\]/
const LEITURA_PERTO_DA_ESCOLA =
  /location\.search|location\.href|URLSearchParams|absoluteURL|(?<![A-Za-z0-9_])(?:user_id|game_id|session_number|discipline|subarea)(?![A-Za-z0-9_])/

/**
 * Se o texto (ou o binário lido em latin1) cita a escola (`manda`) e se a lê da
 * URL (`le`). No texto, a leitura é `URLSearchParams.get('school_id')` (ou
 * `['school_id']`); no binário, `school_id` perto de uma leitura de query ou de
 * outro parâmetro que a plataforma passa (a mesma régua do `user_id`). Citar
 * a escola não prova que o jogo a manda, e não achar leitura não prova que
 * ela não existe: o resultado é para gente conferir.
 * @param {string} texto
 * @param {{ binario?: boolean }} [opcoes]
 * @returns {{ manda: boolean, le: boolean }}
 */
export function escolaDoTexto(texto, { binario = false } = {}) {
  const fonte = binario ? texto : semComentarios(texto)
  let manda = false
  let le = !binario && LE_ESCOLA_NO_TEXTO.test(fonte)
  for (const m of fonte.matchAll(ESCOLA)) {
    manda = true
    if (le || !binario) break
    const ini = Math.max(0, m.index - JANELA_DO_USER_ID)
    const fim = Math.min(fonte.length, m.index + m[0].length + JANELA_DO_USER_ID)
    if (LEITURA_PERTO_DA_ESCOLA.test(fonte.slice(ini, fim))) le = true
  }
  return { manda, le }
}

/**
 * A classe do jogo, juntando o que os arquivos dizem.
 * @param {{ manda: boolean, le: boolean }[]} partes
 * @returns {'da-url' | 'manda-sem-url' | 'nao-manda'}
 */
export function origemDaEscola(partes) {
  const manda = partes.some(p => p.manda)
  const le = partes.some(p => p.le)
  if (!manda) return 'nao-manda'
  return le ? 'da-url' : 'manda-sem-url'
}

/** O mais forte de dois resultados: `le` vence `citado`, que vence `nada`. */
function maisForte(a, b) {
  const ordem = { nada: 0, citado: 1, le: 2 }
  return ordem[b] > ordem[a] ? b : a
}

/** @param {string} pasta */
function* arquivosDe(pasta) {
  for (const entrada of readdirSync(pasta, { withFileTypes: true })) {
    const caminho = join(pasta, entrada.name)
    if (entrada.isDirectory()) yield* arquivosDe(caminho)
    else if (entrada.isFile()) yield caminho
  }
}

/**
 * Mede um jogo (uma pasta extraída).
 * @param {string} pasta
 * @returns {{ lidos: number, binarios: number, ilegiveis: string[], achados: { arquivo: string, tipo: string, trecho: string }[] }}
 */
export function medirJogo(pasta) {
  let lidos = 0
  let binarios = 0
  const ilegiveis = []
  const achados = []
  const api = []
  const brutos = []
  const apiVista = new Set()
  let userId = 'nada'
  const escola = []
  const juntaApi = (arquivo, lista) => {
    for (const a of lista) {
      if (apiVista.has(`${a.via} ${a.trecho}`)) continue
      apiVista.add(`${a.via} ${a.trecho}`)
      api.push({ arquivo, ...a })
    }
  }
  for (const caminho of arquivosDe(pasta)) {
    const nome = relative(pasta, caminho)
    const binario = ehBinario(nome)
    if (!binario && !ehTexto(nome)) continue
    const { base, descomprime } = compressaoDe(nome)
    let texto
    try {
      const bruto = readFileSync(caminho)
      texto = (descomprime ? descomprime(bruto) : bruto).toString(binario ? 'latin1' : 'utf8')
    } catch {
      // Arquivo que não descomprime não é medido; aparece na saída para ninguém
      // ler "relativo" onde nada foi lido.
      ilegiveis.push(nome)
      continue
    }
    if (binario) {
      binarios += 1
      const doBinario = classificarBinario(texto)
      for (const a of doBinario) achados.push({ arquivo: nome, ...a })
      juntaApi(nome, semHost(doBinario))
      juntaApi(nome, chamadasComHost(texto))
      brutos.push(...caminhosDaApi(texto, { binario: true }))
      userId = maisForte(userId, leituraDoUserId(texto, { binario: true }))
      escola.push(escolaDoTexto(texto, { binario: true }))
      continue
    }
    lidos += 1
    const html = ['.html', '.htm'].includes(extensao(base))
    const doTexto = classificarTexto(texto, { html })
    for (const a of doTexto) achados.push({ arquivo: nome, ...a })
    juntaApi(nome, semHost(doTexto))
    juntaApi(nome, chamadasComHost(texto))
    brutos.push(...caminhosDaApi(texto))
    userId = maisForte(userId, leituraDoUserId(texto))
    escola.push(escolaDoTexto(texto))
  }
  return {
    lidos,
    binarios,
    ilegiveis,
    achados,
    api,
    caminhos: juntarCaminhos(brutos),
    userId,
    escola: origemDaEscola(escola),
  }
}

/** Os `/api/…` sem host (achados `neutro`) passam pela reescrita do Hosting. */
function semHost(achados) {
  return achados.filter(a => a.tipo === 'neutro').map(a => ({ via: 'hosting', trecho: a.trecho }))
}

/**
 * Veredito de um jogo: `quebra` vence `conferir`, que vence `relativo`.
 * `sem-texto` quando nenhum arquivo foi lido: não dá para dizer nada.
 * @param {{ lidos: number, achados: { tipo: string }[] }} medida
 */
export function veredito(medida) {
  if (medida.achados.some(a => a.tipo === 'quebra')) return 'quebra'
  if (medida.lidos === 0) return 'sem-texto'
  if (medida.achados.some(a => a.tipo === 'conferir')) return 'conferir'
  return 'relativo'
}

/**
 * Mede cada subpasta (um jogo por subpasta) e devolve as linhas do relatório.
 * @param {string} raiz
 */
export function medirTodos(raiz, { rotas = [] } = {}) {
  const jogos = readdirSync(raiz, { withFileTypes: true })
    .filter(e => e.isDirectory())
    .map(e => e.name)
    .sort()
  return jogos.map(id => {
    const medida = medirJogo(join(raiz, id))
    const caminhos = caminhosConferidos(medida.caminhos, rotas)
    return { id, veredito: veredito(medida), entrada: entradaDaApi(medida), ...medida, caminhos }
  })
}

/** Relatório em Markdown (vai para o resumo da execução e para a saída). */
export function relatorio(resultados) {
  const linhas = [
    '| jogo | veredito | arquivos lidos | binários lidos | quebra | conferir | neutro |',
    '|---|---|---|---|---|---|---|',
  ]
  for (const r of resultados) {
    const n = tipo => r.achados.filter(a => a.tipo === tipo).length
    linhas.push(
      `| ${r.id} | ${r.veredito} | ${r.lidos} | ${r.binarios ?? 0} | ` +
        `${n('quebra')} | ${n('conferir')} | ${n('neutro')} |`
    )
  }
  for (const r of resultados) {
    const relevantes = r.achados.filter(a => a.tipo !== 'neutro')
    if (relevantes.length === 0 && r.ilegiveis.length === 0) continue
    linhas.push('', `### ${r.id}`)
    for (const a of relevantes) linhas.push(`- ${a.tipo}: \`${a.trecho}\` em \`${a.arquivo}\``)
    for (const f of r.ilegiveis) linhas.push(`- não lido (não descomprimiu): \`${f}\``)
  }
  const total = tipo => resultados.filter(r => r.veredito === tipo).length
  linhas.push(
    '',
    `Jogos: ${resultados.length}. quebra: ${total('quebra')}. conferir: ${total('conferir')}. ` +
      `relativo: ${total('relativo')}. sem-texto: ${total('sem-texto')}.`
  )
  linhas.push('', relatorioDaEntrada(resultados))
  linhas.push('', relatorioDoUserId(resultados))
  linhas.push('', relatorioDaEscola(resultados))
  linhas.push('', relatorioDosCaminhos(resultados))
  return linhas.join('\n')
}

/**
 * Caminho → quantos jogos o contêm, com os métodos inferidos em algum deles.
 * Ordem: mais jogos primeiro, depois o caminho.
 * @param {{ caminhos?: { caminho: string, metodos: string[] }[] }[]} resultados
 * @returns {{ caminho: string, metodos: string[], jogos: number }[]}
 */
export function agregarCaminhos(resultados) {
  /** @type {Map<string, { metodos: Set<string>, jogos: number, contrato?: string }>} */
  const porCaminho = new Map()
  const ordem = { confere: 0, 'sem-contrato': 1, cortado: 2, fora: 3 }
  for (const r of resultados) {
    for (const { caminho, metodos, contrato } of r.caminhos ?? []) {
      if (!porCaminho.has(caminho)) porCaminho.set(caminho, { metodos: new Set(), jogos: 0 })
      const item = porCaminho.get(caminho)
      item.jogos += 1
      for (const m of metodos) item.metodos.add(m)
      if (contrato && (item.contrato === undefined || ordem[contrato] > ordem[item.contrato])) {
        item.contrato = contrato
      }
    }
  }
  return [...porCaminho.entries()]
    .map(([caminho, { metodos, jogos, contrato }]) => ({
      caminho,
      metodos: METODOS.filter(m => metodos.has(m)),
      jogos,
      ...(contrato ? { contrato } : {}),
    }))
    .sort(
      (a, b) => b.jogos - a.jogos || (a.caminho < b.caminho ? -1 : a.caminho > b.caminho ? 1 : 0)
    )
}

/** Como o relatório mostra a conferência com o contrato (#167). */
export const ROTULO_DO_CONTRATO = Object.freeze({
  confere: 'confere',
  cortado: 'cortado pelo contrato',
  fora: 'fora do contrato',
  'sem-contrato': '—',
})

const rotuloDosMetodos = metodos => (metodos.length ? metodos.join(', ') : METODO_NAO_INFERIDO)

/**
 * Os caminhos da API que cada jogo contém (front #161, ADR 0012, passo 1):
 * agregado e por jogo. Só caminho e id de jogo: nada de dado de aluno.
 */
export function relatorioDosCaminhos(resultados) {
  const linhas = ['## Caminhos da API nos jogos (ADR 0012)', '']
  const agregado = agregarCaminhos(resultados)
  if (agregado.length === 0) {
    linhas.push('Nenhum caminho `/api/…` achado nos jogos.')
    return linhas.join('\n')
  }
  linhas.push('| caminho | método | jogos | contrato |', '|---|---|---|---|')
  for (const a of agregado) {
    linhas.push(
      `| \`${a.caminho}\` | ${rotuloDosMetodos(a.metodos)} | ${a.jogos} | ${ROTULO_DO_CONTRATO[a.contrato] ?? '—'} |`
    )
  }
  // Uma linha por jogo (e não um título por jogo, como nas seções de cima, que
  // só listam o jogo com achado): aqui quase todo jogo tem caminho.
  linhas.push('', 'Por jogo:', '')
  for (const r of resultados) {
    const caminhos = r.caminhos ?? []
    if (caminhos.length === 0) continue
    const lista = caminhos.map(c => `\`${c.caminho}\` (${rotuloDosMetodos(c.metodos)})`)
    linhas.push(`- **${r.id}**: ${lista.join(', ')}`)
  }
  const semCaminho = resultados.filter(r => (r.caminhos ?? []).length === 0).map(r => r.id)
  linhas.push(
    '',
    `Caminhos distintos: ${agregado.length}. Jogos sem caminho: ${semCaminho.length}` +
      (semCaminho.length ? ` (${semCaminho.join(', ')}).` : '.') +
      ' `…` no fim: o jogo completa o caminho em runtime.'
  )
  return linhas.join('\n')
}

/** Classes em que a reescrita `/api/**` do Hosting importa, na ordem do resumo. */
export const CLASSES_DA_ENTRADA = Object.freeze(['relativa', 'as-duas', 'absoluta', 'nenhuma'])

/**
 * Por onde cada jogo chama a API (front #116): contagem e ids por classe, e as
 * chamadas que não passam pelo Hosting, para conferir. Id de jogo e URL de
 * serviço não são dado de aluno.
 */
export function relatorioDaEntrada(resultados) {
  const linhas = ['## Por onde os jogos chamam a API (ADR 0011)', '']
  linhas.push('| classe | jogos | ids |', '|---|---|---|')
  for (const classe of CLASSES_DA_ENTRADA) {
    const ids = resultados.filter(r => (r.entrada ?? entradaDaApi(r)) === classe).map(r => r.id)
    linhas.push(`| ${classe} | ${ids.length} | ${ids.join(', ') || '—'} |`)
  }
  for (const r of resultados) {
    const fora = (r.api ?? []).filter(a => a.via !== 'hosting')
    if (fora.length === 0) continue
    linhas.push('', `### ${r.id} (${r.entrada ?? entradaDaApi(r)})`)
    for (const a of fora) linhas.push(`- ${a.via}: \`${a.trecho}\` em \`${a.arquivo}\``)
  }
  const relativas = resultados.filter(r =>
    ['relativa', 'as-duas'].includes(r.entrada ?? entradaDaApi(r))
  )
  linhas.push(
    '',
    relativas.length === 0
      ? 'Nenhum jogo chama a API pela reescrita do Hosting.'
      : `${relativas.length} jogo(s) chamam a API pela reescrita do Hosting: ela fica.`
  )
  return linhas.join('\n')
}

/**
 * Quais jogos leem `user_id` da URL (front #203, ADR 0016 passo 1): uma linha
 * por jogo e o agregado. Só id de jogo e a decisão; nenhum valor de query.
 * @param {{ id: string, userId?: 'le' | 'citado' | 'nada' }[]} resultados
 */
export function relatorioDoUserId(resultados) {
  const linhas = ['## Jogos que leem user_id da URL (ADR 0016)', '']
  linhas.push('| jogo | user_id |', '|---|---|')
  for (const r of resultados) {
    linhas.push(`| ${r.id} | ${LEITURA_DO_USER_ID[r.userId ?? 'nada']} |`)
  }
  const conta = tipo => resultados.filter(r => (r.userId ?? 'nada') === tipo).length
  linhas.push(
    '',
    `Leem user_id: ${conta('le')} de ${resultados.length}. Citam sem leitura perto: ` +
      `${conta('citado')}. Não achado: ${conta('nada')} (não prova que o jogo não lê).`
  )
  return linhas.join('\n')
}

/**
 * De onde cada jogo tira o `school_id` que manda (adapt2learn#118): uma linha
 * por jogo e o agregado. Só id de jogo e a classe; nenhum valor.
 * @param {{ id: string, escola?: 'da-url' | 'manda-sem-url' | 'nao-manda' }[]} resultados
 */
export function relatorioDaEscola(resultados) {
  const linhas = ['## De onde os jogos tiram o school_id (adapt2learn#118)', '']
  linhas.push('| jogo | school_id |', '|---|---|')
  for (const r of resultados) {
    linhas.push(`| ${r.id} | ${ORIGEM_DA_ESCOLA[r.escola ?? 'nao-manda']} |`)
  }
  const conta = tipo => resultados.filter(r => (r.escola ?? 'nao-manda') === tipo).length
  linhas.push(
    '',
    `Da URL da plataforma: ${conta('da-url')} de ${resultados.length}. ` +
      `Mandam sem leitura da URL achada: ${conta('manda-sem-url')} (conferir: é o que o 403 do passo 2 quebraria). ` +
      `Não mandam: ${conta('nao-manda')}.`
  )
  return linhas.join('\n')
}

function principal(argv) {
  const raiz = argv[2]
  if (!raiz || !statSync(raiz, { throwIfNoEntry: false })?.isDirectory()) {
    console.error('uso: node scripts/medir-caminhos-dos-jogos.mjs <pasta-com-um-jogo-por-subpasta>')
    return 2
  }
  // O contrato do repositório (#167): sem ele, os caminhos saem sem conferência.
  let rotas = []
  try {
    rotas = rotasDoContrato(
      JSON.parse(readFileSync(new URL('../contrato/openapi.json', import.meta.url), 'utf8'))
    )
  } catch {
    console.error('contrato/openapi.json não lido: os caminhos saem sem conferência')
  }
  const resultados = medirTodos(raiz, { rotas })
  if (resultados.length === 0) {
    console.error(`nenhum jogo em ${raiz}`)
    return 2
  }
  const texto = relatorio(resultados)
  console.log(texto)
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${texto}\n`)
  return 0
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  process.exitCode = principal(process.argv)
}
