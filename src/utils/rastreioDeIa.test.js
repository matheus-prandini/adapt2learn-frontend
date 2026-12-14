import { describe, expect, it } from 'vitest'
import {
  abre,
  abrir,
  consultaDaTrilha,
  latencia,
  percentual,
  queryDaConsulta,
  rotulosDaTrilha,
  somaConfere,
  voltar,
} from './rastreioDeIa'

// Rótulos de teste sintéticos: nada de aluno.
const grupo = chave => ({ chave, tipo: 'grupo' })

describe('a trilha desce um nível por clique', () => {
  it('vazia mostra os cenários', () => {
    expect(consultaDaTrilha([])).toEqual({ nivel: 'cenario', filtros: {} })
  })

  it('cenário → rodada → etapa → tarefa → chamada, cada passo filtra o seu nível', () => {
    let trilha = []
    trilha = abrir(trilha, grupo('simulacao.catalogo'))
    expect(consultaDaTrilha(trilha)).toEqual({
      nivel: 'rodada',
      filtros: { cenario: 'simulacao.catalogo' },
    })
    trilha = abrir(trilha, grupo('49087098197'))
    trilha = abrir(trilha, grupo('p2.rep1'))
    trilha = abrir(trilha, grupo('learner_report'))
    expect(consultaDaTrilha(trilha)).toEqual({
      nivel: 'chamada',
      filtros: {
        cenario: 'simulacao.catalogo',
        rodada: '49087098197',
        etapa: 'p2.rep1',
        tarefa: 'learner_report',
      },
    })
  })

  it('no nível chamada só o crew abre, pelo pai; a chamada solta não abre', () => {
    const ate = [grupo('e2e'), grupo('r9'), grupo('login'), grupo('session_initial')].reduce(
      abrir,
      []
    )
    expect(abre('chamada', { tipo: 'chamada' })).toBe(false)
    expect(abrir(ate, { chave: 'c1', tipo: 'chamada' })).toBe(ate)
    const noCrew = abrir(ate, { chave: 'k-ab12', tipo: 'kickoff' })
    expect(consultaDaTrilha(noCrew)).toEqual({
      nivel: 'chamada',
      filtros: {
        cenario: 'e2e',
        rodada: 'r9',
        etapa: 'login',
        tarefa: 'session_initial',
        pai: 'k-ab12',
      },
    })
    expect(rotulosDaTrilha(noCrew).at(-1)).toBe('Crew: k-ab12')
  })

  it('voltar corta a trilha no passo clicado', () => {
    const t = [grupo('e2e'), grupo('r9'), grupo('login')].reduce(abrir, [])
    expect(voltar(t, 0)).toEqual([])
    expect(voltar(t, 2)).toEqual(t.slice(0, 2))
    expect(rotulosDaTrilha(voltar(t, 1))).toEqual(['Todos os cenários', 'Cenário: e2e'])
  })
})

describe('a consulta de cada nível', () => {
  it('monta a query na ordem, só com o que veio', () => {
    expect(queryDaConsulta('2026-12', { nivel: 'cenario', filtros: {} })).toBe(
      'nivel=cenario&mes=2026-12'
    )
    expect(
      queryDaConsulta('2026-12', { nivel: 'chamada', filtros: { pai: 'k-1', cenario: 'e2e' } })
    ).toBe('nivel=chamada&mes=2026-12&cenario=e2e&pai=k-1')
  })
})

describe('os filhos somam o pai', () => {
  const total = { custoUsd: 2, chamadas: 5 }
  it('bate com arredondamento de 6 casas', () => {
    expect(
      somaConfere(total, [
        { custoUsd: 1.333333, chamadas: 3 },
        { custoUsd: 0.666667, chamadas: 2 },
      ])
    ).toBe(true)
  })
  it('acusa quando não bate', () => {
    expect(somaConfere(total, [{ custoUsd: 1, chamadas: 5 }])).toBe(false)
    expect(somaConfere(total, [{ custoUsd: 2, chamadas: 4 }])).toBe(false)
  })
})

describe('formatos', () => {
  it('percentual e latência', () => {
    expect(percentual(80)).toBe('80%')
    expect(percentual(null)).toBe('—')
    expect(latencia(850.4)).toBe('850 ms')
    expect(latencia(2400)).toBe('2,4 s')
    expect(latencia(null)).toBe('—')
  })
})
