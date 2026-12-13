import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  acrescentarFaltante,
  fecharLoteDeRevisao,
  lerLoteDeRevisao,
  listarLotesDeRevisao,
  removerFaltante,
  responderPar,
} from './grafoBnccRevisaoApi'

vi.mock('../firebase', () => ({ auth: { currentUser: null } }))
const { apiJsonFalso } = vi.hoisted(() => ({ apiJsonFalso: vi.fn() }))
vi.mock('./httpClient', async importOriginal => ({
  ...(await importOriginal()),
  apiJson: apiJsonFalso,
}))

beforeEach(() => {
  apiJsonFalso.mockReset()
  apiJsonFalso.mockResolvedValue({})
})

describe('revisão do grafo BNCC', () => {
  it('lista os lotes e lê um lote, com o nome escapado', async () => {
    await listarLotesDeRevisao()
    await lerLoteDeRevisao('piloto numeros/1')
    expect(apiJsonFalso.mock.calls[0][0]).toBe('/grafo-bncc/revisoes')
    expect(apiJsonFalso.mock.calls[0][1]).toBeUndefined()
    expect(apiJsonFalso.mock.calls[1][0]).toBe('/grafo-bncc/revisoes/piloto%20numeros%2F1')
  })
  it('responde um par com PUT e o corpo inteiro', async () => {
    await responderPar('lote1', 'abc', { decisao: 'talvez', motivo: 'depende' })
    const [caminho, opcoes] = apiJsonFalso.mock.calls[0]
    expect(caminho).toBe('/grafo-bncc/revisoes/lote1/pares/abc')
    expect(opcoes.method).toBe('PUT')
    expect(JSON.parse(opcoes.body)).toEqual({ decisao: 'talvez', motivo: 'depende' })
  })
  it('acrescenta e tira ligação faltante', async () => {
    await acrescentarFaltante('lote1', { de: 'EF01MA01', para: 'EF02MA01' })
    await removerFaltante('lote1', 'f/1')
    expect(apiJsonFalso.mock.calls[0][0]).toBe('/grafo-bncc/revisoes/lote1/faltantes')
    expect(apiJsonFalso.mock.calls[0][1].method).toBe('POST')
    expect(JSON.parse(apiJsonFalso.mock.calls[0][1].body)).toEqual({
      de: 'EF01MA01',
      para: 'EF02MA01',
    })
    expect(apiJsonFalso.mock.calls[1][0]).toBe('/grafo-bncc/revisoes/lote1/faltantes/f%2F1')
    expect(apiJsonFalso.mock.calls[1][1].method).toBe('DELETE')
  })
  it('conclui o lote com POST .../fechar, sem corpo', async () => {
    await fecharLoteDeRevisao('lote1')
    const [caminho, opcoes] = apiJsonFalso.mock.calls[0]
    expect(caminho).toBe('/grafo-bncc/revisoes/lote1/fechar')
    expect(opcoes).toEqual({ method: 'POST' })
  })
  it('nunca chama as rotas da pesquisa', async () => {
    const { readFileSync } = await import('node:fs')
    const fonte = readFileSync(new URL('./grafoBnccRevisaoApi.js', import.meta.url), 'utf8')
    const codigo = fonte.replace(/\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '')
    expect(codigo).not.toMatch(/revisores|planilha/)
  })
  it('o erro sobe com status e detail', async () => {
    apiJsonFalso.mockRejectedValue(
      Object.assign(new Error('x'), { status: 422, detail: { motivo: 'mesma_habilidade' } })
    )
    await expect(acrescentarFaltante('l', { de: 'A', para: 'A' })).rejects.toMatchObject({
      status: 422,
      detail: { motivo: 'mesma_habilidade' },
    })
  })
})
