import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import {
  JOB_DE_DEPLOY,
  JOB_DO_E2E,
  avisoDoE2E,
  avisoDoManual,
  producaoAgendadaLigada,
  haNovidade,
  publica,
  soDocumentacao,
  ultimoDeployBomDas,
} from './o-que-publicar.mjs'

const mapa = m => (antes, depois) => m[`${antes}..${depois}`] ?? null
const CODIGO = mapa({ 'a..b': ['src/App.jsx', 'docs/x.md'], 'h..b': ['src/App.jsx'] })
const HOMOLOGACAO_SO_DOCS = mapa({ 'a..b': ['src/App.jsx'], 'h..b': ['README.md'] })
const DOCS = mapa({ 'a..b': ['docs/x.md', 'README.md'], 'h..b': ['README.md'] })

const agendado = extra =>
  publica({ evento: 'schedule', ponta: 'b', ultimoBom: 'a', arquivosEntre: CODIGO, ...extra })

describe('publica', () => {
  it('manual publica sempre', () => {
    expect(
      publica({ evento: 'workflow_dispatch', ponta: 'b', ultimoBom: 'b', arquivosEntre: CODIGO })
        .publicar
    ).toBe(true)
  })

  it('push não publica (merge não é deploy)', () => {
    expect(
      publica({ evento: 'push', ponta: 'b', ultimoBom: 'a', arquivosEntre: CODIGO }).publicar
    ).toBe(false)
  })

  it('agendado publica com código novo', () => {
    expect(agendado().publicar).toBe(true)
  })

  it('agendado não publica sem novidade', () => {
    expect(agendado({ ultimoBom: 'b' }).publicar).toBe(false)
  })

  it('só documentação não é novidade', () => {
    expect(agendado({ arquivosEntre: DOCS }).publicar).toBe(false)
  })

  it('sem deploy bom conhecido publica', () => {
    expect(agendado({ ultimoBom: null }).publicar).toBe(true)
  })

  it('produção espera a homologação estar na mesma versão', () => {
    const base = { exigeHomologacao: true, homologacaoConfigurada: true }
    expect(agendado({ ...base, ultimoBomHomologacao: 'b' }).publicar).toBe(true)
    // homologação atrás só em documentação: mesma versão de código
    expect(
      agendado({ ...base, ultimoBomHomologacao: 'h', arquivosEntre: HOMOLOGACAO_SO_DOCS }).publicar
    ).toBe(true)
    expect(agendado({ ...base, ultimoBomHomologacao: 'h' }).publicar).toBe(false)
    expect(agendado({ ...base, ultimoBomHomologacao: null }).publicar).toBe(false)
  })

  it('sem homologação configurada, a produção não espera por ela', () => {
    expect(agendado({ exigeHomologacao: true, homologacaoConfigurada: false }).publicar).toBe(true)
  })
})

describe('haNovidade e soDocumentacao', () => {
  it('commit fora do histórico publica na dúvida', () => {
    expect(haNovidade('b', 'x', () => null)).toBe(true)
  })

  it('reconhece documentação', () => {
    expect(soDocumentacao(['docs/a.md', 'README.md', 'docs/img.png'])).toBe(true)
    expect(soDocumentacao(['docs/a.md', 'src/App.jsx'])).toBe(false)
    expect(soDocumentacao([])).toBe(false)
  })
})

describe('os workflows de deploy (adapt2learn#222)', async () => {
  const { readFileSync } = await import('node:fs')
  const ler = nome => readFileSync(new URL(`../.github/workflows/${nome}`, import.meta.url), 'utf8')
  const producao = ler('sync_deploy.yml')
  const homologacao = ler('deploy_homologacao.yml')
  const crons = texto => [...texto.matchAll(/cron: ['"]([^'"]+)['"]/g)].map(m => m[1])

  it('merge na main não publica', () => {
    for (const texto of [producao, homologacao]) {
      expect(texto).not.toMatch(/^\s+push:/m)
      expect(texto).toMatch(/^\s+workflow_dispatch:/m)
    }
  })

  it('produção 1x/dia, depois da produção do backend (06:17 BRT + repescagem)', () => {
    expect(crons(producao)).toEqual(['17 10 * * *', '47 10 * * *'])
    expect(producao).toContain('node scripts/o-que-publicar.mjs --exige-homologacao')
  })

  it('homologação 2x/dia, com repescagem', () => {
    expect(crons(homologacao)).toEqual(['17 9 * * *', '47 9 * * *', '17 16 * * *', '47 16 * * *'])
    expect(homologacao).toContain('run: node scripts/o-que-publicar.mjs\n')
  })

  it('nenhum cron na virada da hora', () => {
    for (const c of [...crons(producao), ...crons(homologacao)]) {
      const minuto = Number(c.split(' ')[0])
      expect(minuto).toBeGreaterThanOrEqual(5)
      expect(minuto).toBeLessThanOrEqual(55)
    }
  })

  it('o deploy só roda quando o passo de decisão manda', () => {
    expect(producao).toContain("needs.mudou.outputs.publicar == 'true'")
    expect(homologacao).toContain("needs.mudou.outputs.publicar == 'true'")
  })
})

