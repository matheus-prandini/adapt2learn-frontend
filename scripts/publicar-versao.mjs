#!/usr/bin/env node
/**
 * Publica a pasta extraída de uma versão de jogo em `public/games/<id>/<versao>/`
 * (ADR 0009 do backend, §1). É o passo de escrita do `copiar-versoes-ativas.mjs`
 * e do `deploy_game.yml`, num lugar só.
 *
 * - O lixo de sistema (`.DS_Store`, `__MACOSX/`…) não sobe (front #232).
 * - Todo objeto da versão leva `Cache-Control: public, max-age=31536000,
 *   immutable` gravado: é o que o Storage manda quando o arquivo sai por URL
 *   assinada (fe#236), e a versão nunca muda.
 * - Com `--comprimir` (fe#236), `.wasm`, `.data`, `.js`, `.mjs`, `.json`,
 *   `.html` e `.htm` sobem já em gzip -9, com `Content-Encoding: gzip` no
 *   objeto. O navegador descomprime antes de entregar ao jogo: os bytes que o
 *   jogo recebe são os do build. Arquivo que não encolhe sobe cru. O md5 e o tamanho do arquivo original vão em
 *   metadado (`a2l-original-md5`, em hex, e `a2l-original-tamanho`), para a
 *   cópia e a trava continuarem comparando a versão com o apelido.
 *   Só comprime se a `serveGame` do site já serve gzip gravado (o cabeçalho
 *   `X-ServeGame-Gzip: 1`, ver `functions/README.md`). A de antes devolveria o
 *   arquivo descomprimido com o `Content-Length` do comprimido, e o jogo não
 *   abriria. A conferência é de quem chama (`serveGameServeGzip`).
 * - `.br`/`.gz` do Unity, áudio, imagem e o resto sobem como estão.
 * - O marcador `.publicada` sobe por último. Nada é apagado no bucket.
 *
 * Uso (deploy_game.yml):
 *   node scripts/publicar-versao.mjs --bucket <b> --id <id> --versao <v> --pasta <dir>
 *     [--comprimir --site https://…]
 * Sai 0 publicada (ou já estava), 1 erro, 2 argumento.
 */
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { gzipSync } from 'node:zlib'

export const MARCADOR = '.publicada'
export const CACHE_DA_VERSAO = 'public, max-age=31536000, immutable'
export const COMPRIMIVEIS = /\.(wasm|data|js|mjs|json|html|htm)$/i
export const META_MD5 = 'a2l-original-md5'
export const META_TAMANHO = 'a2l-original-tamanho'
/** O cabeçalho que a serveGame que serve gzip gravado manda em toda resposta. */
export const CABECALHO_GZIP = 'x-servegame-gzip'

/** O tipo gravado no objeto comprimido (a serveGame decide o dela pela extensão). */
const TIPOS = {
  '.wasm': 'application/wasm',
  '.data': 'application/octet-stream',
  '.js': 'application/javascript',
  '.mjs': 'application/javascript',
  '.json': 'application/json',
  '.html': 'text/html; charset=utf-8',
  '.htm': 'text/html; charset=utf-8',
}

/**
 * Lixo que o sistema operacional de quem montou o ZIP deixa junto (front #232):
 * `.DS_Store`, os `._*` (AppleDouble) e a pasta `__MACOSX/` do Finder do Mac,
 * `Thumbs.db`, `ehthumbs.db` e `desktop.ini` do Windows. Nenhum jogo lê esses
 * arquivos, e o apelido muitas vezes não os tem. A lista é fechada de
 * propósito: um arquivo do jogo que falte de um lado continua recusando, e é
 * isso que mantém os JohnMagicCoins limpos pela adapt2learn#407 fora da cópia.
 * @param {string} caminho relativo, com `/`
 */
export function ehLixoDeSistema(caminho) {
  const partes = String(caminho).split('/')
  if (partes.slice(0, -1).includes('__MACOSX')) return true
  const nome = partes[partes.length - 1]
  return (
    nome === '.DS_Store' ||
    nome.startsWith('._') ||
    nome === 'Thumbs.db' ||
    nome === 'ehthumbs.db' ||
    nome === 'desktop.ini'
  )
}

