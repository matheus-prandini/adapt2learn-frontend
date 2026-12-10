import {
  PARAMETROS_DO_JOGO,
  aberturaDoJogo,
  caminhoDoJogoValido,
  caminhoParaAbrir,
  listaDeParametrosLidos,
  parametrosDoJogo,
  parametrosParaOJogo,
  urlDoJogo,
} from './urlDoJogo'

const BASE = 'https://plataforma.exemplo.org/warmup'
const PARAMS = {
  user_id: 'uid-sintetico',
  school_id: 'EscolaSintetica',
  game_id: 'jogo1',
  discipline: 'Matemática',
  subarea: 'Geometria Plana',
  session_number: 3,
}

/** Para onde o navegador iria com `window.location.href = url`. */
const destino = url => new URL(url, BASE)

describe('caminhoDoJogoValido', () => {
  test.each([
    ['games/AbC123xyz'],
    ['games/AbC123xyz/'],
    ['games/maze-revolution/v2.1'],
    ['games/jogo_1'],
  ])('aceita %s', caminho => {
    expect(caminhoDoJogoValido(caminho)).toBe(true)
  })

  test.each([
    ['/outro.exemplo', 'barra inicial'],
    ['//outro.exemplo', 'duas barras'],
    ['\\outro.exemplo', 'barra invertida'],
    ['https://outro.exemplo', 'URL absoluta'],
    ['games', 'só o prefixo, sem jogo'],
    ['games/', 'prefixo com barra, sem jogo'],
    ['games/../admin', 'segmento ..'],
    ['games/./x', 'segmento .'],
    ['games/a b', 'espaço'],
    ['games/a?x=1', 'query embutida'],
    ['games/a#x', 'fragmento embutido'],
    ['outra-pasta/jogo', 'fora de games/'],
    ['', 'vazio'],
    [null, 'nulo'],
    [undefined, 'ausente'],
    [42, 'não é texto'],
  ])('recusa %j (%s)', caminho => {
    expect(caminhoDoJogoValido(caminho)).toBe(false)
  })
})

describe('urlDoJogo', () => {
  test('caminho válido: mesma origem, dentro de /games/, com os parâmetros do contrato', () => {
    const url = urlDoJogo('games/AbC123xyz', PARAMS)
    const d = destino(url)
    expect(d.origin).toBe('https://plataforma.exemplo.org')
    expect(d.pathname).toBe('/games/AbC123xyz/')
    expect(Object.fromEntries(d.searchParams)).toEqual({
      user_id: 'uid-sintetico',
      school_id: 'EscolaSintetica',
      game_id: 'jogo1',
      discipline: 'Matemática',
      subarea: 'Geometria Plana',
      session_number: '3',
    })
  })

  test('mantém a ordem e os nomes dos parâmetros (contrato com os bundles)', () => {
    const url = urlDoJogo('games/x', PARAMS)
    expect(url).toBe(
      '/games/x/?user_id=uid-sintetico&school_id=EscolaSintetica&game_id=jogo1' +
        '&discipline=Matem%C3%A1tica&subarea=Geometria+Plana&session_number=3'
    )
  })

  test('barra final no caminho gravado não vira barra dupla', () => {
    expect(urlDoJogo('games/x/', {})).toBe('/games/x/?')
  })

  test.each([['/outro.exemplo'], ['\\outro.exemplo'], ['//outro.exemplo'], [null]])(
    'caminho %j: devolve null, e quem chama não navega',
    caminho => {
      expect(urlDoJogo(caminho, PARAMS)).toBeNull()
    }
  )

  test('valor ausente vira texto vazio, não "undefined"', () => {
    const d = destino(urlDoJogo('games/x', { school_id: undefined, session_number: null }))
    expect(d.searchParams.get('school_id')).toBe('')
    expect(d.searchParams.get('session_number')).toBe('')
  })
})