describe('ultimoDeployBomDas (conta o job de deploy, não a execução)', () => {
  const job = (name, conclusion) => ({ name, conclusion })

  it('controle negativo: execução com sucesso e deploy pulado não conta', () => {
    // O caso da revisão: às 07:17 a homologação ainda não está em Z, o `mudou`
    // decide não publicar e a execução termina com sucesso em Z. Se ela contasse,
    // a repescagem veria "nada novo" e Z nunca subiria.
    const execucoes = [
      { sha: 'Z', jobs: [job('mudou', 'success'), job('build-deploy', 'skipped')] },
      { sha: 'Y', jobs: [job('mudou', 'success'), job('build-deploy', 'success')] },
    ]
    expect(ultimoDeployBomDas(execucoes, 'build-deploy')).toBe('Y')
    const decisao = publica({
      evento: 'schedule',
      ponta: 'Z',
      ultimoBom: ultimoDeployBomDas(execucoes, 'build-deploy'),
      arquivosEntre: mapa({ 'Y..Z': ['src/App.jsx'] }),
    })
    expect(decisao.publicar).toBe(true)
  })

  it('deploy que falhou não conta', () => {
    const execucoes = [
      { sha: 'Z', jobs: [job('deploy', 'failure')] },
      { sha: 'Y', jobs: [job('deploy', 'success')] },
    ]
    expect(ultimoDeployBomDas(execucoes, 'deploy')).toBe('Y')
  })

  it('o job de outro nome não conta', () => {
    expect(ultimoDeployBomDas([{ sha: 'Z', jobs: [job('mudou', 'success')] }], 'deploy')).toBe(null)
  })

  it('sem deploy bom devolve null (e aí publica)', () => {
    expect(ultimoDeployBomDas([], 'deploy')).toBe(null)
    expect(ultimoDeployBomDas([{ sha: 'Z' }], 'deploy')).toBe(null)
  })

  it('o nome do job bate com o dos workflows', () => {
    for (const [workflow, nome] of Object.entries(JOB_DE_DEPLOY)) {
      const yml = readFileSync(`.github/workflows/${workflow}`, 'utf8')
      expect(yml).toMatch(new RegExp(`^  ${nome}:$`, 'm'))
      expect(yml).toMatch(new RegExp(`WORKFLOW: ${workflow.replace('.', '\\.')}`))
    }
  })
})

describe('produção agendada desligada até a homologação estabilizar (adapt2learn#275)', () => {
  it('controle negativo: agendado com código novo e homologação em dia não publica', () => {
    const decisao = agendado({
      exigeHomologacao: true,
      homologacaoConfigurada: true,
      ultimoBomHomologacao: 'b',
      agendadoLigado: false,
    })
    expect(decisao.publicar).toBe(false)
    expect(decisao.motivo).toMatch(/desligado/)
  })

  it('com a variable ligada volta a regra da #222', () => {
    expect(
      agendado({
        exigeHomologacao: true,
        homologacaoConfigurada: true,
        ultimoBomHomologacao: 'b',
        agendadoLigado: true,
      }).publicar
    ).toBe(true)
  })

  it('manual publica mesmo desligado', () => {
    expect(
      publica({
        evento: 'workflow_dispatch',
        ponta: 'b',
        ultimoBom: 'b',
        arquivosEntre: CODIGO,
        agendadoLigado: false,
      }).publicar
    ).toBe(true)
  })

  it.each([
    ['on', true],
    ['ON', true],
    [' on ', true],
    ['', false],
    [undefined, false],
    ['off', false],
    ['true', false],
    ['1', false],
  ])('PRODUCAO_AGENDADA=%j liga? %s', (valor, ligada) => {
    expect(producaoAgendadaLigada(valor)).toBe(ligada)
  })

  it('a variable chega ao script da produção', () => {
    const yml = readFileSync('.github/workflows/sync_deploy.yml', 'utf8')
    expect(yml).toMatch(/PRODUCAO_AGENDADA: \$\{\{ vars\.PRODUCAO_AGENDADA \}\}/)
  })
})

