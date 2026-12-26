import { beforeEach, describe, expect, it, vi } from 'vitest'
import { meuMapa } from './mapaDoAlunoApi'

vi.mock('../firebase', () => ({ auth: { currentUser: null } }))
const { apiJsonFalso } = vi.hoisted(() => ({ apiJsonFalso: vi.fn() }))
vi.mock('./httpClient', async importOriginal => ({
  ...(await importOriginal()),
  apiJson: apiJsonFalso,
}))

/** Responde por caminho; um `Error` no lugar da resposta rejeita. */
function responder(porCaminho) {
  apiJsonFalso.mockImplementation(async caminho => {
    const r = porCaminho[caminho]
    if (r instanceof Error) throw r
    return r
  })
}
const caminhos = () => apiJsonFalso.mock.calls.map(c => c[0])
const LIGADO = { restrita: false, recursos_ligados: ['mapa_do_aluno'] }

beforeEach(() => {
  apiJsonFalso.mockReset()
  vi.spyOn(console, 'warn').mockImplementation(() => {})
})

describe('meuMapa', () => {
  it('com o recurso ligado, pede /aluno/mapa sem parâmetro nenhum', async () => {
    responder({
      '/escola/oferta': LIGADO,
      '/aluno/mapa': { disponivel: true, vai_bem: [{ codigo: 'adicao', nome: 'Adição' }] },
    })
    expect((await meuMapa()).vaiBem).toEqual([{ codigo: 'adicao', nome: 'Adição' }])
    expect(caminhos()).toEqual(['/escola/oferta', '/aluno/mapa'])
    expect(apiJsonFalso.mock.calls[1][1]).toBeUndefined()
  })
  it.each([
    ['sem a chave', { restrita: false }],
    ['com outro nome', { restrita: false, recursos_ligados: ['mapa'] }],
    ['com erro na oferta', new Error('fora do ar')],
  ])('%s, fica escondido e a rota nem é chamada', async (_nome, oferta) => {
    responder({ '/escola/oferta': oferta, '/aluno/mapa': { disponivel: true } })
    expect(await meuMapa()).toBeNull()
    expect(caminhos()).toEqual(['/escola/oferta'])
  })
  it('escola com estudo: o backend diz indisponível', async () => {
    responder({ '/escola/oferta': LIGADO, '/aluno/mapa': { disponivel: false } })
    expect(await meuMapa()).toBeNull()
  })
  it('falha na rota do mapa rejeita, e quem chama esconde', async () => {
    responder({ '/escola/oferta': LIGADO, '/aluno/mapa': new Error('502') })
    await expect(meuMapa()).rejects.toThrow('502')
  })
})
