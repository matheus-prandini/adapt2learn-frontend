// Decide se o lote agendado publica (adapt2learn#222, pedido do Matheus em 08/12).
//
// Usado pelo passo "há o que publicar?" de sync_deploy.yml (produção) e de
// deploy_homologacao.yml (homologação). Escreve `publicar=true|false` no
// $GITHUB_OUTPUT.
//
// A regra:
// - Disparo manual (workflow_dispatch): publica sempre. É o botão da correção
//   urgente; o alvo é o workflow que se escolhe no Actions.
// - Agendado na produção: DESLIGADO por enquanto (adapt2learn#275, Matheus
//   08/12): até a homologação estabilizar, a produção só sai pelo Run workflow.
//   Religar é a variable de repositório PRODUCAO_AGENDADA=on, sem PR.
// - Disparo manual da produção: avisa no run (sem bloquear) se a homologação
//   não está nesta versão.
// - Agendado: publica se a ponta da `main` mudou, além de docs/** e *.md,
//   desde o último deploy BOM deste workflow. Deploy bom é o JOB de deploy
//   com sucesso, não a execução: uma execução em que o `mudou` decide não
//   publicar também termina com sucesso, e contá-la perderia a versão. Na
//   produção, além disso, a homologação precisa já estar nesta versão (último
//   deploy bom da homologação sem novidade em relação à ponta), quando a
//   homologação está configurada.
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

export function publica({
  evento,
  ponta,
  ultimoBom,
  arquivosEntre,
  exigeHomologacao = false,
  homologacaoConfigurada = false,
  ultimoBomHomologacao = null,
  agendadoLigado = true,
}) {
  if (evento === 'workflow_dispatch') return { publicar: true, motivo: 'disparo manual' }
  if (evento !== 'schedule') return { publicar: false, motivo: `evento ${evento}` }
  if (!agendadoLigado) {
    return { publicar: false, motivo: 'agendamento desligado (PRODUCAO_AGENDADA ≠ on, #275)' }
  }
  if (!haNovidade(ponta, ultimoBom, arquivosEntre)) {
    return { publicar: false, motivo: 'nada novo desde o último deploy bom' }
  }
  if (exigeHomologacao && homologacaoConfigurada) {
    if (!ultimoBomHomologacao || haNovidade(ponta, ultimoBomHomologacao, arquivosEntre)) {
      return { publicar: false, motivo: 'a homologação ainda não está nesta versão' }
    }
  }
  return { publicar: true, motivo: 'há novidade' }
}

// A variable PRODUCAO_AGENDADA liga a produção agendada só com `on`.
export function producaoAgendadaLigada(valor) {
  return (valor ?? '').trim().toLowerCase() === 'on'
}

// Disparo manual da produção: a homologação está nesta versão? Se não, avisa.
export function avisoDoManual({
  ponta,
  ultimoBomHomologacao,
  arquivosEntre,
  homologacaoConfigurada,
}) {
  if (!homologacaoConfigurada) return null
  if (ultimoBomHomologacao && !haNovidade(ponta, ultimoBomHomologacao, arquivosEntre)) return null
  return (
    `Produção disparada à mão sem deploy bom da homologação nesta versão (${ponta.slice(0, 12)}). ` +
    'A publicação segue, mas confira a homologação antes.'
  )
}

// Disparo manual da produção: o E2E da homologação (front #82) passou nesta
// versão? Se não, avisa. Só quando o E2E está ligado (vars.STAGING_E2E = on).
export const JOB_DO_E2E = 'e2e (homologação)'

export function avisoDoE2E({ ponta, ultimoE2EBom, arquivosEntre, e2eLigado }) {
  if (!e2eLigado) return null
  if (ultimoE2EBom && !haNovidade(ponta, ultimoE2EBom, arquivosEntre)) return null
  return (
    `Produção disparada à mão sem o E2E da homologação ter passado nesta versão (${ponta.slice(0, 12)}). ` +
    'A publicação segue, mas confira o job e2e (homologação) antes.'
  )
}

// Nome do job que publica, em cada workflow.
export const JOB_DE_DEPLOY = {
  'sync_deploy.yml': 'build-deploy',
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
  const exigeHomologacao = process.argv.includes('--exige-homologacao')
  const homologacaoConfigurada = Boolean(process.env.HOMOLOGACAO_CONFIGURADA)
  const agendado = EVENTO === 'schedule'
  const manual = EVENTO === 'workflow_dispatch'
  // Só a produção (--exige-homologacao) olha a variable; a homologação segue agendada.
  const agendadoLigado = exigeHomologacao
    ? producaoAgendadaLigada(process.env.PRODUCAO_AGENDADA)
    : true
  const ultimoBom =
    agendado && agendadoLigado ? ultimoDeployBom(GITHUB_REPOSITORY, WORKFLOW, GITHUB_RUN_ID) : null
  const ultimoBomHomologacao =
    (agendado && agendadoLigado) || manual
      ? exigeHomologacao && homologacaoConfigurada
        ? ultimoDeployBom(GITHUB_REPOSITORY, 'deploy_homologacao.yml', GITHUB_RUN_ID)
        : null
      : null
  const decisao = publica({
    evento: EVENTO,
    ponta: GITHUB_SHA,
    ultimoBom,
    arquivosEntre,
    exigeHomologacao,
    homologacaoConfigurada,
    ultimoBomHomologacao,
    agendadoLigado,
  })
  if (manual && exigeHomologacao) {
    const aviso = avisoDoManual({
      ponta: GITHUB_SHA,
      ultimoBomHomologacao,
      arquivosEntre,
      homologacaoConfigurada,
    })
    if (aviso) {
      console.log(`::warning title=Homologação::${aviso}`)
      if (process.env.GITHUB_STEP_SUMMARY) {
        appendFileSync(process.env.GITHUB_STEP_SUMMARY, `> ⚠️ ${aviso}\n`)
      }
    }
    const e2eLigado = producaoAgendadaLigada(process.env.STAGING_E2E)
    const avisoE2E = avisoDoE2E({
      ponta: GITHUB_SHA,
      ultimoE2EBom: e2eLigado
        ? ultimoDeployBom(GITHUB_REPOSITORY, 'deploy_homologacao.yml', GITHUB_RUN_ID, JOB_DO_E2E)
        : null,
      arquivosEntre,
      e2eLigado,
    })
    if (avisoE2E) {
      console.log(`::warning title=E2E da homologação::${avisoE2E}`)
      if (process.env.GITHUB_STEP_SUMMARY) {
        appendFileSync(process.env.GITHUB_STEP_SUMMARY, `> ⚠️ ${avisoE2E}\n`)
      }
    }
  }
  console.log(`ponta=${GITHUB_SHA} último deploy bom=${ultimoBom ?? 'nenhum'}`)
  if (exigeHomologacao) console.log(`homologação: ${ultimoBomHomologacao ?? 'nenhum'}`)
  console.log(`${decisao.publicar ? 'publica' : 'não publica'}: ${decisao.motivo}`)
  appendFileSync(GITHUB_OUTPUT, `publicar=${decisao.publicar}\n`)
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main()
