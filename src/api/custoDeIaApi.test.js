import { beforeEach, describe, expect, it, vi } from 'vitest'
import { lerCustoDeIa, normalizarCusto } from './custoDeIaApi'

vi.mock('../firebase', () => ({ auth: { currentUser: null } }))
const { apiJsonFalso } = vi.hoisted(() => ({ apiJsonFalso: vi.fn() }))
vi.mock('./httpClient', async importOriginal => ({
  ...(await importOriginal()),
  apiJson: apiJsonFalso,
}))

beforeEach(() => {
  apiJsonFalso.mockReset()
})

// Agregado sintético, no formato de CustoDaEscola.
const BRUTO = {
  school_id: 'escolaSintetica',
  mes: '2026-12',
  custo_usd: 1.25,
  chamadas: 40,
  chamadas_sem_custo: 2,
  tokens_entrada: 1000,
  tokens_saida: 500,
  por_categoria: { geracao: 1, diagnostico: 0.25, relevancia: 0, imagem: 0, outra: 0 },
  tarefa_que_mais_gasta: 'gerar_itens',
  alunos_ativos: 5,
  custo_por_aluno_ativo: 0.25,
}

describe('normalizarCusto', () => {
  it('campos da tela', () => {
    expect(normalizarCusto(BRUTO)).toEqual({
      schoolId: 'escolaSintetica',
      mes: '2026-12',
      custoUsd: 1.25,
      chamadas: 40,
      chamadasSemCusto: 2,
      alunosAtivos: 5,
      custoPorAlunoAtivo: 0.25,
      tarefaQueMaisGasta: 'gerar_itens',
    })
  })
  it('custo por aluno nulo fica nulo; número inválido vira 0', () => {
    const c = normalizarCusto({
      ...BRUTO,
      custo_por_aluno_ativo: null,
      custo_usd: 'x',
      chamadas: -1,
    })
    expect(c.custoPorAlunoAtivo).toBeNull()
    expect(c.custoUsd).toBe(0)
    expect(c.chamadas).toBe(0)
  })
  it('sem escola ou com mês fora do formato sai', () => {
    expect(normalizarCusto({ ...BRUTO, school_id: '' })).toBeNull()
    expect(normalizarCusto({ ...BRUTO, mes: '12/2026' })).toBeNull()
  })
})

describe('lerCustoDeIa', () => {
  it('GET com o mês na query e lixo descartado', async () => {
    apiJsonFalso.mockResolvedValue({
      meses: ['2026-12', '2026-11'],
      escolas: [BRUTO, { mes: 'x' }],
    })
    const r = await lerCustoDeIa('2026-12')
    expect(apiJsonFalso.mock.calls[0][0]).toBe('/plataforma/custo-ia?mes=2026-12')
    expect(r.meses).toEqual(['2026-12', '2026-11'])
    expect(r.escolas).toHaveLength(1)
  })
  it('resposta vazia ou estranha não quebra', async () => {
    apiJsonFalso.mockResolvedValue(null)
    expect(await lerCustoDeIa('2026-12')).toEqual({ meses: [], escolas: [] })
  })
  it('403 sobe com o status', async () => {
    apiJsonFalso.mockRejectedValue(Object.assign(new Error('x'), { status: 403 }))
    await expect(lerCustoDeIa('2026-12')).rejects.toMatchObject({ status: 403 })
  })
})
