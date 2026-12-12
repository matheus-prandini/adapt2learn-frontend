import { describe, expect, it } from 'vitest'
import { readFileSync, readdirSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  PARES,
  SO_HOMOLOGACAO,
  compararVariaveis,
  decidirSaida,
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

  it('sync_deploy: o build só sai com o job paridade verde (adapt2learn#589)', () => {
    const texto = wf('sync_deploy.yml')
    const job = texto.split('\n  paridade:\n')[1].split('\n  build-deploy:')[0]
    expect(job).toContain('node scripts/paridade-de-ambientes.mjs --estrito')
    expect(job).toContain('toJSON(vars)')
    expect(job).toContain('paridade_de_ambientes.py comparar --estrito')
    expect(job).toContain('--grupos servegame,bucket,iam')
    expect(job).toContain('SEGUIR_SEM_PARIDADE: ${{ inputs.seguir_sem_paridade }}')
    expect(job).toMatch(/Portão da paridade[\s\S]*steps\.variaveis\.outcome == 'failure'/)
    expect(job).toMatch(/steps\.gcp\.outcome == 'failure'[\s\S]*exit 1/)
    // só lê
    for (const linha of job.split('\n').filter(l => l.trim().startsWith('gcloud')))
      expect(linha).not.toMatch(/deploy|update|set-iam|add-iam|create|delete/)
    const build = texto.split('\n  build-deploy:')[1].split('\n    steps:')[0]
    expect(build).toContain('needs: [tag, paridade]')
    expect(build).toContain("needs.paridade.result == 'success'")
    expect(texto.split('workflow_dispatch:')[1].split('concurrency:')[0]).toContain(
      'seguir_sem_paridade:'
    )
  })

  it('deploy_servegame: as variables bloqueiam, com seguir_sem_paridade', () => {
    const texto = wf('deploy_servegame.yml')
    const passo = texto.split('- name: Paridade das variables')[1].split('- name:')[0]
    expect(passo).toContain('node scripts/paridade-de-ambientes.mjs --estrito')
    expect(passo).toContain('toJSON(vars)')
    expect(passo).toContain('inputs.seguir_sem_paridade')
    expect(passo).not.toContain('continue-on-error')
    expect(texto.split('workflow_dispatch:')[1].split('concurrency:')[0]).toContain(
      'seguir_sem_paridade:'
    )
  })
})

describe('decidirSaida', () => {
  const falta = [{ peca: 'X', texto: 'falta X' }]
  it('sem falta ou sem estrito, sai 0', () => {
    expect(decidirSaida([], { estrito: true, seguir: false }).codigo).toBe(0)
    expect(decidirSaida(falta, { estrito: false, seguir: false }).codigo).toBe(0)
  })
  it('estrito com falta para, e diz como seguir', () => {
    const r = decidirSaida(falta, { estrito: true, seguir: false })
    expect(r.codigo).toBe(1)
    expect(r.fim).toContain('seguir_sem_paridade')
  })
  it('seguir vira aviso e diz quem marcou', () => {
    const r = decidirSaida(falta, { estrito: true, seguir: true, quem: 'conta-sintetica' })
    expect(r.codigo).toBe(0)
    expect(r.fim).toContain('conta-sintetica')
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
