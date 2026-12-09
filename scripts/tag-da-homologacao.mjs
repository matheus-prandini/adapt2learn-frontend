#!/usr/bin/env node
/**
 * Tag `homolog-AAAA-MM-DD.N` na versão do frontend que passou no E2E da
 * homologação, com o sha do backend que o E2E de fato testou (#180; ADR 0013
 * do backend, passo 3). Espelha `scripts/tag_da_homologacao.py` do backend.
 *
 * Dois comandos:
 *
 * - `ler --base <url do E2E>`: lê `GET /api/versao` (pela reescrita do Hosting,
 *   como o app) e escreve `backend_sha=<sha|desconhecido>` em `GITHUB_OUTPUT`.
 *   O job do E2E lê antes e depois do Playwright; com `--antes <sha>`, também
 *   escreve `backend_testado`: o sha, se for o mesmo nas duas leituras, senão
 *   desconhecido (o backend mudou no meio do E2E).
 * - `marcar --sha <40 hex> --run-id <id> --tentativa <n> --backend-sha <sha>`:
 *   cria a tag anotada no sha publicado. Backend desconhecido **não** marca
 *   (aviso no resumo, saída 0). Idempotente: sha já marcado não ganha outra.
 *   Colisão de nome (outro run levou) tenta o próximo `N`, até 5 vezes.
 *
 * Repositório público: a mensagem da tag só leva sha e id de run.
 */
import { appendFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

export const PREFIXO = 'homolog-'
export const MAX_TENTATIVAS = 5
export const SHA_DESCONHECIDO = 'desconhecido'
export const ROTA_DA_VERSAO = '/api/versao'

const SHA = /^[0-9a-f]{40}$/

/** O sha tem a forma de um commit inteiro? */
export const shaValido = sha => typeof sha === 'string' && SHA.test(sha)

/** `homolog-AAAA-MM-DD.` do dia, em UTC. */
export function prefixoDoDia(dia) {
  return `${PREFIXO}${dia.toISOString().slice(0, 10)}.`
}

/**
 * `homolog-AAAA-MM-DD.N` com o próximo N livre do dia. Só contam as tags do
 * mesmo dia com N inteiro positivo.
 * @param {string[]} existentes
 * @param {Date} dia
 */
export function proximoNome(existentes, dia) {
  const prefixo = prefixoDoDia(dia)
  let maior = 0
  for (const t of existentes) {
    const nome = String(t).trim()
    if (!nome.startsWith(prefixo)) continue
    const n = nome.slice(prefixo.length)
    if (/^[1-9][0-9]*$/.test(n)) maior = Math.max(maior, Number(n))
  }
  return `${prefixo}${maior + 1}`
}

/** Mensagem da tag: uma linha por campo, só sha e ids de run. */
export function mensagem({ runId, tentativa, backendSha }) {
  return [
    'Passou no deploy e no E2E da homologação.',
    `run_id=${runId}`,
    `run_attempt=${tentativa}`,
    `backend_sha=${backendSha}`,
  ].join('\n')
}

/** O sha que a resposta de `/api/versao` traz, ou desconhecido. */
export function shaDaResposta(corpo) {
  const sha = String(corpo?.sha ?? '')
    .trim()
    .toLowerCase()
  return shaValido(sha) ? sha : SHA_DESCONHECIDO
}

/**
 * O sha do backend que o E2E testou: o lido antes e o lido depois têm de ser o
 * mesmo commit válido.
 */
export function backendTestado(antes, depois) {
  return shaValido(antes) && antes === depois ? antes : SHA_DESCONHECIDO
}

/** URL de `/api/versao` a partir da base do E2E (https, ou localhost). */
export function urlDaVersao(base) {
  const u = new URL(base)
  if (u.protocol !== 'https:' && u.hostname !== 'localhost' && u.hostname !== '127.0.0.1') {
    throw new Error('a URL do E2E precisa ser https')
  }
  return new URL(ROTA_DA_VERSAO, u).toString()
}

/** Lê o sha do backend; qualquer falha vira desconhecido (nunca rejeita). */
export async function lerShaDoBackend(base, { fetchFn = fetch, prazoMs = 30_000 } = {}) {
  try {
    const resp = await fetchFn(urlDaVersao(base), { signal: AbortSignal.timeout(prazoMs) })
    if (!resp.ok) return SHA_DESCONHECIDO
    return shaDaResposta(await resp.json())
  } catch {
    return SHA_DESCONHECIDO
  }
}

/**
 * Cria e envia a tag. `git(args)` devolve `{ codigo, saida }`.
 * @returns {{ nome: string | null, motivo: string }}
 */
export function marcar({
  sha,
  runId,
  tentativa,
  backendSha,
  git,
  hoje = new Date(),
  maxTentativas = MAX_TENTATIVAS,
}) {
  if (!shaValido(sha)) throw new Error(`sha inválido (esperado o commit inteiro, 40 hex)`)
  if (!/^[0-9]+$/.test(String(runId)) || !/^[0-9]+$/.test(String(tentativa))) {
    throw new Error('run_id e run_attempt têm de ser números')
  }
  if (!shaValido(backendSha)) {
    return { nome: null, motivo: 'sha do backend desconhecido: sem tag' }
  }
  if (git(['fetch', '--quiet', '--tags', 'origin']).codigo !== 0)
    throw new Error('git fetch --tags falhou')

  const ja = git(['tag', '--points-at', sha, '--list', `${PREFIXO}*`])
    .saida.split(/\s+/)
    .filter(Boolean)
    .sort()
  if (ja.length) return { nome: ja[ja.length - 1], motivo: 'já marcado' }

  const msg = mensagem({ runId, tentativa, backendSha })
  for (let i = 0; i < maxTentativas; i++) {
    const lista = git(['tag', '--list', `${prefixoDoDia(hoje)}*`]).saida.split(/\s+/)
    const nome = proximoNome(lista, hoje)
    if (git(['tag', '-a', nome, sha, '-m', msg]).codigo !== 0)
      throw new Error(`git tag ${nome} falhou`)
    if (git(['push', 'origin', `refs/tags/${nome}`]).codigo === 0) return { nome, motivo: 'criada' }
    git(['tag', '-d', nome])
    git(['fetch', '--quiet', '--tags', 'origin'])
  }
  throw new Error(`não consegui criar a tag em ${maxTentativas} tentativas`)
}

function gitDeVerdade(args) {
  const r = spawnSync('git', args, { encoding: 'utf8' })
  if (r.status !== 0 && r.stderr) console.error(r.stderr.trim())
  return { codigo: r.status ?? 1, saida: r.stdout ?? '' }
}

function opcao(argv, nome) {
  const i = argv.indexOf(nome)
  return i > -1 ? argv[i + 1] : undefined
}

const escrever = (variavel, linha) => {
  if (process.env[variavel]) appendFileSync(process.env[variavel], `${linha}\n`)
}

async function principal(argv) {
  const comando = argv[2]
  if (comando === 'ler') {
    const base = opcao(argv, '--base')
    if (!base) {
      console.error('uso: tag-da-homologacao.mjs ler --base <url do E2E>')
      return 2
    }
    const sha = await lerShaDoBackend(base)
    console.log(`backend_sha=${sha}`)
    escrever('GITHUB_OUTPUT', `backend_sha=${sha}`)
    if (argv.includes('--antes')) {
      const testado = backendTestado(opcao(argv, '--antes'), sha)
      console.log(`backend_testado=${testado}`)
      escrever('GITHUB_OUTPUT', `backend_testado=${testado}`)
    }
    return 0
  }
  if (comando === 'marcar') {
    const args = {
      sha: opcao(argv, '--sha'),
      runId: opcao(argv, '--run-id'),
      tentativa: opcao(argv, '--tentativa'),
      backendSha: opcao(argv, '--backend-sha'),
    }
    try {
      const { nome, motivo } = marcar({ ...args, git: gitDeVerdade })
      const linha = nome
        ? `Tag \`${nome}\` (${motivo}), backend \`${args.backendSha}\`.`
        : `Sem tag: ${motivo}.`
      console.log(nome ? linha : `::warning::${linha}`)
      escrever('GITHUB_STEP_SUMMARY', `### Tag da homologação\n\n${linha}\n`)
      return 0
    } catch (erro) {
      console.log(`::error::${erro.message}`)
      return 1
    }
  }
  console.error('uso: tag-da-homologacao.mjs ler|marcar …')
  return 2
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  principal(process.argv).then(c => (process.exitCode = c))
}