/**
 * Apaga o lixo de sistema de uma pasta local, para ele não subir na cópia.
 * Roda depois dos portões, que olham a pasta inteira, como veio no ZIP.
 * @returns {string[]} o que foi apagado, relativo à pasta
 */
export function tirarLixoDeSistema(pasta) {
  const apagados = []
  const andar = dir => {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      const p = join(dir, e.name)
      const rel = relative(pasta, p).split('\\').join('/')
      if (e.isDirectory() && e.name === '__MACOSX') {
        rmSync(p, { recursive: true, force: true })
        apagados.push(`${rel}/`)
      } else if (e.isDirectory()) andar(p)
      else if (ehLixoDeSistema(rel)) {
        rmSync(p, { force: true })
        apagados.push(rel)
      }
    }
  }
  andar(pasta)
  return apagados.sort()
}

/** Se o arquivo sobe em gzip (só com `--comprimir`). */
export function comprimivel(rel) {
  return COMPRIMIVEIS.test(rel) && !ehLixoDeSistema(rel)
}

/** gzip -9 sem data no cabeçalho: o mesmo arquivo dá sempre os mesmos bytes. */
export function gzipDeterministico(buffer) {
  return gzipSync(buffer, { level: 9 })
}

export const md5Hex = buffer => createHash('md5').update(buffer).digest('hex')
export const hexParaBase64 = hex =>
  /^[0-9a-f]{32}$/i.test(String(hex)) ? Buffer.from(hex, 'hex').toString('base64') : null

function arquivosDa(pasta) {
  const lista = []
  const andar = dir => {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      const p = join(dir, e.name)
      if (e.isDirectory()) andar(p)
      else if (e.isFile()) lista.push(relative(pasta, p).split('\\').join('/'))
    }
  }
  andar(pasta)
  return lista.sort()
}

/**
 * Os argumentos do `gcloud storage cp` de um arquivo comprimido.
 * O md5 vai em hex: base64 tem `=` e `+`, que o `--custom-metadata` não aceita bem.
 */
export function argsDoComprimido(local, destino, rel, original) {
  const ext = rel.slice(rel.lastIndexOf('.')).toLowerCase()
  return [
    'storage',
    'cp',
    local,
    `${destino}/${rel}`,
    '--content-encoding=gzip',
    `--content-type=${TIPOS[ext] ?? 'application/octet-stream'}`,
    `--cache-control=${CACHE_DA_VERSAO}`,
    `--custom-metadata=${META_MD5}=${original.md5},${META_TAMANHO}=${original.tamanho}`,
  ]
}

/**
 * Escreve a versão no bucket. `pasta` é consumida (o lixo e os comprimíveis
 * saem dela). Os comandos passam por `rodar`, para o teste ver o que seria
 * escrito.
 * @param {{ pasta: string, destino: string, versao: string, comprimir?: boolean,
 *   rodar: (cmd: string, args: string[], opcoes?: object) => unknown }} a
 * @returns {{ comprimidos: { rel: string, antes: number, depois: number }[] }}
 */
export function publicarVersao({ pasta, destino, versao, comprimir = false, rodar }) {
  tirarLixoDeSistema(pasta)
  const comprimidos = []
  const lote = []
  if (comprimir) {
    const area = join(dirname(pasta), 'gzip')
    for (const rel of arquivosDa(pasta).filter(comprimivel)) {
      const origem = join(pasta, rel)
      const bruto = readFileSync(origem)
      const gz = gzipDeterministico(bruto)
      // Arquivo minúsculo que cresce no gzip sobe cru.
      if (gz.length >= bruto.length) continue
      const local = join(area, rel)
      mkdirSync(dirname(local), { recursive: true })
      writeFileSync(local, gz)
      rmSync(origem, { force: true })
      lote.push({ local, rel, original: { md5: md5Hex(bruto), tamanho: bruto.length } })
      comprimidos.push({ rel, antes: bruto.length, depois: gz.length })
    }
  }
  if (arquivosDa(pasta).length) {
    // Sem -d: nunca apaga nada no destino.
    rodar(
      'gsutil',
      ['-m', '-q', '-h', `Cache-Control:${CACHE_DA_VERSAO}`, 'rsync', '-r', pasta, destino],
      {
        stdio: 'inherit',
      }
    )
  }
  for (const { local, rel, original } of lote) {
    rodar('gcloud', argsDoComprimido(local, destino, rel, original), { stdio: 'inherit' })
  }
  rodar('gsutil', ['-q', 'cp', '-', `${destino}/${MARCADOR}`], { input: `${versao}\n` })
  return { comprimidos }
}

