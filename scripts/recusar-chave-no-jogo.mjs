#!/usr/bin/env node
/**
 * Portão de segredo na versão de jogo (ADR 0015 do backend, passo 1; #186).
 *
 * Tudo o que está em `StreamingAssets/` é servido como arquivo comum: quem
 * abre o jogo consegue baixar. Por isso a publicação é recusada quando um JSON
 * dessa pasta traz um campo com nome de chave (`api_key`, `apiKey`, `key`,
 * `secret`, `token` e variações como `openaiApiKey` ou `accessToken`) com
 * valor de texto não vazio.
 *
 * A mensagem diz só o arquivo e o caminho do campo, **nunca o valor**.
 *
 * Uso: `node scripts/recusar-chave-no-jogo.mjs <pasta-da-versão>`.
 * Sai 0 se pode publicar, 1 se recusa, 2 em erro de uso.
 */
import { appendFileSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

/** Pasta do Unity cujo conteúdo é servido como está. */
export const PASTA_SERVIDA = 'StreamingAssets'

const normalizar = nome =>
  String(nome)
    .toLowerCase()
    .replace(/[_\-\s.]/g, '')
const FINAIS = ['apikey', 'secret', 'secretkey', 'token']

/**
 * O nome do campo é de chave? `key` só sozinho (para não pegar `monkey`);
 * os outros também como final (`openaiApiKey`, `clientSecret`, `accessToken`).
 * @param {string} nome
 */
export function ehCampoDeChave(nome) {
  const n = normalizar(nome)
  if (n === 'key') return true
  return FINAIS.some(f => n === f || n.endsWith(f))
}

const temValor = v => typeof v === 'string' && v.trim() !== ''

/**
 * Os campos de chave com valor, num JSON já lido. Só o caminho do campo.
 * @param {unknown} valor
 * @param {string} [onde]
 * @returns {string[]}
 */
export function chavesNoJson(valor, onde = '') {
  const achados = []
  if (Array.isArray(valor)) {
    valor.forEach((item, i) => achados.push(...chavesNoJson(item, `${onde}[${i}]`)))
  } else if (valor && typeof valor === 'object') {
    for (const [campo, item] of Object.entries(valor)) {
      const caminho = onde ? `${onde}.${campo}` : campo
      if (ehCampoDeChave(campo) && temValor(item)) achados.push(caminho)
      else achados.push(...chavesNoJson(item, caminho))
    }
  }
  return achados
}

/**
 * Os campos de chave com valor num texto JSON. Se o texto não for JSON válido,
 * procura `"campo": "valor"` direto no texto, para um arquivo quebrado não
 * passar sem conferência.
 * @param {string} texto
 * @returns {string[]}
 */
export function chavesNoTexto(texto) {
  try {
    return chavesNoJson(JSON.parse(texto))
  } catch {
    const achados = []
    for (const m of texto.matchAll(/"([^"\\]{1,100})"\s*:\s*"((?:[^"\\]|\\.)*)"/g)) {
      if (ehCampoDeChave(m[1]) && m[2].trim() !== '') achados.push(m[1])
    }
    return achados
  }
}

/**
 * Os `.json` dentro de qualquer pasta `StreamingAssets/` da versão.
 * @param {string} raiz
 * @returns {string[]} caminhos absolutos
 */
export function jsonsServidos(raiz) {
  const saida = []
  const andar = (pasta, dentro) => {
    for (const nome of readdirSync(pasta)) {
      const cheio = join(pasta, nome)
      const st = statSync(cheio)
      if (st.isDirectory())
        andar(cheio, dentro || nome.toLowerCase() === PASTA_SERVIDA.toLowerCase())
      else if (dentro && nome.toLowerCase().endsWith('.json')) saida.push(cheio)
    }
  }
  andar(raiz, false)
  return saida.sort()
}

/**
 * @param {string} raiz
 * @returns {{ arquivo: string, campo: string }[]}
 */
export function procurarChaves(raiz) {
  const achados = []
  for (const cheio of jsonsServidos(raiz)) {
    const arquivo = relative(raiz, cheio).split(sep).join('/')
    for (const campo of chavesNoTexto(readFileSync(cheio, 'utf8'))) achados.push({ arquivo, campo })
  }
  return achados
}

/**
 * Resumo do run: arquivo e campo, nunca o valor.
 * @param {{ arquivo: string, campo: string }[]} achados
 */
export function resumoDasChaves(achados) {
  const titulo = `### Chave em ${PASTA_SERVIDA}/ (ADR 0015)`
  if (achados.length === 0) return `${titulo}\n\n✅ Nenhum campo de chave com valor.\n`
  return `${titulo}\n\n❌ A versão não é publicada: ${PASTA_SERVIDA}/ é servido a quem abre o jogo.\n\n${achados
    .map(a => `- \`${a.arquivo}\`: campo \`${a.campo}\``)
    .join('\n')}\n`
}

function principal(argv) {
  const pasta = argv[2]
  if (!pasta || !statSync(pasta, { throwIfNoEntry: false })?.isDirectory()) {
    console.error('uso: node scripts/recusar-chave-no-jogo.mjs <pasta-da-versão>')
    return 2
  }
  const achados = procurarChaves(pasta)
  const resumo = resumoDasChaves(achados)
  console.log(resumo)
  if (process.env.GITHUB_STEP_SUMMARY)
    appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${resumo}\n`)
  if (achados.length) {
    console.log(
      `::error::${achados.length} campo(s) de chave com valor em ${PASTA_SERVIDA}/: a versão não é publicada.`
    )
    return 1
  }
  return 0
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  process.exitCode = principal(process.argv)
}
