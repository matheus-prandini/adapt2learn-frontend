import { describe, expect, it } from 'vitest'
import { haNovidade, publica, soDocumentacao } from './o-que-publicar.mjs'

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
