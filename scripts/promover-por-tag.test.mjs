import { describe, expect, it } from 'vitest'
import {
  JOB_DO_E2E,
  WORKFLOW_DA_HOMOLOGACAO,
  backendPronto,
  formatoDaTag,
  jaNoAr,
  lerMensagem,
  maisNova,
  problemasDaTag,
  problemasDoRun,
  producaoAgendadaLigada,
} from './promover-por-tag.mjs'

// Shas sintéticos.
const SHA = 'a'.repeat(40)
const BACK = 'b'.repeat(40)
const OUTRO = 'c'.repeat(40)
const MSG = `Passou no deploy e no E2E da homologação.\n\nrun_id=123\nrun_attempt=1\nbackend_sha=${BACK}\n`
const anotada = (msg = MSG) => ({
  tag: 'homolog-2026-12-09.1',
  ref: { type: 'tag', sha: 'd'.repeat(40) },
  objeto: { message: msg, object: { type: 'commit', sha: SHA } },
})

describe('formatoDaTag', () => {
  it.each(['homolog-2026-12-09.1', 'homolog-2026-12-09.12'])('aceita %s', t =>
    expect(formatoDaTag(t)).toBe(true)
  )
  it.each([
    'main',
    'homolog-2026-12-09',
    'homolog-2026-12-09.0',
    'v1.0',
    'homolog-2026-12-09.1 ',
    '',
    undefined,
  ])('recusa %j', t => expect(formatoDaTag(t)).toBe(false))
})

describe('lerMensagem', () => {
  it('lê as três linhas da mensagem da #180', () => {
    expect(lerMensagem(MSG)).toEqual({ runId: '123', runAttempt: '1', backendSha: BACK })
  })
  it('sem as linhas, tudo null', () => {
    expect(lerMensagem('qualquer coisa')).toEqual({
      runId: null,
      runAttempt: null,
      backendSha: null,
    })
    expect(lerMensagem(undefined).runId).toBeNull()
  })
})

describe('problemasDaTag', () => {
  it('tag anotada da homologação passa', () => {
    expect(problemasDaTag(anotada())).toEqual([])
  })
  it('controle negativo: tag=main recusa antes de olhar a API', () => {
    expect(problemasDaTag({ tag: 'main', ref: null, objeto: null })[0]).toMatch(
      /homolog-AAAA-MM-DD\.N/
    )
  })
  it('tag que não existe recusa', () => {
    expect(problemasDaTag({ tag: 'homolog-2026-12-09.9', ref: null, objeto: null })).toEqual([
      'a tag homolog-2026-12-09.9 não existe',
    ])
  })
  it('tag leve (aponta direto para o commit) recusa', () => {
    const erros = problemasDaTag({
      tag: 'homolog-2026-12-09.1',
      ref: { type: 'commit', sha: SHA },
      objeto: null,
    })
    expect(erros[0]).toMatch(/não é anotada/)
  })
  it('tag anotada que aponta para outra coisa que não commit recusa', () => {
    const t = anotada()
    t.objeto.object.type = 'tree'
    expect(problemasDaTag(t)[0]).toMatch(/não aponta para um commit/)
  })
  it('controle negativo: tag sem backend_sha recusa', () => {
    const erros = problemasDaTag(anotada('run_id=123\nrun_attempt=1\n'))
    expect(erros).toEqual(['a mensagem da tag não cita um backend_sha de 40 hex'])
  })
  it('backend_sha "desconhecido" ou curto recusa', () => {
    expect(problemasDaTag(anotada('run_id=1\nbackend_sha=desconhecido'))).toHaveLength(1)
    expect(problemasDaTag(anotada('run_id=1\nbackend_sha=abc1234'))).toHaveLength(1)
  })
  it('sem run_id recusa', () => {
    expect(problemasDaTag(anotada(`backend_sha=${BACK}`))).toEqual([
      'a mensagem da tag não cita run_id',
    ])
  })
})

