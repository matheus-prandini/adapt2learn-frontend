#!/usr/bin/env node
/**
 * Produção do frontend só por tag conferida (#181; ADR 0013 do backend, §3,
 * passo 4b). Primeiro job do `sync_deploy.yml`.
 *
 * O disparo manual recebe `tag` (`homolog-AAAA-MM-DD.N`, criada pelo job
 * `tag (homologação)` da #180). Antes de qualquer build, confere:
 *
 * 1. o formato do nome, e que a tag é **anotada** (a do workflow é);
 * 2. a mensagem cita `run_id` e um `backend_sha` de 40 hex;
 * 3. o run citado existe, é do `deploy_homologacao.yml` deste repositório,
 *    terminou `success`, o job `e2e (homologação)` dele passou, e o `head_sha`
 *    é o sha da tag (tag criada à mão ou movida é recusada);
 * 4. o backend em produção (`GET /api/versao`) está no `backend_sha` da tag ou
 *    num descendente dele. A comparação usa a API do repositório do backend;
 *    sem acesso a ela, só a igualdade vale, e o run diz isso.
 *
 * Agendado (`PRODUCAO_AGENDADA=on`): pega a tag `homolog-*` mais nova e só
 * publica se o site ainda não serve aquele sha (`<meta name="version">`).
 *
 * Escreve em `GITHUB_OUTPUT`: `publicar`, `tag`, `sha`. Sai 1 quando recusa.
 * As regras são puras; só `principal` fala com a rede.
 */
import { appendFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

export const WORKFLOW_DA_HOMOLOGACAO = '.github/workflows/deploy_homologacao.yml'
export const JOB_DO_E2E = 'e2e (homologação)'
const NOME = /^homolog-(\d{4}-\d{2}-\d{2})\.([1-9][0-9]*)$/
const SHA = /^[0-9a-f]{40}$/

export const formatoDaTag = tag => typeof tag === 'string' && NOME.test(tag)
/** A variable PRODUCAO_AGENDADA liga o agendamento só com `on` (adapt2learn#275). */
export const producaoAgendadaLigada = valor =>
  String(valor ?? '')
    .trim()
    .toLowerCase() === 'on'

export const shaValido = sha => typeof sha === 'string' && SHA.test(sha)

/** `run_id`, `run_attempt` e `backend_sha` da mensagem da tag (linhas `chave=valor`). */
export function lerMensagem(mensagem) {
  const campo = nome =>
    String(mensagem ?? '').match(new RegExp(`(?:^|\\s)${nome}=(\\S+)`, 'm'))?.[1] ?? null
  return {
    runId: campo('run_id'),
    runAttempt: campo('run_attempt'),
    backendSha: campo('backend_sha'),
  }
}

/**
 * O que está errado na tag lida pela API, antes de olhar o run.
 * @param {{ tag: string, ref: { type: string, sha: string } | null, objeto: { message: string, object: { type: string, sha: string } } | null }} a
 * @returns {string[]}
 */
export function problemasDaTag({ tag, ref, objeto }) {
  if (!formatoDaTag(tag))
    return [`a tag tem de ser homolog-AAAA-MM-DD.N (veio ${JSON.stringify(tag ?? '')})`]
  if (!ref) return [`a tag ${tag} não existe`]
  if (ref.type !== 'tag' || !objeto)
    return [`a tag ${tag} não é anotada: só a do workflow da homologação vale`]
  if (objeto.object?.type !== 'commit' || !shaValido(objeto.object?.sha))
    return [`a tag ${tag} não aponta para um commit`]
  const { runId, backendSha } = lerMensagem(objeto.message)
  const erros = []
  if (!/^[0-9]+$/.test(runId ?? '')) erros.push('a mensagem da tag não cita run_id')
  if (!shaValido(backendSha)) erros.push('a mensagem da tag não cita um backend_sha de 40 hex')
  return erros
}

/**
 * O run citado na tag é um lote verde da homologação, com E2E verde, no sha da tag?
 * @param {{ run: object | null, jobs: { name: string, conclusion: string }[], sha: string, repositorio: string }} a
 * @returns {string[]}
 */
export function problemasDoRun({ run, jobs, sha, repositorio }) {
  if (!run) return ['o run citado na tag não existe']
  const erros = []
  if (run.repository?.full_name && run.repository.full_name !== repositorio)
    erros.push('o run citado é de outro repositório')
  if (run.path !== WORKFLOW_DA_HOMOLOGACAO)
    erros.push(`o run citado não é do ${WORKFLOW_DA_HOMOLOGACAO}`)
  if (run.conclusion !== 'success')
    erros.push(`o run citado terminou ${run.conclusion ?? 'sem conclusão'}`)
  if (run.head_sha !== sha) erros.push('o head_sha do run citado não é o sha da tag')
  const e2e = (jobs ?? []).find(j => j.name === JOB_DO_E2E)
  if (!e2e || e2e.conclusion !== 'success')
    erros.push(`o job ${JOB_DO_E2E} do run citado não passou`)
  return erros
}

/**
 * O backend em produção pode receber este frontend?
 * @param {{ backendSha: string, emProducao: string, comparacao: string | null }} a
 *   `comparacao` é o `status` de `compare/{backendSha}...{emProducao}` no repositório do
 *   backend (`identical`, `ahead`, `behind`, `diverged`), ou null sem acesso.
 * @returns {{ ok: boolean, motivo: string }}
 */
export function backendPronto({ backendSha, emProducao, comparacao }) {
  if (!shaValido(emProducao))
    return { ok: false, motivo: 'o backend em produção não diz o sha (GET /api/versao)' }
  if (emProducao === backendSha)
    return { ok: true, motivo: 'backend em produção é o testado no E2E' }
  if (comparacao === 'ahead')
    return { ok: true, motivo: 'backend em produção descende do testado no E2E' }
  if (comparacao === null) {
    return {
      ok: false,
      motivo:
        'backend em produção não é o testado, e sem acesso ao repositório do backend só a igualdade vale',
    }
  }
  return { ok: false, motivo: `backend em produção não descende do testado no E2E (${comparacao})` }
}

/** A tag `homolog-*` mais nova: maior data, depois maior N. */
export function maisNova(tags) {
  let melhor = null
  for (const t of tags) {
    const m = String(t).match(NOME)
    if (!m) continue
    const chave = [m[1], Number(m[2])]
    if (
      !melhor ||
      chave[0] > melhor.chave[0] ||
      (chave[0] === melhor.chave[0] && chave[1] > melhor.chave[1])
    ) {
      melhor = { tag: t, chave }
    }
  }
  return melhor?.tag ?? null
}

/** O site já serve este sha? (`<meta name="version" content="abc1234 …">`) */
export function jaNoAr(html, sha) {
  const m = String(html ?? '').match(/<meta[^>]+name="version"[^>]+content="([0-9a-f]{7})\b/)
  return Boolean(m && shaValido(sha) && sha.startsWith(m[1]))
}

// ---------------------------------------------------------------- rede

async function api(caminho, token) {
  const resp = await fetch(`https://api.github.com/${caminho}`, {
    headers: {
      Accept: 'application/vnd.github+json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      'X-GitHub-Api-Version': '2022-11-28',
    },
  })
  if (resp.status === 404 || resp.status === 403) return null
  if (!resp.ok) throw new Error(`GitHub API ${resp.status} em ${caminho.split('?')[0]}`)
  return resp.json()
}

async function shaEmProducao(site) {
  try {
    const resp = await fetch(new URL('/api/versao', site), { signal: AbortSignal.timeout(30_000) })
    const corpo = resp.ok ? await resp.json() : null
    const sha = String(corpo?.sha ?? '').toLowerCase()
    return shaValido(sha) ? sha : 'desconhecido'
  } catch {
    return 'desconhecido'
  }
}

const escrever = (variavel, linha) => {
  if (process.env[variavel]) appendFileSync(process.env[variavel], `${linha}\n`)
}

async function principal() {
  const env = process.env
  const repo = env.GITHUB_REPOSITORY
  const token = env.GH_TOKEN
  const site = env.SITE || 'https://adapt2learn-api.web.app'
  const repoDoBackend = env.BACKEND_REPO || 'matheus-prandini/adapt2learn'
  const resumo = []
  const sair = (codigo, publicar, extra = {}) => {
    escrever('GITHUB_OUTPUT', `publicar=${publicar}`)
    for (const [k, v] of Object.entries(extra)) escrever('GITHUB_OUTPUT', `${k}=${v}`)
    escrever(
      'GITHUB_STEP_SUMMARY',
      `### Promoção por tag (ADR 0013)\n\n${resumo.map(l => `- ${l}`).join('\n')}\n`
    )
    return codigo
  }

  let tag = (env.TAG_PEDIDA || '').trim()
  if (env.EVENTO === 'schedule') {
    if (!producaoAgendadaLigada(env.PRODUCAO_AGENDADA)) {
      resumo.push('Agendamento desligado (PRODUCAO_AGENDADA ≠ on): nada publicado.')
      return sair(0, false)
    }
    const refs =
      (await api(`repos/${repo}/git/matching-refs/tags/homolog-?per_page=100`, token)) ?? []
    tag = maisNova(refs.map(r => r.ref.replace('refs/tags/', '')))
    if (!tag) {
      resumo.push('Nenhuma tag homolog-*: nada publicado.')
      return sair(0, false)
    }
    resumo.push(`Agendado: tag mais nova ${tag}.`)
  } else if (env.EVENTO !== 'workflow_dispatch') {
    resumo.push(`Evento ${env.EVENTO}: nada publicado.`)
    return sair(0, false)
  }

  const ref = formatoDaTag(tag) ? await api(`repos/${repo}/git/ref/tags/${tag}`, token) : null
  const objeto =
    ref?.object?.type === 'tag'
      ? await api(`repos/${repo}/git/tags/${ref.object.sha}`, token)
      : null
  const errosDaTag = problemasDaTag({ tag, ref: ref?.object ?? null, objeto })
  if (errosDaTag.length) {
    for (const e of errosDaTag) console.log(`::error::${e}`)
    resumo.push(...errosDaTag.map(e => `❌ ${e}`))
    return sair(1, false)
  }
  const sha = objeto.object.sha
  const { runId, backendSha } = lerMensagem(objeto.message)
  const run = await api(`repos/${repo}/actions/runs/${runId}`, token)
  const jobs = run
    ? ((await api(`repos/${repo}/actions/runs/${runId}/jobs?per_page=100`, token))?.jobs ?? [])
    : []
  const errosDoRun = problemasDoRun({ run, jobs, sha, repositorio: repo })
  if (errosDoRun.length) {
    for (const e of errosDoRun) console.log(`::error::${e} (run ${runId})`)
    resumo.push(...errosDoRun.map(e => `❌ ${e} (run ${runId})`))
    return sair(1, false)
  }
  resumo.push(`Tag ${tag} → ${sha}, run ${runId} da homologação verde com E2E.`)

  const emProducao = await shaEmProducao(site)
  let comparacao = null
  if (shaValido(emProducao) && emProducao !== backendSha) {
    comparacao =
      (
        await api(
          `repos/${repoDoBackend}/compare/${backendSha}...${emProducao}`,
          env.BACKEND_TOKEN || token
        )
      )?.status ?? null
  }
  const pronto = backendPronto({ backendSha, emProducao, comparacao })
  if (!pronto.ok) {
    console.log(`::error::${pronto.motivo}`)
    resumo.push(`❌ ${pronto.motivo}. Publique o backend primeiro (ordem de 08/12).`)
    return sair(1, false)
  }
  resumo.push(`✅ ${pronto.motivo}.`)

  if (env.EVENTO === 'schedule') {
    let html = ''
    try {
      html = await (await fetch(site, { signal: AbortSignal.timeout(30_000) })).text()
    } catch {
      html = ''
    }
    if (jaNoAr(html, sha)) {
      resumo.push('O site já serve este sha: nada publicado.')
      return sair(0, false, { tag, sha })
    }
  }
  return sair(0, true, { tag, sha })
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  principal().then(
    c => (process.exitCode = c),
    e => {
      console.log(`::error::${e.message}`)
      process.exitCode = 1
    }
  )
}
