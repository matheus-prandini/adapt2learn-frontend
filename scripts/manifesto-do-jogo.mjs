#!/usr/bin/env node
/**
 * Portão do manifesto da versão de jogo (ADR 0012 do backend, passo 4; #162).
 *
 * O `game.json` diz o que a versão do jogo usa da plataforma: os parâmetros
 * da query string que lê, as operações da API que chama, os eventos que grava
 * e o formato das alternativas. Aqui ele é conferido antes de a versão ser
 * publicada:
 *
 * - contra `contrato/game.schema.json` (JSON Schema 2020-12, copiado do
 *   backend);
 * - `operacoes` contra o recorte dos jogos (`contrato/jogo.openapi.json`);
 * - `id` e `versao` contra os inputs do deploy.
 *
 * Manifesto inválido recusa a publicação. Sem manifesto, publica com aviso:
 * recusar a ausência é decisão posterior, com o número de quantos já declaram.
 *
 * O validador cobre só as palavras do esquema que o arquivo usa hoje, e
 * recusa qualquer outra (falha fechada): se o backend passar a usar uma
 * palavra nova, o deploy para e diz qual, em vez de deixar passar sem conferir.
 * Sem dependência: o passo roda antes de qualquer `npm ci`.
 *
 * Uso: `node scripts/manifesto-do-jogo.mjs <pasta-da-versão> --id <game_id> --versao <AAAAMMDDhhmmss>`.
 * Sai 0 se pode publicar (válido ou ausente), 1 se recusa, 2 em erro de uso.
 */
