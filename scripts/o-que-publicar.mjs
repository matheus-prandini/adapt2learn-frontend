// Decide se o lote agendado da homologação publica (adapt2learn#222, pedido
// do Matheus em 08/12).
//
// Usado pelo passo "há o que publicar?" de deploy_homologacao.yml. Escreve
// `publicar=true|false` no $GITHUB_OUTPUT. A produção não passa mais por
// aqui: desde a #181 ela publica uma tag conferida (scripts/promover-por-tag.mjs).
//
// A regra:
// - Disparo manual (workflow_dispatch): publica sempre.
// - Agendado: publica se a ponta da `main` mudou, além de docs/** e *.md,
//   desde o último deploy BOM deste workflow. Deploy bom é o JOB de deploy
//   com sucesso, não a execução: uma execução em que o `mudou` decide não
//   publicar também termina com sucesso, e contá-la perderia a versão.
//
// A decisão (`publica`, `haNovidade`, `soDocumentacao`, `ultimoDeployBomDas`) é pura e tem teste em
// scripts/o-que-publicar.test.mjs. Só o `main` fala com `gh` e `git`.

import { execFileSync } from 'node:child_process'
import { appendFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const SO_DOCUMENTACAO = /^docs\/|\.md$/

export function soDocumentacao(arquivos) {
  const lista = arquivos.filter(Boolean)
  return lista.length > 0 && lista.every(a => SO_DOCUMENTACAO.test(a))
}

// `arquivosEntre(antes, depois)` devolve a lista de arquivos mudados, ou null
// quando não dá para comparar (commit fora do histórico): na dúvida, publica.
export function haNovidade(ponta, ultimoBom, arquivosEntre) {
  if (!ultimoBom) return true
  if (ultimoBom === ponta) return false
  const arquivos = arquivosEntre(ultimoBom, ponta)
  if (arquivos === null) return true
  return !soDocumentacao(arquivos)
}

export function publica({ evento, ponta, ultimoBom, arquivosEntre }) {
  if (evento === 'workflow_dispatch') return { publicar: true, motivo: 'disparo manual' }
  if (evento !== 'schedule') return { publicar: false, motivo: `evento ${evento}` }
  if (!haNovidade(ponta, ultimoBom, arquivosEntre)) {
    return { publicar: false, motivo: 'nada novo desde o último deploy bom' }
  }
  return { publicar: true, motivo: 'há novidade' }
}

// Nome do job que publica, em cada workflow.
export const JOB_DE_DEPLOY = {
  'deploy_homologacao.yml': 'deploy',
}

// `execucoes`: [{ sha, jobs: [{ name, conclusion }] }], da mais nova para a
// mais velha. Devolve o sha da primeira em que o job de deploy terminou com
// sucesso. Execução com o deploy pulado (skipped) ou falho não conta.
export function ultimoDeployBomDas(execucoes, nomeDoJob) {
  const boa = execucoes.find(e =>
    (e.jobs ?? []).some(j => j.name === nomeDoJob && j.conclusion === 'success')
  )
  return boa ? boa.sha : null
}

// --- a parte que fala com o mundo ------------------------------------------

function gh(caminho) {
  return JSON.parse(execFileSync('gh', ['api', caminho], { encoding: 'utf8' }))
}

function ultimoDeployBom(
  repositorio,
  workflow,
  execucaoAtual,
  nomeDoJob = JOB_DE_DEPLOY[workflow]
) {
  if (!nomeDoJob) throw new Error(`workflow sem job de deploy conhecido: ${workflow}`)
  const { workflow_runs: execucoes = [] } = gh(
    `repos/${repositorio}/actions/workflows/${workflow}/runs?branch=main&status=completed&per_page=30`
  )
  const candidatas = execucoes.filter(
    e => e.event !== 'pull_request' && String(e.id) !== String(execucaoAtual)
  )
  // Busca os jobs só até achar a primeira boa: em geral uma ou duas chamadas.
  for (const e of candidatas) {
    const { jobs = [] } = gh(`repos/${repositorio}/actions/runs/${e.id}/jobs?per_page=100`)
    const sha = ultimoDeployBomDas([{ sha: e.head_sha, jobs }], nomeDoJob)
    if (sha) return sha
  }
  return null
}

function arquivosEntre(antes, depois) {
  try {
    return execFileSync('git', ['diff', '--name-only', antes, depois], { encoding: 'utf8' })
      .split('\n')
      .filter(Boolean)
  } catch {
    return null
  }
}

function main() {
  const { EVENTO, GITHUB_SHA, GITHUB_REPOSITORY, GITHUB_OUTPUT, GITHUB_RUN_ID, WORKFLOW } =
    process.env
  const ultimoBom =
    EVENTO === 'schedule' ? ultimoDeployBom(GITHUB_REPOSITORY, WORKFLOW, GITHUB_RUN_ID) : null
  const decisao = publica({ evento: EVENTO, ponta: GITHUB_SHA, ultimoBom, arquivosEntre })
  console.log(`ponta=${GITHUB_SHA} último deploy bom=${ultimoBom ?? 'nenhum'}`)
  console.log(`${decisao.publicar ? 'publica' : 'não publica'}: ${decisao.motivo}`)
  appendFileSync(GITHUB_OUTPUT, `publicar=${decisao.publicar}\n`)
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main()
