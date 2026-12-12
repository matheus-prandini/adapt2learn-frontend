import { describe, expect, it } from 'vitest'
import { readFileSync, readdirSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  PARES,
  SO_HOMOLOGACAO,
  compararVariaveis,
  lerVariaveis,
  resumo,
} from './paridade-de-ambientes.mjs'

const PASTA = path.join(path.dirname(fileURLToPath(import.meta.url)), '../.github/workflows')
const wf = nome => readFileSync(path.join(PASTA, nome), 'utf8')
const citadas = () => {
  const nomes = new Set()
  for (const f of readdirSync(PASTA).filter(n => n.endsWith('.yml')))
    for (const m of wf(f).matchAll(/vars\.([A-Z][A-Z0-9_]*[A-Z0-9])/g)) nomes.add(m[1])
  return nomes
}

describe('classificação das variables (adapt2learn#586)', () => {
  it('toda vars.STAGING_* citada tem par de produção ou motivo', () => {
    const semLugar = [...citadas()].filter(
      n => n.startsWith('STAGING_') && !(n in PARES) && !(n in SO_HOMOLOGACAO)
    )
    expect(semLugar).toEqual([])
  })

  it('não guarda nome que nenhum workflow cita mais', () => {
    const c = citadas()
    const velhas = [...Object.keys(PARES), ...Object.keys(SO_HOMOLOGACAO)].filter(n => !c.has(n))
    expect(velhas).toEqual([])
    for (const [prod] of Object.values(PARES)) expect(c.has(prod)).toBe(true)
  })

  it('par e só-homologação não se sobrepõem, e todo motivo está escrito', () => {
    expect(Object.keys(PARES).filter(n => n in SO_HOMOLOGACAO)).toEqual([])
    for (const [, tipo] of Object.values(PARES)) expect(['presenca', 'flag']).toContain(tipo)
    for (const motivo of Object.values(SO_HOMOLOGACAO)) expect(motivo.trim()).not.toBe('')
  })

  it.each([
    ['sync_deploy.yml', '\n  tag:\n', '\n  build-deploy:'],
    ['deploy_servegame.yml', '    steps:', '      - name: Authenticate to GCP'],
  ])('%s confere a paridade antes da produção, só avisando', (arquivo, de, ate) => {
    const bloco = wf(arquivo).split(de)[1].split(ate)[0]
    expect(bloco).toContain('node scripts/paridade-de-ambientes.mjs')
    expect(bloco).toContain('toJSON(vars)')
    expect(bloco).toContain('continue-on-error: true')
  })
})

describe('compararVariaveis', () => {
  const P = { STAGING_A: ['A', 'presenca'], STAGING_F: ['F', 'flag'] }

  it('o caso do Gael: flag ligada só na homologação', () => {
    const achados = compararVariaveis({
      STAGING_SERVEGAME_URL_ASSINADA: 'on',
      SERVEGAME_URL_ASSINADA: '',
    })
    expect(achados.map(a => a.peca)).toEqual(['SERVEGAME_URL_ASSINADA'])
  })

  it('flag com valor diferente avisa; presença não compara valor', () => {
    expect(compararVariaveis({ STAGING_F: 'on', F: 'off' }, P)).toHaveLength(1)
    expect(compararVariaveis({ STAGING_F: ' on', F: 'on ' }, P)).toEqual([])
    expect(compararVariaveis({ STAGING_A: 'x', A: 'y' }, P)).toEqual([])
  })

  it('homologação vazia não cobra a produção', () => {
    expect(compararVariaveis({ A: 'x' }, P)).toEqual([])
    expect(compararVariaveis({}, P)).toEqual([])
    expect(compararVariaveis(undefined, P)).toEqual([])
  })
})

describe('entrada e saída', () => {
  it('lerVariaveis aguenta JSON ruim', () => {
    expect(lerVariaveis('não é json')).toEqual({})
    expect(lerVariaveis('[1]')).toEqual({})
    expect(lerVariaveis('')).toEqual({})
    expect(lerVariaveis('{"A":"x"}')).toEqual({ A: 'x' })
  })

  it('resumo diz quando não há nada', () => {
    expect(resumo([])).toContain('nenhuma variable')
    expect(resumo([{ peca: 'X', texto: 'falta X' }])).toContain('⚠️ falta na produção: falta X')
  })
})
