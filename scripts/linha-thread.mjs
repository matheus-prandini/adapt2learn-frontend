#!/usr/bin/env node
/**
 * A linha `Thread:` na PR, na auditoria e na liberação de issue (front #256,
 * par de adapt2learn#659; espelho de `scripts/linha_thread.py` do backend, com
 * as mesmas regras e as mesmas mensagens).
 *
 * Tudo no GitHub sai da mesma conta, então "quem liberou" (P1) e "revisor
 * diferente do autor" (P7) da ADR 0005 só eram conferíveis lendo texto. A
 * convenção agora é uma linha visível `Thread: <nome da thread>`
 * (`**Thread:**` também vale):
 *
 * - no **corpo da PR**: a thread que escreveu;
 * - no **comentário de auditoria** do revisor (o que começa com
 *   `## Auditoria externa`): a thread que revisou, que não pode ser a do autor;
 * - no **comentário de liberação** da issue (o que acompanha o rótulo
 *   `pronto-para-implementar`): a thread que liberou, que não pode ser a que
 *   abriu a issue (a linha `Thread:` do corpo da issue).
 *
 * Este módulo só lê texto e devolve problemas. Quem fala com o GitHub é o
 * workflow `.github/workflows/linha-thread.yml`. Nada aqui imprime corpo de
 * PR, de issue ou de comentário: só o nome das threads e o que falta.
 *
 * Uso:
 *   node scripts/linha-thread.mjs pr --evento "$GITHUB_EVENT_PATH"
 *   node scripts/linha-thread.mjs auditoria --evento "$GITHUB_EVENT_PATH"
 *   node scripts/linha-thread.mjs liberacao --evento "$GITHUB_EVENT_PATH" \
 *     --comentarios comentarios.json [--saida comentario.md]
 *
 * Saída 0 passa (ou não se aplica), 1 reprova com a mensagem do que falta,
 * 2 uso errado.
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

/** `Thread: nome` no começo da linha, com ou sem negrito e marcador de lista. */
const LINHA =
  /^[ \t]*(?:[-*][ \t]+)?(?:\*\*Thread:\*\*|\*\*Thread\*\*:|Thread:)[ \t]*(?<nome>.+?)[ \t]*$/m
const COMENTARIO_HTML = /<!--[\s\S]*?-->/g
const BLOCO_DE_CODIGO = /^```[\s\S]*?^```/gm

/** O comentário de auditoria do revisor começa assim (AUDITORIA_DE_MERGE.md). */
export const CABECALHO_DA_AUDITORIA = '## Auditoria externa'

/** Rótulo que libera a issue (ADR 0005). */
export const ROTULO_DE_LIBERACAO = 'pronto-para-implementar'

/** Palavra que marca o comentário de liberação, ao lado da linha `Thread:`. */
const LIBERACAO = /(?<![\p{L}\p{N}_])liber[aoe][\p{L}\p{N}_]*/iu

export const EXEMPLO = 'Thread: Guardião da linha'

/** Sem comentário HTML nem bloco de código: só o que aparece como texto. */
function visivel(texto) {
  return String(texto ?? '')
    .replace(COMENTARIO_HTML, '')
    .replace(BLOCO_DE_CODIGO, '')
}

/**
 * O nome da primeira linha `Thread:` visível do texto, ou `null`. O que vem
 * depois de " (" sai, e negrito ou crase em volta do nome também.
 * @param {unknown} texto
 * @returns {string | null}
 */
