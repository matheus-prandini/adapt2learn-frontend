#!/usr/bin/env node
/**
 * Triagem por evento: o que fazer com a issue que acabou de abrir (front #257,
 * par de adapt2learn#667; espelho de `scripts/triagem_por_evento.py` do
 * backend, com as mesmas regras e a mesma mensagem).
 *
 * Antes, uma rodada a cada 30 minutos punha `triagem` e conferia a linha de
 * valor, mesmo sem issue nova. Agora o workflow `.github/workflows/triagem.yml`
 * roda na abertura (e na reabertura) da issue e pergunta a este módulo:
 *
 * - **pôr `triagem`?** Sim, se a issue não tem nenhum rótulo de fluxo
 *   (`ROTULOS_DE_FLUXO`). Issue que já nasce liberada ou escalada fica como está.
 * - **pedir a linha de valor?** Sim, na abertura, se o corpo não tem a linha
 *   `**Valor:** <para quem> — <o quê>`. O pedido é um comentário; a issue não é
 *   fechada.
 *
 * Só lê texto e rótulos. Não imprime o corpo da issue.
 *
 * Uso: `node scripts/triagem-por-evento.mjs --evento "$GITHUB_EVENT_PATH" --saida acoes.json`
 * `acoes.json` sai com `{"por_triagem": bool, "comentario": string | null}`.
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

/** Rótulos que já dizem em que ponto do fluxo a issue está. */
export const ROTULOS_DE_FLUXO = Object.freeze([
  'triagem',
  'pronto-para-implementar',
  'escala-matheus',
  'em-andamento',
  'bloqueada',
])

/** `**Valor:** algo`, `Valor: algo` ou `**Valor**: algo`, no começo da linha. */
const VALOR = /^[ \t]*(?:[-*][ \t]+)?(?:\*\*Valor:\*\*|\*\*Valor\*\*:|Valor:)[ \t]*\S/im
const COMENTARIO_HTML = /<!--[\s\S]*?-->/g

export const COMENTARIO_SEM_VALOR =
  'Esta issue não tem a linha de valor. Toda issue diz, em uma linha, que valor ' +
  'entrega e para quem (princípio 12 do `CLAUDE.md` do backend):\n\n' +
  '`**Valor:** <para quem> — <o quê>`\n\n' +
  'Por exemplo: `**Valor:** professor — vê a cota de IA que sobra no dia.` ' +
  'Edite o corpo para acrescentá-la. Sem ela, a issue não está pronta e volta ' +
  'como pergunta.\n\n' +
  '_Conferido por `scripts/triagem-por-evento.mjs` (#257)._'

/** O corpo tem a linha `**Valor:**` preenchida, fora de comentário HTML. */
export function temValor(corpo) {
  return VALOR.test(String(corpo ?? '').replace(COMENTARIO_HTML, ''))
}

export function precisaDeTriagem(rotulos) {
  return !(rotulos ?? []).some(r => ROTULOS_DE_FLUXO.includes(r))
}

/** O que o workflow faz com a issue. Na reabertura, nunca comenta de novo. */
export function acoes(acao, rotulos, corpo) {
  return {
    por_triagem: precisaDeTriagem(rotulos),
    comentario: acao === 'opened' && !temValor(corpo) ? COMENTARIO_SEM_VALOR : null,
  }
}

/**
 * @param {string[]} argv sem o `node` e o caminho do script
 * @param {(linha: string) => void} [escrever]
 * @returns {0 | 2}
 */
export function principal(argv, escrever = console.log) {
  const opcoes = {}
  for (let i = 0; i < argv.length; i += 2) opcoes[argv[i]?.replace(/^--/, '')] = argv[i + 1]
  if (!opcoes.evento || !opcoes.saida) {
    escrever('uso: triagem-por-evento.mjs --evento <arquivo> --saida <arquivo>')
    return 2
  }
  const evento = JSON.parse(readFileSync(opcoes.evento, 'utf8'))
  const issue = evento.issue ?? {}
  const rotulos = (issue.labels ?? []).map(r => r?.name ?? '')
  const resultado = acoes(evento.action ?? '', rotulos, issue.body)
  writeFileSync(opcoes.saida, JSON.stringify(resultado))
  escrever(
    `por triagem: ${resultado.por_triagem ? 'sim' : 'não'}; ` +
      `pedir a linha de valor: ${resultado.comentario ? 'sim' : 'não'}`
  )
  return 0
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  process.exitCode = principal(process.argv.slice(2))
}
