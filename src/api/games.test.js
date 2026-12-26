import { beforeEach, describe, expect, it, vi } from 'vitest'
import { listGames, listGamesWithIcons } from './games'

vi.mock('../firebase', () => ({ auth: { currentUser: null }, app: { id: 'app-falso' } }))

const { getDownloadURLFalso, refFalso } = vi.hoisted(() => ({
  getDownloadURLFalso: vi.fn(),
  refFalso: vi.fn((storage, caminho) => ({ storage, caminho })),
}))
vi.mock('firebase/storage', () => ({
  getDownloadURL: getDownloadURLFalso,
  ref: refFalso,
  getStorage: () => ({ id: 'storage-falso' }),
}))

// Só o apiJson é trocado; o Storage também é falso, então nada sai para a rede.
const { apiJsonFalso } = vi.hoisted(() => ({ apiJsonFalso: vi.fn() }))
vi.mock('./httpClient', async importOriginal => ({
  ...(await importOriginal()),
  apiJson: apiJsonFalso,
}))

beforeEach(() => {
  apiJsonFalso.mockReset()
  getDownloadURLFalso.mockReset()
  refFalso.mockClear()
})

describe('listGames', () => {
  it('pede /games com a mensagem de falha em português', async () => {
    apiJsonFalso.mockResolvedValue([{ id: 'g1' }])

    const jogos = await listGames()

    expect(jogos).toEqual([{ id: 'g1' }])
    expect(apiJsonFalso).toHaveBeenCalledWith('/games', undefined, 'Falha ao carregar jogos.')
  })
})

describe('listGamesWithIcons', () => {
  it('resolve a URL pública do ícone e guarda em iconUrl, preservando os demais campos', async () => {
    apiJsonFalso.mockResolvedValue([{ id: 'g1', name: 'Jogo', icon_url: 'icons/g1.png' }])
    getDownloadURLFalso.mockResolvedValue('https://exemplo.test/g1.png')

    const [jogo] = await listGamesWithIcons()

    expect(jogo).toEqual({
      id: 'g1',
      name: 'Jogo',
      icon_url: 'icons/g1.png',
      iconUrl: 'https://exemplo.test/g1.png',
    })
    expect(refFalso).toHaveBeenCalledWith({ id: 'storage-falso' }, 'icons/g1.png')
  })

  it('jogo sem icon_url ganha iconUrl vazio e nem consulta o Storage', async () => {
    apiJsonFalso.mockResolvedValue([{ id: 'g1' }, { id: 'g2', icon_url: '' }])

    const jogos = await listGamesWithIcons()

    expect(jogos.map(j => j.iconUrl)).toEqual(['', ''])
    expect(getDownloadURLFalso).not.toHaveBeenCalled()
  })

  // Por que importa: antes, o GameSelect resolvia os ícones sem esse try/catch e
  // um único ícone sem permissão escondia TODOS os jogos do aluno.
  it('ícone que falha no Storage vira "" e não derruba os outros jogos', async () => {
    apiJsonFalso.mockResolvedValue([
      { id: 'ruim', icon_url: 'icons/ruim.png' },
      { id: 'bom', icon_url: 'icons/bom.png' },
    ])
    getDownloadURLFalso.mockImplementation(async r => {
      if (r.caminho === 'icons/ruim.png') throw new Error('storage/unauthorized')
      return 'https://exemplo.test/bom.png'
    })

    const jogos = await listGamesWithIcons()

    expect(jogos.map(j => [j.id, j.iconUrl])).toEqual([
      ['ruim', ''],
      ['bom', 'https://exemplo.test/bom.png'],
    ])
  })

  // O Storage é um chunk à parte (#284): com internet ruim ele pode não baixar.
  it('Storage que não carrega deixa os jogos sem ícone, e não esconde nenhum', async () => {
    vi.resetModules()
    vi.doMock('../firebaseStorage', () => {
      throw new Error('Failed to fetch dynamically imported module')
    })
    const { listGamesWithIcons: listar } = await import('./games')
    apiJsonFalso.mockResolvedValue([{ id: 'g1', icon_url: 'a.png' }, { id: 'g2' }])

    expect((await listar()).map(j => [j.id, j.iconUrl])).toEqual([
      ['g1', ''],
      ['g2', ''],
    ])
    // Sem ícone nenhum ninguém espera o Storage: a falha não pode ficar solta.
    apiJsonFalso.mockResolvedValue([{ id: 'g2' }])
    expect((await listar()).map(j => j.iconUrl)).toEqual([''])
    await new Promise(r => setTimeout(r))
    vi.doUnmock('../firebaseStorage')
  })

  it('mantém a ordem da lista devolvida pela API', async () => {
    apiJsonFalso.mockResolvedValue([
      { id: 'a', icon_url: 'a' },
      { id: 'b', icon_url: 'b' },
      { id: 'c', icon_url: 'c' },
    ])
    getDownloadURLFalso.mockImplementation(async r => `url-${r.caminho}`)

    const jogos = await listGamesWithIcons()

    expect(jogos.map(j => j.id)).toEqual(['a', 'b', 'c'])
  })

  it('lista vazia devolve lista vazia', async () => {
    apiJsonFalso.mockResolvedValue([])
    expect(await listGamesWithIcons()).toEqual([])
  })

  it('falha da API em /games propaga (só o ícone é tolerante)', async () => {
    apiJsonFalso.mockRejectedValue(new Error('Falha ao carregar jogos.'))
    await expect(listGamesWithIcons()).rejects.toThrow('Falha ao carregar jogos.')
  })
})
