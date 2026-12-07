import { caminhoDoJogoValido, urlDoJogo } from './urlDoJogo'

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
    ['/outro.exemplo', 'barra inicial vira URL relativa ao protocolo'],
    ['//outro.exemplo', 'idem, com duas barras'],
    ['\\outro.exemplo', 'o navegador trata barra invertida como barra'],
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
