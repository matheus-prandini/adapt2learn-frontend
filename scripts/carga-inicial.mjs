// Mede o JavaScript que o navegador baixa ao abrir a plataforma (a carga
// inicial do aluno) e falha se passar do teto. Roda no CI depois do build.
//
// A carga inicial é o script de entrada do build/index.html MAIS os
// modulepreload que ele declara: o navegador baixa todos antes de pintar.
// Medir só o chunk de entrada engana, porque o bundler pode mover código
// entre a entrada e um chunk pré-carregado sem mudar o total.
//
// Uso: node scripts/carga-inicial.mjs [pasta do build]
import { readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { gzipSync } from 'node:zlib'
import { fileURLToPath } from 'node:url'

// Tetos em bytes. Em 08/12/2026 a carga era 420 kB (126,1 kB com gzip, nível 9).
// Subir o teto é decisão de PR, com o motivo escrito: o aluno abre a
// plataforma numa escola com internet ruim.
export const TETO_BYTES = 460_000
export const TETO_GZIP_BYTES = 140_000

/** Caminhos de JS que o index.html carrega antes de pintar, sem repetição. */
export function scriptsDaCargaInicial(html) {
  const caminhos = []
  const tags = html.match(/<(script|link)\b[^>]*>/gi) ?? []
  for (const tag of tags) {
    const ehEntrada = /^<script\b/i.test(tag) && /\btype=["']module["']/i.test(tag)
    const ehPreload = /^<link\b/i.test(tag) && /\brel=["']modulepreload["']/i.test(tag)
    if (!ehEntrada && !ehPreload) continue
    const alvo = tag.match(/\b(?:src|href)=["']([^"']+)["']/i)?.[1]
    if (!alvo || /^(?:[a-z]+:)?\/\//i.test(alvo)) continue
    const caminho = alvo.replace(/^\//, '')
    if (!caminhos.includes(caminho)) caminhos.push(caminho)
  }
  return caminhos
}

/** Compara a medição com os tetos; devolve a lista de estouros (vazia = ok). */
export function estourosDoTeto({ bytes, gzip }, tetos = {}) {
  const teto = tetos.bytes ?? TETO_BYTES
  const tetoGzip = tetos.gzip ?? TETO_GZIP_BYTES
  const estouros = []
  if (bytes > teto) estouros.push(`${kb(bytes)} passa do teto de ${kb(teto)}`)
  if (gzip > tetoGzip) estouros.push(`${kb(gzip)} com gzip passa do teto de ${kb(tetoGzip)}`)
  return estouros
}

export function kb(bytes) {
  return `${(bytes / 1000).toFixed(1)} kB`
}

function medir(pasta) {
  const html = readFileSync(join(pasta, 'index.html'), 'utf8')
  const caminhos = scriptsDaCargaInicial(html)
  if (caminhos.length === 0) throw new Error('nenhum script de entrada no index.html')
  let bytes = 0
  let gzip = 0
  for (const caminho of caminhos) {
    const arquivo = join(pasta, caminho)
    const conteudo = readFileSync(arquivo)
    bytes += statSync(arquivo).size
    gzip += gzipSync(conteudo, { level: 9 }).length
    console.log(`  ${caminho}  ${kb(conteudo.length)}`)
  }
  return { bytes, gzip }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const pasta = process.argv[2] ?? 'build'
  console.log(`Carga inicial (${pasta}/index.html):`)
  const medida = medir(pasta)
  console.log(`Total: ${kb(medida.bytes)} (${kb(medida.gzip)} com gzip)`)
  const estouros = estourosDoTeto(medida)
  if (estouros.length > 0) {
    for (const e of estouros) console.error(`ERRO: carga inicial do aluno: ${e}`)
    process.exit(1)
  }
}
