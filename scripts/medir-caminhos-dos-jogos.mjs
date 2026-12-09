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
  const apiVista = new Set()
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
      continue
    }
    lidos += 1
    const html = ['.html', '.htm'].includes(extensao(base))
    const doTexto = classificarTexto(texto, { html })
    for (const a of doTexto) achados.push({ arquivo: nome, ...a })
    juntaApi(nome, semHost(doTexto))
    juntaApi(nome, chamadasComHost(texto))
  }
  return { lidos, binarios, ilegiveis, achados, api }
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
export function medirTodos(raiz) {
  const jogos = readdirSync(raiz, { withFileTypes: true })
    .filter(e => e.isDirectory())
    .map(e => e.name)
    .sort()
  return jogos.map(id => {
    const medida = medirJogo(join(raiz, id))
    return { id, veredito: veredito(medida), entrada: entradaDaApi(medida), ...medida }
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

function principal(argv) {
  const raiz = argv[2]
  if (!raiz || !statSync(raiz, { throwIfNoEntry: false })?.isDirectory()) {
    console.error('uso: node scripts/medir-caminhos-dos-jogos.mjs <pasta-com-um-jogo-por-subpasta>')
    return 2
  }
  const resultados = medirTodos(raiz)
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