import { appendFileSync, existsSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

/** Nome do manifesto na raiz da versão (ao lado do index.html). */
export const NOME_DO_MANIFESTO = 'game.json'

/** Palavras que só anotam: não restringem nada. */
const ANOTACOES = new Set(['$id', '$schema', 'title', 'description'])

/** Palavras que o validador sabe conferir. */
const CONFERIDAS = new Set([
  'anyOf',
  'const',
  'minItems',
  'maxItems',
  'type',
  'properties',
  'required',
  'additionalProperties',
  'items',
  'enum',
  'pattern',
  'minLength',
  'maxLength',
  'uniqueItems',
  'minimum',
  'maximum',
])

const tipoDe = valor => (valor === null ? 'null' : Array.isArray(valor) ? 'array' : typeof valor)

const iguais = (a, b) => JSON.stringify(a) === JSON.stringify(b)

/**
 * Valida `valor` contra `esquema`, no subconjunto do JSON Schema 2020-12 que o
 * `game.schema.json` usa. Palavra fora desse subconjunto vira erro.
 * @param {unknown} valor
 * @param {Record<string, any>} esquema
 * @param {string} [onde] caminho no documento, para a mensagem
 * @returns {string[]} erros; vazio = válido
 */
export function validarPeloEsquema(valor, esquema, onde = '') {
  const lugar = onde || '(raiz)'
  if (!esquema || typeof esquema !== 'object' || Array.isArray(esquema)) {
    return [`${lugar}: esquema inválido`]
  }
  const erros = []
  for (const palavra of Object.keys(esquema)) {
    if (!ANOTACOES.has(palavra) && !CONFERIDAS.has(palavra)) {
      erros.push(`${lugar}: palavra do esquema não suportada pelo validador: ${palavra}`)
    }
  }
  if (erros.length) return erros

  if (esquema.anyOf !== undefined) {
    const tentativas = esquema.anyOf.map(sub => validarPeloEsquema(valor, sub, onde))
    if (!tentativas.some(t => t.length === 0)) {
      erros.push(
        `${lugar}: não casa com nenhuma das ${esquema.anyOf.length} formas aceitas (${tentativas
          .map(t => t[0])
          .join(' | ')})`
      )
      return erros
    }
  }
  if (esquema.const !== undefined && !iguais(esquema.const, valor)) {
    erros.push(`${lugar}: tem de ser ${JSON.stringify(esquema.const)}`)
  }
  const tipo = tipoDe(valor)
  if (esquema.type !== undefined) {
    const esperado = esquema.type
    const casa = esperado === 'integer' ? Number.isInteger(valor) : esperado === tipo
    if (!casa) return [`${lugar}: esperado ${esperado}, veio ${tipo}`]
  }
  if (esquema.enum !== undefined && !esquema.enum.some(e => iguais(e, valor))) {
    erros.push(`${lugar}: ${JSON.stringify(valor)} não está entre ${JSON.stringify(esquema.enum)}`)
  }
  if (tipo === 'number') {
    if (esquema.minimum !== undefined && valor < esquema.minimum) {
      erros.push(`${lugar}: menor que ${esquema.minimum}`)
    }
    if (esquema.maximum !== undefined && valor > esquema.maximum) {
      erros.push(`${lugar}: maior que ${esquema.maximum}`)
    }
  }
  if (tipo === 'string') {
    const tamanho = [...valor].length
    if (esquema.minLength !== undefined && tamanho < esquema.minLength) {
      erros.push(`${lugar}: menor que ${esquema.minLength} caractere(s)`)
    }
    if (esquema.maxLength !== undefined && tamanho > esquema.maxLength) {
      erros.push(`${lugar}: maior que ${esquema.maxLength} caracteres`)
    }
    if (esquema.pattern !== undefined && !new RegExp(esquema.pattern, 'u').test(valor)) {
      erros.push(`${lugar}: não segue o formato ${esquema.pattern}`)
    }
  }
  if (tipo === 'array') {
    if (esquema.minItems !== undefined && valor.length < esquema.minItems) {
      erros.push(`${lugar}: menos de ${esquema.minItems} item(ns)`)
    }
    if (esquema.maxItems !== undefined && valor.length > esquema.maxItems) {
      erros.push(`${lugar}: mais de ${esquema.maxItems} itens`)
    }
    if (esquema.uniqueItems === true) {
      const vistos = new Set()
      for (const item of valor) {
        const chave = JSON.stringify(item)
        if (vistos.has(chave)) erros.push(`${lugar}: item repetido ${chave}`)
        vistos.add(chave)
      }
    }
    if (esquema.items !== undefined) {
      valor.forEach((item, i) => {
        erros.push(...validarPeloEsquema(item, esquema.items, `${onde}[${i}]`))
      })
    }
  }
  if (tipo === 'object') {
    const propriedades = esquema.properties ?? {}
    for (const campo of esquema.required ?? []) {
      if (!Object.hasOwn(valor, campo)) erros.push(`${lugar}: falta o campo ${campo}`)
    }
    for (const [campo, item] of Object.entries(valor)) {
      const caminho = onde ? `${onde}.${campo}` : campo
      if (Object.hasOwn(propriedades, campo)) {
        erros.push(...validarPeloEsquema(item, propriedades[campo], caminho))
      } else if (esquema.additionalProperties === false) {
        erros.push(`${caminho}: campo não previsto no esquema`)
      } else if (
        esquema.additionalProperties !== undefined &&
        esquema.additionalProperties !== true
      ) {
        erros.push(...validarPeloEsquema(item, esquema.additionalProperties, caminho))
      }
    }
  }
  return erros
}

/**
 * As operações do recorte dos jogos, como `POST /api/igplato/answer`.
 * @param {unknown} openapi
 * @returns {Set<string>}
 */
export function operacoesDoRecorte(openapi) {
  const caminhos = /** @type {any} */ (openapi)?.paths
  const ops = new Set()
  if (!caminhos || typeof caminhos !== 'object') return ops
  for (const [caminho, metodos] of Object.entries(caminhos)) {
    for (const metodo of Object.keys(metodos ?? {})) {
      ops.add(`${metodo.toUpperCase()} ${caminho}`)
    }
  }
  return ops
}

/**
 * `ia.agentes[].id` repetido (ADR 0015): o JSON Schema não expressa unicidade
 * por chave, e o backend confere à parte (`scripts/esquema_do_jogo.py`).
 * @param {unknown} manifesto
 * @returns {string[]}
 */
export function idsRepetidosDaIa(manifesto) {
  const agentes = /** @type {any} */ (manifesto)?.ia?.agentes
  if (!Array.isArray(agentes)) return []
  const vistos = new Set()
  const erros = []
  agentes.forEach((agente, i) => {
    const id = agente && typeof agente === 'object' ? agente.id : undefined
    if (typeof id !== 'string') return
    if (vistos.has(id)) erros.push(`ia.agentes[${i}].id: ${JSON.stringify(id)} repetido`)
    vistos.add(id)
  })
  return erros
}

/**
 * Confere o manifesto de uma versão.
 * @param {{ texto: string | null, esquema: object, recorte: object, gameId: string, versao: string }} entrada
 *   `texto` null = a versão não traz manifesto.
 * @returns {{ situacao: 'ausente' | 'valido' | 'invalido', erros: string[] }}
 */
export function conferirManifesto({ texto, esquema, recorte, gameId, versao }) {
  if (texto === null || texto === undefined) return { situacao: 'ausente', erros: [] }
  let manifesto
  try {
    manifesto = JSON.parse(texto)
  } catch (e) {
    return { situacao: 'invalido', erros: [`${NOME_DO_MANIFESTO} não é JSON válido: ${e.message}`] }
  }
  const erros = validarPeloEsquema(manifesto, /** @type {any} */ (esquema))
  erros.push(...idsRepetidosDaIa(manifesto))
  if (tipoDe(manifesto) === 'object') {
    const ops = operacoesDoRecorte(recorte)
    if (ops.size === 0) erros.push('recorte dos jogos vazio ou ilegível')
    if (Array.isArray(manifesto.operacoes)) {
      for (const op of manifesto.operacoes) {
        if (ops.size && !ops.has(op)) {
          erros.push(`operacoes: ${JSON.stringify(op)} fora do recorte dos jogos`)
        }
      }
    }
    if (Object.hasOwn(manifesto, 'id') && manifesto.id !== gameId) {
      erros.push(
        `id: o manifesto diz ${JSON.stringify(manifesto.id)}, o deploy é de ${JSON.stringify(gameId)}`
      )
    }
    if (Object.hasOwn(manifesto, 'versao') && manifesto.versao !== versao) {
      erros.push(
        `versao: o manifesto diz ${JSON.stringify(manifesto.versao)}, o deploy é da ${JSON.stringify(versao)}`
      )
    }
  }
  return { situacao: erros.length ? 'invalido' : 'valido', erros }
}

/**
 * Texto do resumo do run.
 * @param {{ situacao: string, erros: string[] }} resultado
 * @param {{ gameId: string, versao: string }} alvo
 */
export function resumoDoManifesto(resultado, { gameId, versao }) {
  const titulo = `### Manifesto (${NOME_DO_MANIFESTO}) de ${gameId} ${versao}`
  if (resultado.situacao === 'ausente') {
    return `${titulo}\n\n⚠️ Sem manifesto: a versão é publicada assim mesmo (ADR 0012, passo 4).\n`
  }
  if (resultado.situacao === 'valido') {
    return `${titulo}\n\n✅ Manifesto válido: confere com o esquema, o recorte e os inputs.\n`
  }
  return `${titulo}\n\n❌ Manifesto inválido: a versão não é publicada.\n\n${resultado.erros
    .map(e => `- ${e}`)
    .join('\n')}\n`
}

/** Tipos de alternativa da ADR 0014, na ordem em que aparecem no resumo. */
export const TIPOS_DE_ALTERNATIVA = ['numerica', 'texto']
const ordenar = lista => TIPOS_DE_ALTERNATIVA.filter(t => lista.includes(t))

/**
 * O input `alternativas_aceitas` do deploy_game ("numerica", "numerica,texto").
 * Vazio = o padrão da plataforma, ["numerica"]. Tipo desconhecido = null.
 * @param {string | undefined} texto
 * @returns {string[] | null}
 */
export function lerAlternativasAceitas(texto) {
  const partes = String(texto ?? '')
    .split(',')
    .map(p => p.trim())
    .filter(Boolean)
  if (partes.length === 0) return ['numerica']
  if (!partes.every(p => TIPOS_DE_ALTERNATIVA.includes(p))) return null
  return ordenar(partes)
}

/**
 * Tipo de alternativa que o manifesto declara, já normalizado: o texto
 * "numerica" (formato de antes) vale ["numerica"]. Sem o campo: null.
 * @param {unknown} manifesto
 * @returns {string[] | null}
 */
export function alternativasDoManifesto(manifesto) {
  const valor = /** @type {any} */ (manifesto)?.alternativas
  if (valor === 'numerica') return ['numerica']
  if (Array.isArray(valor)) return ordenar(valor)
  return null
}

/**
 * Aviso quando o manifesto e o cadastro do jogo (`alternativas_aceitas`)
 * divergem (ADR 0014 passo 2, #183). Só avisa: não recusa neste passo.
 * @param {{ manifesto: unknown, aceitas: string[] }} a
 * @returns {string | null}
 */
export function avisoDasAlternativas({ manifesto, aceitas }) {
  const doManifesto = alternativasDoManifesto(manifesto)
  if (!doManifesto) return null
  if (iguais(doManifesto, ordenar(aceitas))) return null
  return (
    `O manifesto diz alternativas ${JSON.stringify(doManifesto)}, e o cadastro do jogo ` +
    `(alternativas_aceitas) diz ${JSON.stringify(ordenar(aceitas))}. A plataforma entrega o ` +
    'tipo do cadastro: confira qual dos dois está certo e corrija o outro.'
  )
}

/** A rota que o jogo com adaptação por bloco chama a cada bloco (ADR 0021). */
export const ROTA_DO_PLANO = 'GET /api/study/session-plan'

/**
 * Aviso quando o manifesto declara `adaptacao` com `bloco` e não lista a rota
 * do plano nas `operacoes` (ADR 0021 §5, passo 4; front #242). Sem a rota, o
 * jogo não pede o plano de novo e a adaptação por bloco não acontece, sem erro
 * nenhum. Só avisa: não recusa. Sem `adaptacao` vale `["offline"]`, sem aviso.
 * @param {{ manifesto: unknown }} a
 * @returns {string | null}
 */
export function avisoDaAdaptacao({ manifesto }) {
  const m = /** @type {any} */ (manifesto)
  const adaptacao = Array.isArray(m?.adaptacao) ? m.adaptacao : ['offline']
  if (!adaptacao.includes('bloco')) return null
  const operacoes = Array.isArray(m?.operacoes) ? m.operacoes : []
  if (operacoes.includes(ROTA_DO_PLANO)) return null
  return (
    `O manifesto declara adaptacao "bloco", mas não lista "${ROTA_DO_PLANO}" nas operacoes. ` +
    'Sem essa rota o jogo não pede o plano a cada bloco e a adaptação por bloco não acontece: ' +
    'acrescente a operação ao game.json, ou tire "bloco" de adaptacao.'
  )
}

/** Lê `--nome valor` de argv. */
function opcao(argv, nome) {
  const i = argv.indexOf(nome)
  return i > -1 ? argv[i + 1] : undefined
}

function principal(argv) {
  const pasta = argv[2]
  const gameId = opcao(argv, '--id')
  const versao = opcao(argv, '--versao')
  const aceitas = lerAlternativasAceitas(opcao(argv, '--alternativas-aceitas'))
  if (
    !pasta ||
    !gameId ||
    !versao ||
    !aceitas ||
    !statSync(pasta, { throwIfNoEntry: false })?.isDirectory()
  ) {
    console.error(
      'uso: node scripts/manifesto-do-jogo.mjs <pasta-da-versão> --id <game_id> --versao <versão> [--alternativas-aceitas numerica,texto]'
    )
    return 2
  }
  let esquema
  let recorte
  try {
    esquema = JSON.parse(
      readFileSync(new URL('../contrato/game.schema.json', import.meta.url), 'utf8')
    )
    recorte = JSON.parse(
      readFileSync(new URL('../contrato/jogo.openapi.json', import.meta.url), 'utf8')
    )
  } catch (e) {
    console.error(`contrato do manifesto não lido: ${e.message}`)
    return 2
  }
  const arquivo = join(pasta, NOME_DO_MANIFESTO)
  const texto = existsSync(arquivo) ? readFileSync(arquivo, 'utf8') : null
  const resultado = conferirManifesto({ texto, esquema, recorte, gameId, versao })
  const resumo = resumoDoManifesto(resultado, { gameId, versao })
  console.log(resumo)
  if (process.env.GITHUB_STEP_SUMMARY)
    appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${resumo}\n`)
  if (resultado.situacao === 'ausente') {
    console.log('::warning::Versão sem manifesto (game.json): publicada assim mesmo.')
    return 0
  }
  if (resultado.situacao === 'invalido') {
    console.log(
      `::error::Manifesto inválido (${resultado.erros.length} erro(s)): a versão não é publicada.`
    )
    return 1
  }
  const manifesto = JSON.parse(texto)
  const avisos = [
    ['Tipo de alternativa', avisoDasAlternativas({ manifesto, aceitas })],
    ['Adaptação por bloco', avisoDaAdaptacao({ manifesto })],
  ]
  for (const [titulo, aviso] of avisos) {
    if (!aviso) continue
    console.log(`::warning title=${titulo}::${aviso}`)
    if (process.env.GITHUB_STEP_SUMMARY)
      appendFileSync(process.env.GITHUB_STEP_SUMMARY, `> ⚠️ ${aviso}\n\n`)
  }
  return 0
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  process.exitCode = principal(process.argv)
}