export function threadDoTexto(texto) {
  const achado = LINHA.exec(visivel(texto))
  if (!achado) return null
  let nome = achado.groups.nome.split(' (')[0]
  nome = nome
    .trim()
    .replace(/^[*`_"']+|[*`_"']+$/g, '')
    .trim()
  return nome || null
}

/** Compara nomes de thread sem caixa nem espaço repetido. */
export function mesmaThread(a, b) {
  if (!a || !b) return false
  const chave = nome => nome.toLocaleLowerCase('pt-BR').split(/\s+/).filter(Boolean).join(' ')
  return chave(a) === chave(b)
}

/** O que falta no corpo da PR. PR de bot (Dependabot) não precisa da linha. */
export function problemasDaPr(corpo, autorEBot = false) {
  if (autorEBot) return []
  if (threadDoTexto(corpo) === null) {
    return [
      'O corpo da PR não tem a linha `Thread: <nome da thread que escreveu>` ' +
        `(por exemplo \`${EXEMPLO}\`), fora de comentário HTML e de bloco de código. ` +
        'Edite o corpo: este check roda de novo sozinho.',
    ]
  }
  return []
}

export function ehAuditoria(comentario) {
  return String(comentario ?? '')
    .trimStart()
    .startsWith(CABECALHO_DA_AUDITORIA)
}

/** Auditoria precisa dizer a thread, e ela não pode ser a do autor (P7). */
export function problemasDaAuditoria(corpoDaPr, comentario) {
  if (!ehAuditoria(comentario)) return []
  const revisor = threadDoTexto(comentario)
  if (revisor === null) {
    return ['O comentário de auditoria não tem a linha `Thread: <nome da thread que revisou>`.']
  }
  const autor = threadDoTexto(corpoDaPr)
  if (autor === null) {
    return ['A PR não diz a thread que escreveu: não dá para conferir revisor ≠ autor.']
  }
  if (mesmaThread(autor, revisor)) {
    return [`A thread que revisou (${revisor}) é a mesma que escreveu a PR: P7 da ADR 0005.`]
  }
  return []
}

/** Threads dos comentários que liberam (`Thread:` e a palavra liberar), em ordem. */
function comentariosDeLiberacao(comentarios) {
  const saida = []
  for (const comentario of comentarios ?? []) {
    const corpo = visivel(comentario?.body)
    const nome = threadDoTexto(corpo)
    if (nome && LIBERACAO.test(corpo)) saida.push(nome)
  }
  return saida
}

/** Liberação precisa de comentário com `Thread:`, de thread que não abriu a issue (P1). */
export function problemasDaLiberacao(corpoDaIssue, comentarios) {
  const liberadores = comentariosDeLiberacao(comentarios)
  if (liberadores.length === 0) {
    return [
      `A issue ganhou \`${ROTULO_DE_LIBERACAO}\` sem comentário de liberação com a linha ` +
        '`Thread: <nome de quem liberou>`. Quem liberou comenta, por exemplo: ' +
        `\`Liberada. ${EXEMPLO}\`.`,
    ]
  }
  const quemAbriu = threadDoTexto(corpoDaIssue)
  const ultimo = liberadores[liberadores.length - 1]
  if (quemAbriu && mesmaThread(quemAbriu, ultimo)) {
    return [
      `A issue foi liberada pela mesma thread que a abriu (${ultimo}). Ninguém libera ` +
        'a issue que abriu (ADR 0005): o rótulo fica, e quem libera de fato comenta.',
    ]
  }
  return []
}

/**
 * Imprime o resultado; se reprovou e há `saida`, grava o comentário a postar.
 * @returns {0 | 1}
 */
export function relatar(problemas, titulo, saida, escrever = console.log) {
  if (problemas.length === 0) {
    escrever(`OK: ${titulo}.`)
    return 0
  }
  for (const p of problemas) escrever(`::error title=${titulo}::${p}`)
  if (saida) {
    const texto = problemas.map(p => `- ${p}`).join('\n')
    writeFileSync(
      saida,
      `**Linha \`Thread:\` (${titulo})**\n\n${texto}\n\n` +
        '_Conferido por `scripts/linha-thread.mjs` (#256)._\n'
    )
  }
  return 1
}

const lerJson = caminho => JSON.parse(readFileSync(caminho, 'utf8'))

function argumentos(argv) {
  const [modo, ...resto] = argv
  const opcoes = {}
  for (let i = 0; i < resto.length; i += 2) {
    const chave = resto[i]?.replace(/^--/, '')
    if (!chave || resto[i + 1] === undefined) return null
    opcoes[chave] = resto[i + 1]
  }
  return { modo, ...opcoes }
}

/**
 * @param {string[]} argv sem o `node` e o caminho do script
 * @param {(linha: string) => void} [escrever]
 * @returns {0 | 1 | 2}
 */
export function principal(argv, escrever = console.log) {
  const args = argumentos(argv)
  if (!args || !['pr', 'auditoria', 'liberacao'].includes(args.modo) || !args.evento) {
    escrever(
      'uso: linha-thread.mjs pr|auditoria|liberacao --evento <arquivo> [--comentarios <arquivo>] [--saida <arquivo>]'
    )
    return 2
  }
  const evento = lerJson(args.evento)

  if (args.modo === 'pr') {
    const pr = evento.pull_request ?? {}
    const bot = pr.user?.type === 'Bot'
    return relatar(problemasDaPr(pr.body, bot), 'corpo da PR', args.saida, escrever)
  }

  if (args.modo === 'auditoria') {
    const issue = evento.issue ?? {}
    if (issue.pull_request == null) {
      escrever('Não é comentário de PR: nada a conferir.')
      return 0
    }
    const comentario = evento.comment?.body
    if (!ehAuditoria(comentario)) {
      escrever('Não é comentário de auditoria: nada a conferir.')
      return 0
    }
    return relatar(problemasDaAuditoria(issue.body, comentario), 'auditoria', args.saida, escrever)
  }

  const rotulo = evento.label?.name
  if (rotulo !== ROTULO_DE_LIBERACAO) {
    escrever(`Rótulo ${JSON.stringify(rotulo ?? null)} não é de liberação: nada a conferir.`)
    return 0
  }
  if (!args.comentarios) {
    escrever('liberacao precisa de --comentarios')
    return 2
  }
  const issue = evento.issue ?? {}
  const problemas = problemasDaLiberacao(issue.body, lerJson(args.comentarios))
  return relatar(problemas, 'liberação', args.saida, escrever)
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  process.exitCode = principal(process.argv.slice(2))
}