/**
 * Se a serveGame do site já serve gzip gravado: o cabeçalho `X-ServeGame-Gzip`
 * numa resposta dela (o 404 de um caminho que não existe chega lá sem tocar em
 * jogo nenhum).
 * @param {string} site `https://host`
 * @param {{ fetch?: typeof fetch }} [mundo]
 */
export async function serveGameServeGzip(site, { fetch: f = fetch } = {}) {
  if (!/^https:\/\/[A-Za-z0-9.-]+$/.test(String(site))) return false
  try {
    const resp = await f(`${site}/games/smokeservegame/nao-existe.txt`, {
      method: 'HEAD',
      redirect: 'manual',
      signal: AbortSignal.timeout(10_000),
    })
    return resp.headers?.get?.(CABECALHO_GZIP) === '1'
  } catch {
    return false
  }
}

/** Texto curto, para o resumo, de quanto encolheu. */
export function resumoDaCompressao(comprimidos) {
  if (!comprimidos.length) return 'nada comprimido'
  const antes = comprimidos.reduce((s, c) => s + c.antes, 0)
  const depois = comprimidos.reduce((s, c) => s + c.depois, 0)
  const mb = n => (n / 1e6).toFixed(1)
  return `${comprimidos.length} arquivo(s) em gzip: ${mb(antes)} → ${mb(depois)} MB`
}

function rodarDeVerdade(cmd, args, opcoes = {}) {
  return execFileSync(cmd, args, { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024, ...opcoes })
}

export async function principal(argv, { rodar = rodarDeVerdade, fetch: f = fetch } = {}) {
  const valor = nome => {
    const i = argv.indexOf(nome)
    return i > -1 ? (argv[i + 1] ?? '') : ''
  }
  const bucket = valor('--bucket')
  const id = valor('--id')
  const versao = valor('--versao')
  const pasta = valor('--pasta')
  const site = valor('--site')
  const comprimir = argv.includes('--comprimir')
  if (
    !/^[A-Za-z0-9._-]+$/.test(bucket) ||
    !/^[A-Za-z0-9]{1,64}$/.test(id) ||
    !/^[0-9]{14}$/.test(versao) ||
    !pasta ||
    !statSync(pasta, { throwIfNoEntry: false })?.isDirectory()
  ) {
    console.error(
      'uso: node scripts/publicar-versao.mjs --bucket <b> --id <id> --versao <14 dígitos> --pasta <dir> [--comprimir --site https://…]'
    )
    return 2
  }
  const destino = `gs://${bucket}/public/games/${id}/${versao}`
  try {
    rodar('gsutil', ['-q', 'stat', `${destino}/${MARCADOR}`])
    console.log(`::notice::A versão ${versao} de ${id} já está publicada; não é sobrescrita.`)
    return 0
  } catch {
    // não publicada: segue
  }
  if (comprimir && !(await serveGameServeGzip(site, { fetch: f }))) {
    console.error(
      '::error::--comprimir pedido, mas a serveGame do site não serve gzip gravado (falta o Run do deploy_servegame). Nada foi escrito.'
    )
    return 1
  }
  // publicarVersao consome a pasta (lixo e comprimíveis saem dela): trabalha
  // numa cópia, porque o deploy_game sincroniza o apelido da mesma pasta, com -d.
  const area = mkdtempSync(join(tmpdir(), `publicar-${id}-`))
  try {
    const copia = join(area, 'versao')
    cpSync(pasta, copia, { recursive: true })
    const { comprimidos } = publicarVersao({
      pasta: copia,
      destino,
      versao,
      comprimir,
      rodar,
    })
    console.log(`Publicada ${id}/${versao}: ${resumoDaCompressao(comprimidos)}`)
    return 0
  } finally {
    rmSync(area, { recursive: true, force: true })
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  principal(process.argv).then(
    c => {
      process.exitCode = c
    },
    err => {
      console.error(`::error::${String(err?.message ?? err).split('\n')[0]}`)
      process.exitCode = 1
    }
  )
}