describe('problemasDoRun', () => {
  const run = (extra = {}) => ({
    path: WORKFLOW_DA_HOMOLOGACAO,
    conclusion: 'success',
    head_sha: SHA,
    repository: { full_name: 'dono/front' },
    ...extra,
  })
  const jobsOk = [
    { name: 'deploy (homologação)', conclusion: 'success' },
    { name: JOB_DO_E2E, conclusion: 'success' },
  ]
  const conferir = (r, jobs = jobsOk) =>
    problemasDoRun({ run: r, jobs, sha: SHA, repositorio: 'dono/front' })

  it('lote verde, com E2E, no sha da tag: passa', () => {
    expect(conferir(run())).toEqual([])
  })
  it('run que não existe', () => {
    expect(conferir(null)).toEqual(['o run citado na tag não existe'])
  })
  it('run de outro workflow (ex.: o próprio sync_deploy)', () => {
    expect(conferir(run({ path: '.github/workflows/sync_deploy.yml' }))).toHaveLength(1)
  })
  it('run que falhou ou foi cancelado', () => {
    expect(conferir(run({ conclusion: 'failure' }))).toEqual(['o run citado terminou failure'])
    expect(conferir(run({ conclusion: null }))).toEqual(['o run citado terminou sem conclusão'])
  })
  it('tag movida para outro commit: head_sha diferente recusa', () => {
    expect(conferir(run({ head_sha: OUTRO }))).toEqual([
      'o head_sha do run citado não é o sha da tag',
    ])
  })
  it('E2E pulado ou ausente recusa', () => {
    expect(conferir(run(), [{ name: JOB_DO_E2E, conclusion: 'skipped' }])).toHaveLength(1)
    expect(conferir(run(), [])).toHaveLength(1)
  })
  it('run de outro repositório recusa', () => {
    expect(conferir(run({ repository: { full_name: 'outro/front' } }))).toEqual([
      'o run citado é de outro repositório',
    ])
  })
})

describe('backendPronto', () => {
  it('produção no sha testado: pronto', () => {
    expect(backendPronto({ backendSha: BACK, emProducao: BACK, comparacao: null }).ok).toBe(true)
  })
  it('produção descendente do testado (compare ahead): pronto', () => {
    expect(backendPronto({ backendSha: BACK, emProducao: OUTRO, comparacao: 'ahead' }).ok).toBe(
      true
    )
  })
  it.each(['behind', 'diverged'])('produção %s do testado: recusa', status => {
    expect(backendPronto({ backendSha: BACK, emProducao: OUTRO, comparacao: status }).ok).toBe(
      false
    )
  })
  it('sem acesso ao backend, só a igualdade vale e o motivo diz isso', () => {
    const r = backendPronto({ backendSha: BACK, emProducao: OUTRO, comparacao: null })
    expect(r.ok).toBe(false)
    expect(r.motivo).toMatch(/só a igualdade vale/)
  })
  it('produção que não diz o sha recusa', () => {
    expect(
      backendPronto({ backendSha: BACK, emProducao: 'desconhecido', comparacao: null }).ok
    ).toBe(false)
  })
})

describe('maisNova', () => {
  it('maior data, depois maior N (numérico, não texto)', () => {
    expect(
      maisNova(['homolog-2026-12-08.3', 'homolog-2026-12-09.2', 'homolog-2026-12-09.10', 'lixo'])
    ).toBe('homolog-2026-12-09.10')
  })
  it('sem tag válida, null', () => {
    expect(maisNova(['main', 'v1'])).toBeNull()
    expect(maisNova([])).toBeNull()
  })
})

describe('jaNoAr', () => {
  const html = v => `<html><head><meta name="version" content="${v}"></head></html>`
  it('o site serve os 7 primeiros do sha', () => {
    expect(jaNoAr(html(`${SHA.slice(0, 7)} 2026-12-09T10:00:00.000Z`), SHA)).toBe(true)
  })
  it('outro sha, ou build sem sha, não está no ar', () => {
    expect(jaNoAr(html(`${OUTRO.slice(0, 7)} 2026-12-09T10:00:00.000Z`), SHA)).toBe(false)
    expect(jaNoAr(html('2026-12-09T10:00:00.000Z'), SHA)).toBe(false)
    expect(jaNoAr('', SHA)).toBe(false)
  })
})

describe('producaoAgendadaLigada (adapt2learn#275)', () => {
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
})