// ADR 0009 do backend (#184 passo 4): o caminho versionado, com recuo.
describe('caminhoParaAbrir', () => {
  const VERSIONADO = 'games/jogo1/20250713153206'
  const APELIDO = 'games/jogo1'
  const sondaQueResponde = valor => {
    const chamadas = []
    const sonda = async url => {
      chamadas.push(url)
      return valor
    }
    return { sonda, chamadas }
  }

  test('versão publicada: abre o caminho versionado, e sonda a pasta dele', async () => {
    const { sonda, chamadas } = sondaQueResponde(true)
    expect(await caminhoParaAbrir({ caminho: VERSIONADO, path: APELIDO }, sonda)).toBe(VERSIONADO)
    expect(chamadas).toEqual(['/games/jogo1/20250713153206/'])
  })

  test('versão ainda não copiada (sonda diz não): recua para o apelido', async () => {
    const { sonda } = sondaQueResponde(false)
    expect(await caminhoParaAbrir({ caminho: VERSIONADO, path: APELIDO }, sonda)).toBe(APELIDO)
  })

  test('sonda que falha ou devolve coisa que não é true: recua', async () => {
    const falha = async () => {
      throw new Error('rede')
    }
    expect(await caminhoParaAbrir({ caminho: VERSIONADO, path: APELIDO }, falha)).toBe(APELIDO)
    const falhaSincrona = () => {
      throw new Error('sem fetch')
    }
    expect(await caminhoParaAbrir({ caminho: VERSIONADO, path: APELIDO }, falhaSincrona)).toBe(
      APELIDO
    )
    expect(await caminhoParaAbrir({ caminho: VERSIONADO, path: APELIDO }, async () => 'sim')).toBe(
      APELIDO
    )
  })

  test.each([
    [null, 'jogo sem versão publicada'],
    [undefined, 'backend antigo, sem o campo'],
    ['', 'vazio'],
  ])('caminho %j (%s): usa o apelido sem sondar', async caminho => {
    const { sonda, chamadas } = sondaQueResponde(true)
    expect(await caminhoParaAbrir({ caminho, path: APELIDO }, sonda)).toBe(APELIDO)
    expect(chamadas).toEqual([])
  })

  test.each([
    ['/games/jogo1/20250713153206', 'barra inicial'],
    ['//outro.exemplo/games/x', 'outro domínio'],
    ['https://outro.exemplo/games/x', 'URL absoluta'],
    ['games/jogo1/../../admin', 'ponto ponto'],
  ])('caminho inválido %j (%s) nunca é sondado nem aberto', async caminho => {
    const { sonda, chamadas } = sondaQueResponde(true)
    expect(await caminhoParaAbrir({ caminho, path: APELIDO }, sonda)).toBe(APELIDO)
    expect(chamadas).toEqual([])
  })

  test('caminho válido com path inválido: abre o caminho se publicado, senão nada', async () => {
    expect(await caminhoParaAbrir({ caminho: VERSIONADO, path: '/fora' }, async () => true)).toBe(
      VERSIONADO
    )
    expect(
      await caminhoParaAbrir({ caminho: VERSIONADO, path: '/fora' }, async () => false)
    ).toBeNull()
  })

  test('nenhum dos dois válido, ou jogo ausente: null (quem chama não navega)', async () => {
    const { sonda } = sondaQueResponde(true)
    expect(await caminhoParaAbrir({ caminho: null, path: '' }, sonda)).toBeNull()
    expect(await caminhoParaAbrir(null, sonda)).toBeNull()
    expect(await caminhoParaAbrir(undefined, sonda)).toBeNull()
  })

  test('caminho igual ao apelido não gasta sonda', async () => {
    const { sonda, chamadas } = sondaQueResponde(false)
    expect(await caminhoParaAbrir({ caminho: APELIDO, path: APELIDO }, sonda)).toBe(APELIDO)
    expect(chamadas).toEqual([])
  })

  test('a URL final do versionado mantém os parâmetros dos jogos', async () => {
    const caminho = await caminhoParaAbrir({ caminho: VERSIONADO, path: APELIDO }, async () => true)
    const u = destino(urlDoJogo(caminho, PARAMS))
    expect(u.pathname).toBe('/games/jogo1/20250713153206/')
    expect(Object.fromEntries(u.searchParams)).toEqual({ ...PARAMS, session_number: '3' })
  })
})

// Valores sintéticos.
const CONTEXTO = {
  user_id: 'uid-sintetico',
  school_id: 'Escola Sintética',
  game_id: 'jogoA',
  discipline: 'Matemática',
  subarea: 'Frações',
  session_number: 3,
}

