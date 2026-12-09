import { describe, expect, it } from 'vitest'
import {
  SEM_ESCOLA,
  dolares,
  linhasDoCusto,
  mesCorrente,
  mesValido,
  nomeDoMes,
  porAlunoAtivo,
  totalDoMes,
  veCustoDeIa,
  variacao,
} from './custoDeIa'

const custo = (schoolId, mes, custoUsd, extra = {}) => ({
  schoolId,
  mes,
  custoUsd,
  chamadas: 10,
  chamadasSemCusto: 0,
  alunosAtivos: 4,
  custoPorAlunoAtivo: custoUsd / 4,
  tarefaQueMaisGasta: 'gerar_itens',
  ...extra,
})

describe('mês', () => {
  it('corrente, validação e nome', () => {
    expect(mesCorrente(new Date(2026, 0, 31, 23, 0))).toBe('2026-01')
    expect(mesValido('2026-12')).toBe(true)
    expect(mesValido('2026-13')).toBe(false)
    expect(mesValido('')).toBe(false)
    expect(nomeDoMes('2026-03')).toBe('março de 2026')
  })
})

describe('dinheiro', () => {
  it('US$ em pt-BR, com casas a mais abaixo de 1', () => {
    expect(dolares(12.5)).toMatch(/US\$\s?12,50/)
    expect(dolares(0.0034)).toMatch(/US\$\s?0,0034/)
    expect(dolares(0)).toMatch(/US\$\s?0,00/)
    expect(dolares(NaN)).toBe('—')
  })
  it('custo por aluno nulo é "—", nunca 0 nem NaN', () => {
    expect(porAlunoAtivo(null)).toBe('—')
    expect(porAlunoAtivo(undefined)).toBe('—')
    expect(porAlunoAtivo(NaN)).toBe('—')
    expect(porAlunoAtivo(0.5)).toMatch(/0,50/)
  })
})

describe('variacao', () => {
  it('em texto, com seta: não depende só de cor', () => {
    expect(variacao(2, 1)).toEqual({
      direcao: 'sobe',
      texto: expect.stringMatching(/^▲ subiu 100%/),
    })
    expect(variacao(1, 4)).toEqual({
      direcao: 'desce',
      texto: expect.stringMatching(/^▼ caiu 75%/),
    })
    expect(variacao(1, 1).direcao).toBe('igual')
    expect(variacao(1, null)).toEqual({ direcao: 'novo', texto: 'sem gasto no mês anterior' })
    expect(variacao(0, 0).direcao).toBe('igual')
  })
})

describe('linhasDoCusto', () => {
  const resposta = {
    meses: ['2026-12', '2026-11'],
    escolas: [
      custo('escolaA', '2026-12', 1),
      custo('escolaA', '2026-11', 2),
      custo('escolaB', '2026-12', 5, { chamadasSemCusto: 3 }),
      custo(SEM_ESCOLA, '2026-12', 0.5, { alunosAtivos: 0, custoPorAlunoAtivo: null }),
      custo('escolaSoAnterior', '2026-11', 3),
    ],
  }
  const linhas = linhasDoCusto(resposta, '2026-12', new Map([['escolaA', 'Escola Alfa']]))

  it('uma linha por escola dos dois meses, do maior custo para o menor', () => {
    expect(linhas.map(l => l.schoolId)).toEqual([
      'escolaB',
      'escolaA',
      SEM_ESCOLA,
      'escolaSoAnterior',
    ])
  })
  it('nome da escola, id quando não há nome, "Sem escola" destacada', () => {
    expect(linhas.find(l => l.schoolId === 'escolaA').nome).toBe('Escola Alfa')
    expect(linhas.find(l => l.schoolId === 'escolaB').nome).toBe('escolaB')
    const sem = linhas.find(l => l.semEscola)
    expect(sem.nome).toBe('Sem escola')
    expect(sem.custoPorAlunoAtivo).toBeNull()
  })
  it('compara com o anterior e marca custo subestimado', () => {
    const a = linhas.find(l => l.schoolId === 'escolaA')
    expect(a.custoAnterior).toBe(2)
    expect(a.variacao.direcao).toBe('desce')
    expect(linhas.find(l => l.schoolId === 'escolaB').custoSubestimado).toBe(true)
    expect(a.custoSubestimado).toBe(false)
  })
  it('escola que só gastou no mês anterior aparece com zero e caindo', () => {
    const s = linhas.find(l => l.schoolId === 'escolaSoAnterior')
    expect(s.custoUsd).toBe(0)
    expect(s.custoPorAlunoAtivo).toBeNull()
    expect(s.variacao.direcao).toBe('desce')
  })
  it('total do mês e resposta vazia', () => {
    expect(totalDoMes(linhas)).toBeCloseTo(6.5)
    expect(linhasDoCusto({ meses: [], escolas: [] }, '2026-12')).toEqual([])
  })
})

describe('veCustoDeIa', () => {
  it('só com platform_admin === true', () => {
    expect(veCustoDeIa({ role: 'admin', platform_admin: true })).toBe(true)
    expect(veCustoDeIa({ role: 'admin', platform_admin: false })).toBe(false)
    expect(veCustoDeIa({ role: 'school_admin' })).toBe(false)
    expect(veCustoDeIa({ role: 'teacher', platform_admin: 'true' })).toBe(false)
    expect(veCustoDeIa(null)).toBe(false)
  })
})
