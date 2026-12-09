import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  ROTULO_PADRAO,
  normalizarIdeia,
  normalizarSugestao,
  pedirSugestao,
} from './sugestaoDeAtividadeApi'

vi.mock('../firebase', () => ({ auth: { currentUser: null } }))
const { apiJsonFalso } = vi.hoisted(() => ({ apiJsonFalso: vi.fn() }))
vi.mock('./httpClient', async importOriginal => ({
  ...(await importOriginal()),
  apiJson: apiJsonFalso,
}))

beforeEach(() => {
  apiJsonFalso.mockReset()
})

// Resposta sintética, no formato de SugestaoDeAtividade.
const BRUTO = {
  class_id: 'turmaSintetica',
  habilidade: 'adicao',
  semana: '2026-W50',
  ideias: [
    {
      titulo: 'Bingo da soma',
      passos: ['Distribua cartelas', ' Sorteie contas '],
      material: 'cartelas',
    },
    { titulo: '  ', passos: [], material: '' },
  ],
  rotulo: 'Gerada por IA. Revise antes de usar.',
  versao_do_prompt: 'v1',
  gerada_em: '2026-12-09T01:00:00Z',
  outras_ideias_restantes: 2,
  do_cache: false,
}

describe('normalização', () => {
  it('ideia sem título sai; passos aparados', () => {
    expect(normalizarIdeia(BRUTO.ideias[0])).toEqual({
      titulo: 'Bingo da soma',
      passos: ['Distribua cartelas', 'Sorteie contas'],
      material: 'cartelas',
    })
    expect(normalizarIdeia(BRUTO.ideias[1])).toBeNull()
  })
  it('sugestão: até 3 ideias, rótulo, limite e cache', () => {
    const s = normalizarSugestao({ ...BRUTO, ideias: Array(5).fill(BRUTO.ideias[0]) })
    expect(s.ideias).toHaveLength(3)
    expect(s.rotulo).toBe('Gerada por IA. Revise antes de usar.')
    expect(s.outrasIdeiasRestantes).toBe(2)
    expect(s.doCache).toBe(false)
  })
  it('sem rótulo, o aviso padrão de IA aparece mesmo assim', () => {
    const s = normalizarSugestao({ ...BRUTO, rotulo: '', outras_ideias_restantes: -1 })
    expect(s.rotulo).toBe(ROTULO_PADRAO)
    expect(s.outrasIdeiasRestantes).toBe(0)
  })
})

describe('pedirSugestao', () => {
  it('POST com o corpo do contrato e o id codificado', async () => {
    apiJsonFalso.mockResolvedValue(BRUTO)
    const s = await pedirSugestao('turma/1', 'adicao')
    const [caminho, opcoes] = apiJsonFalso.mock.calls[0]
    expect(caminho).toBe('/classes/turma%2F1/sugestao')
    expect(opcoes.method).toBe('POST')
    expect(JSON.parse(opcoes.body)).toEqual({ habilidade: 'adicao', outras_ideias: false })
    expect(s.ideias).toHaveLength(1)
  })
  it('outras ideias', async () => {
    apiJsonFalso.mockResolvedValue(BRUTO)
    await pedirSugestao('t', 'adicao', { outrasIdeias: true })
    expect(JSON.parse(apiJsonFalso.mock.calls[0][1].body).outras_ideias).toBe(true)
  })
  it('o erro sobe com status e detail', async () => {
    const erro = Object.assign(new Error('x'), { status: 409, detail: 'estudo' })
    apiJsonFalso.mockRejectedValue(erro)
    await expect(pedirSugestao('t', 'adicao')).rejects.toBe(erro)
  })
})