describe('avisoDoManual', () => {
  const base = { ponta: 'b', arquivosEntre: CODIGO, homologacaoConfigurada: true }
  it('homologação nesta versão: sem aviso', () => {
    expect(avisoDoManual({ ...base, ultimoBomHomologacao: 'b' })).toBe(null)
    expect(
      avisoDoManual({ ...base, ultimoBomHomologacao: 'h', arquivosEntre: HOMOLOGACAO_SO_DOCS })
    ).toBe(null)
  })
  it('homologação atrás ou sem deploy bom: avisa', () => {
    expect(avisoDoManual({ ...base, ultimoBomHomologacao: 'h' })).toMatch(/homologação/)
    expect(avisoDoManual({ ...base, ultimoBomHomologacao: null })).toMatch(/homologação/)
  })
  it('homologação não configurada: sem aviso', () => {
    expect(avisoDoManual({ ...base, homologacaoConfigurada: false })).toBe(null)
  })
})

// front #82: o disparo manual da produção avisa quando o E2E da homologação
// não passou nesta versão. Aviso, não bloqueio.
describe('avisoDoE2E', () => {
  const base = { ponta: 'b', arquivosEntre: CODIGO, e2eLigado: true }
  it('E2E passou nesta versão (ou só doc mudou desde então): sem aviso', () => {
    expect(avisoDoE2E({ ...base, ultimoE2EBom: 'b' })).toBe(null)
    expect(avisoDoE2E({ ...base, ultimoE2EBom: 'h', arquivosEntre: HOMOLOGACAO_SO_DOCS })).toBe(
      null
    )
  })
  it('E2E atrás, falho ou nunca passou: avisa', () => {
    expect(avisoDoE2E({ ...base, ultimoE2EBom: 'h' })).toMatch(/E2E da homologação/)
    expect(avisoDoE2E({ ...base, ultimoE2EBom: null })).toMatch(/E2E da homologação/)
  })
  it('E2E desligado: sem aviso', () => {
    expect(avisoDoE2E({ ...base, e2eLigado: false, ultimoE2EBom: null })).toBe(null)
  })
  it('o aviso não traz o sha inteiro', () => {
    const sha = 'f'.repeat(40)
    expect(avisoDoE2E({ ...base, ponta: sha, ultimoE2EBom: null })).not.toContain(sha)
  })
  it('o nome do job bate com o do workflow, e ele é contado pelo ultimoDeployBomDas', () => {
    const yml = readFileSync('.github/workflows/deploy_homologacao.yml', 'utf8')
    expect(yml).toContain(`name: ${JOB_DO_E2E}`)
    expect(
      ultimoDeployBomDas(
        [
          { sha: 'x', jobs: [{ name: JOB_DO_E2E, conclusion: 'failure' }] },
          { sha: 'y', jobs: [{ name: JOB_DO_E2E, conclusion: 'success' }] },
        ],
        JOB_DO_E2E
      )
    ).toBe('y')
  })
  it('a variable chega ao script da produção', () => {
    const yml = readFileSync('.github/workflows/sync_deploy.yml', 'utf8')
    expect(yml).toMatch(/STAGING_E2E: \$\{\{ vars\.STAGING_E2E \}\}/)
  })
})

describe('lote por dispatch na homologação (adapt2learn#292)', () => {
  const yml = readFileSync('.github/workflows/deploy_homologacao.yml', 'utf8')
  it('o input lote existe e vira evento agendado para o script', () => {
    expect(yml).toMatch(
      /lote:\n(?:\s+#.*\n)*\s+description:.*\n\s+type: boolean\n\s+default: false/
    )
    expect(yml).toMatch(/EVENTO: \$\{\{ inputs\.lote && 'schedule' \|\| github\.event_name \}\}/)
  })
  it('a produção não ganha lote (só o Matheus dispara)', () => {
    const producao = readFileSync('.github/workflows/sync_deploy.yml', 'utf8')
    expect(producao).not.toMatch(/inputs\.lote/)
    expect(producao).toMatch(/EVENTO: \$\{\{ github\.event_name \}\}/)
  })
})