describe('parametrosDoJogo (front #103)', () => {
  it('só os seis do contrato, na ordem do contrato', () => {
    expect(
      Object.keys(parametrosDoJogo({ ...CONTEXTO, game_path: 'games/jogoA', extra: 1 }))
    ).toEqual([...PARAMETROS_DO_JOGO])
    expect(PARAMETROS_DO_JOGO).toEqual([
      'user_id',
      'school_id',
      'game_id',
      'discipline',
      'subarea',
      'session_number',
    ])
  })
  it('ausente vira texto vazio; número vira texto', () => {
    expect(parametrosDoJogo({ session_number: 2 })).toEqual({
      user_id: '',
      school_id: '',
      game_id: '',
      discipline: '',
      subarea: '',
      session_number: '2',
    })
    expect(parametrosDoJogo(null).user_id).toBe('')
  })
})

describe('aberturaDoJogo (front #103)', () => {
  it('sem aquecimento: o jogo recebe só os seis parâmetros, sem game_path', () => {
    const a = aberturaDoJogo({
      caminho: 'games/jogoA',
      parametros: CONTEXTO,
      comAquecimento: false,
    })
    expect(a.para).toBe('jogo')
    const url = new URL(a.url, 'https://exemplo.org')
    expect(url.pathname).toBe('/games/jogoA/')
    expect([...url.searchParams.keys()]).toEqual([...PARAMETROS_DO_JOGO])
    expect(url.searchParams.has('game_path')).toBe(false)
    expect(url.searchParams.get('session_number')).toBe('3')
  })
  it('com aquecimento: /warmup recebe os seis e o game_path', () => {
    const a = aberturaDoJogo({ caminho: 'games/jogoA', parametros: CONTEXTO, comAquecimento: true })
    expect(a.para).toBe('aquecimento')
    const url = new URL(a.url, 'https://exemplo.org')
    expect(url.pathname).toBe('/warmup')
    expect(url.searchParams.get('game_path')).toBe('games/jogoA')
    expect(url.searchParams.get('subarea')).toBe('Frações')
  })
  it('caminho que não é jogo: url null, quem chama não navega', () => {
    expect(
      aberturaDoJogo({ caminho: '//outro.exemplo', parametros: CONTEXTO, comAquecimento: false })
    ).toEqual({ para: 'jogo', url: null })
  })
})

// front #204 (ADR 0016 do backend, passo 2): o user_id só sai da URL quando o
// manifesto da versão diz que o jogo não o lê.
describe('parametrosParaOJogo (#204)', () => {
  const seis = parametrosDoJogo(PARAMS)
  const cinco = PARAMETROS_DO_JOGO.filter(k => k !== 'user_id')

  test('manifesto sem user_id: omite só ele, os outros cinco ficam', () => {
    const r = parametrosParaOJogo(seis, ['school_id', 'game_id'])
    expect(Object.keys(r)).toEqual(cinco)
    expect(r.school_id).toBe('EscolaSintetica')
  })

  test('lista vazia também diz que o jogo não lê o user_id', () => {
    expect(Object.keys(parametrosParaOJogo(seis, []))).toEqual(cinco)
  })

  test('manifesto com user_id: os seis', () => {
    expect(parametrosParaOJogo(seis, ['user_id', 'game_id'])).toEqual(seis)
  })

  test.each([
    [null, 'sem manifesto'],
    [undefined, 'sem o campo'],
    ['user_id', 'texto em vez de lista'],
    [{ user_id: false }, 'objeto'],
    [['game_id', 7], 'item que não é texto'],
    [['game_id', 'token'], 'nome fora do contrato'],
  ])('%s (%s): os seis, como hoje', valor => {
    expect(parametrosParaOJogo(seis, valor)).toEqual(seis)
  })

  test('listaDeParametrosLidos só aceita nomes do contrato', () => {
    expect(listaDeParametrosLidos(['game_id'])).toEqual(['game_id'])
    expect(listaDeParametrosLidos(['userid'])).toBeNull()
  })

  test('aberturaDoJogo sem aquecimento: URL sem user_id quando o manifesto não pede', () => {
    const { url } = aberturaDoJogo({
      caminho: 'games/jogo1/20250713153206',
      parametros: PARAMS,
      comAquecimento: false,
      parametrosLidos: ['game_id', 'session_number'],
    })
    const q = destino(url).searchParams
    expect(q.has('user_id')).toBe(false)
    expect([...q.keys()]).toEqual(cinco)
  })

  test('aberturaDoJogo sem manifesto: os seis, como antes', () => {
    const { url } = aberturaDoJogo({
      caminho: 'games/jogo1',
      parametros: PARAMS,
      comAquecimento: false,
    })
    expect([...destino(url).searchParams.keys()]).toEqual([...PARAMETROS_DO_JOGO])
  })
})
