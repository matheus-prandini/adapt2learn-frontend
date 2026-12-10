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
 * Também recusa JSON dessa pasta com campo de dado pessoal preenchido
 * (adapt2learn#469): e-mail com cara de e-mail, data de nascimento, CPF, RG ou
 * telefone, e nome junto de qualquer um deles no mesmo objeto. Nome sozinho
 * passa (personagem, item, fase).
 *
 * A mensagem nunca diz o valor. Chave: arquivo e caminho do campo. Dado
 * pessoal: só o caminho do campo e quantos arquivos, **sem o nome do arquivo**
 * (o resumo do run é público). Em lista, os índices viram `[*]`.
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

// --- dado pessoal (adapt2learn#469) ----------------------------------------

const EMAIL = new Set(['email', 'emailaddress', 'mail', 'correioeletronico'])
const NASCIMENTO = new Set([
  'birthday',
  'birthdate',
  'dateofbirth',
  'dob',
  'nascimento',
  'datanascimento',
  'datadenascimento',
  'dtnascimento',
  'datanasc',
  'dtnasc',
])
const DOCUMENTO = new Set(['cpf', 'rg', 'documento', 'telefone', 'celular', 'phone', 'phonenumber'])
const NOME = new Set(['name', 'nome', 'fullname', 'nomecompleto', 'studentname', 'nomedoaluno'])
const PARECE_EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/**
 * Que tipo de dado pessoal o campo traz, ou null. E-mail só conta com valor de
 * e-mail; nascimento, documento e telefone com qualquer texto ou número.
 * @param {string} nome
 * @param {unknown} valor
 * @returns {'email' | 'nascimento' | 'documento' | null}
 */
export function tipoDeDadoPessoal(nome, valor) {
  const n = normalizar(nome)
  const preenchido = temValor(valor) || (typeof valor === 'number' && Number.isFinite(valor))
  if (!preenchido) return null
  if (EMAIL.has(n))
    return typeof valor === 'string' && PARECE_EMAIL.test(valor.trim()) ? 'email' : null
  if (NASCIMENTO.has(n)) return 'nascimento'
  if (DOCUMENTO.has(n)) return 'documento'
  return null
}

const semIndice = caminho => caminho.replace(/\[\d+\]/g, '[*]')

/**
 * Campos de dado pessoal preenchidos num JSON já lido. Nome entra só quando o
 * mesmo objeto também traz outro dado pessoal. Caminhos sem índice e sem
 * repetição; nunca o valor.
 * @param {unknown} valor
 * @param {string} [onde]
 * @returns {string[]}
 */
export function dadosPessoaisNoJson(valor, onde = '') {
  const achados = new Set()
  const andar = (v, aqui) => {
    if (Array.isArray(v)) {
      v.forEach((item, i) => andar(item, `${aqui}[${i}]`))
      return
    }
    if (!v || typeof v !== 'object') return
    const pessoais = []
    const nomes = []
    for (const [campo, item] of Object.entries(v)) {
      const caminho = aqui ? `${aqui}.${campo}` : campo
      if (tipoDeDadoPessoal(campo, item)) pessoais.push(caminho)
      else if (NOME.has(normalizar(campo)) && temValor(item)) nomes.push(caminho)
      else andar(item, caminho)
    }
    for (const c of pessoais) achados.add(semIndice(c))
    if (pessoais.length) for (const c of nomes) achados.add(semIndice(c))
  }
  andar(valor, onde)
  return [...achados]
}

/** Dado pessoal num texto JSON; JSON quebrado não é conferido aqui (a chave é). */
export function dadosPessoaisNoTexto(texto) {
  try {
    return dadosPessoaisNoJson(JSON.parse(texto))
  } catch {
    return []
  }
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
 * O portão inteiro: chave e dado pessoal em `StreamingAssets/`.
 * @param {string} raiz
 * @returns {{ arquivo: string, campo: string, tipo: 'chave' | 'dado pessoal' }[]}
 */
export function procurarNoQueEServido(raiz) {
  const achados = []
  for (const cheio of jsonsServidos(raiz)) {
    const arquivo = relative(raiz, cheio).split(sep).join('/')
    const texto = readFileSync(cheio, 'utf8')
    for (const campo of chavesNoTexto(texto)) achados.push({ arquivo, campo, tipo: 'chave' })
    for (const campo of dadosPessoaisNoTexto(texto))
      achados.push({ arquivo, campo, tipo: 'dado pessoal' })
  }
  return achados
}

/**
 * Arquivos por campo de dado pessoal: o nome do arquivo não sai no resumo
 * (o resumo do run é público e diria onde está o arquivo servido).
 * @param {{ arquivo: string, campo: string, tipo?: string }[]} achados
 */
function pessoaisPorCampo(achados) {
  const porCampo = new Map()
  for (const a of achados) {
    if (a.tipo !== 'dado pessoal') continue
    porCampo.set(a.campo, (porCampo.get(a.campo) ?? new Set()).add(a.arquivo))
  }
  return porCampo
}

const arquivos = n => `${n} ${n === 1 ? 'arquivo' : 'arquivos'}`

/**
 * Resumo do run, nunca o valor. Chave: arquivo e campo. Dado pessoal: só o
 * caminho do campo e quantos arquivos o trazem, sem o nome do arquivo.
 * @param {{ arquivo: string, campo: string, tipo?: string }[]} achados
 */
export function resumoDasChaves(achados) {
  const titulo = `### Chave ou dado pessoal em ${PASTA_SERVIDA}/ (ADR 0015)`
  if (achados.length === 0)
    return `${titulo}\n\n✅ Nenhum campo de chave nem de dado pessoal preenchido.\n`
  const linhas = achados
    .filter(a => a.tipo !== 'dado pessoal')
    .map(a => `- \`${a.arquivo}\`: campo \`${a.campo}\`${a.tipo ? ` (${a.tipo})` : ''}`)
  for (const [campo, nomes] of pessoaisPorCampo(achados))
    linhas.push(`- dado pessoal: campo \`${campo}\` (em ${arquivos(nomes.size)})`)
  return `${titulo}\n\n❌ A versão não é publicada: ${PASTA_SERVIDA}/ é servido a quem abre o jogo.\n\n${linhas.join('\n')}\n`
}

/**
 * Uma linha para o resumo de outro script (cópia das versões ativas). Chave
 * cita o arquivo; dado pessoal, só quantos arquivos.
 * @param {{ arquivo: string, campo: string, tipo: string }[]} achados
 */
export function motivoCurto(achados) {
  const partes = []
  const comChave = [...new Set(achados.filter(a => a.tipo === 'chave').map(a => a.arquivo))]
  if (comChave.length) partes.push(`chave em ${comChave.map(a => `\`${a}\``).join(', ')}`)
  const comPessoal = new Set(achados.filter(a => a.tipo === 'dado pessoal').map(a => a.arquivo))
  if (comPessoal.size) partes.push(`dado pessoal em ${arquivos(comPessoal.size)}`)
  return partes.join('; ')
}

function principal(argv) {
  const pasta = argv[2]
  if (!pasta || !statSync(pasta, { throwIfNoEntry: false })?.isDirectory()) {
    console.error('uso: node scripts/recusar-chave-no-jogo.mjs <pasta-da-versão>')
    return 2
  }
  const achados = procurarNoQueEServido(pasta)
  const resumo = resumoDasChaves(achados)
  console.log(resumo)
  if (process.env.GITHUB_STEP_SUMMARY)
    appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${resumo}\n`)
  if (achados.length) {
    console.log(
      `::error::${achados.length} campo(s) de chave ou dado pessoal em ${PASTA_SERVIDA}/: a versão não é publicada.`
    )
    return 1
  }
  return 0
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  process.exitCode = principal(process.argv)
}
