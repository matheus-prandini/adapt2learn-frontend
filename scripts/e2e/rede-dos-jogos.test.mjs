import { describe, expect, it } from 'vitest'
import {
  agregar,
  deveBloquear,
  ehProcurado,
  jogosPedidos,
  listaDoInput,
  origensDaHomologacao,
  pedidosPeloApelido,
  redigirLinha,
  TETO_DA_LINHA,
  registroDaRequisicao,
  relatorio,
} from './rede-dos-jogos.mjs'

const ORIGEM = 'https://homolog-sintetica.web.app'
const LISTA = [
  { id: 'AbcDef111', path: 'games/AbcDef111', caminho: 'games/AbcDef111/v2' },
  { id: 'AbcXyz222', path: 'games/AbcXyz222' },
  { id: 'Zzz999', path: 'games/Zzz999', caminho: null },
  { id: 'com-hifen', path: 'games/com-hifen' },
]

describe('jogosPedidos', () => {
  it('acha por id inteiro e por começo único, preferindo o caminho versionado', () => {
    const r = jogosPedidos(LISTA, ['AbcDef111', 'Zzz'])
    expect(r.achados).toEqual([
      { pedido: 'AbcDef111', id: 'AbcDef111', caminho: 'games/AbcDef111/v2' },
      { pedido: 'Zzz', id: 'Zzz999', caminho: 'games/Zzz999' },
    ])
    expect(r.faltando).toEqual([])
  })

  it('separa o que falta e o começo que casa com mais de um jogo', () => {
    const r = jogosPedidos(LISTA, ['Abc', 'Nada', 'com-hifen'])
    expect(r.ambiguos).toEqual(['Abc'])
    expect(r.faltando).toEqual(['Nada', 'com-hifen'])
    expect(r.achados).toEqual([])
  })

  it('lista que não é array não quebra', () => {
    expect(jogosPedidos({ items: [] }, ['x']).faltando).toEqual(['x'])
  })
})

describe('pedidosPeloApelido', () => {
  it('só id inteiro abre pelo apelido; começo de id continua faltando', () => {
    expect(pedidosPeloApelido(['AbcdefghijKLMNOP1234', 'Abcdef', 'com-hifen-0123456789'])).toEqual([
      {
        pelaLista: false,
        pedido: 'AbcdefghijKLMNOP1234',
        id: 'AbcdefghijKLMNOP1234',
        caminho: 'games/AbcdefghijKLMNOP1234',
      },
    ])
  })
})

describe('redigirLinha', () => {
  const casos = [
    ['openai: sk-proj-AbCdEf1234567890xyz', 'sk-proj-AbCdEf1234567890xyz'],
    ['Authorization: Bearer abc.def-123', 'abc.def-123'],
    ['token eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJ4In0.c2lnbmF0dXJh', 'eyJhbGciOiJIUzI1NiJ9'],
    ['firebase AIzaSyA1234567890abcdefghijKLMNOP', 'AIzaSyA1234567890abcdefghijKLMNOP'],
    ['{"apiKey":"valor-secreto-1"}', 'valor-secreto-1'],
    ["config api_key='valor-secreto-2'", 'valor-secreto-2'],
    ['secret=valor-secreto-3; ok', 'valor-secreto-3'],
    ['password: valor-secreto-4', 'valor-secreto-4'],
    ['senha=valor-secreto-5', 'valor-secreto-5'],
    ['x-access-token: valor-secreto-6', 'valor-secreto-6'],
    ['GET https://h/x?key=valor-secreto-7&b=2', 'valor-secreto-7'],
  ]
  for (const [linha, segredo] of casos) {
    it(`redige: ${linha.slice(0, 30)}`, () => {
      expect(redigirLinha(linha)).not.toContain(segredo)
    })
  }

  it('troca os valores da sessão e corta no teto', () => {
    expect(redigirLinha('uid uidcurto aqui', ['uidcurto'])).toBe('uid {param} aqui')
    expect(redigirLinha('a'.repeat(500))).toHaveLength(TETO_DA_LINHA)
  })

  it('mantém o texto comum legível', () => {
    expect(
      redigirLinha('Loading file from WebGL path: https://h/games/x/StreamingAssets/advisor.json')
    ).toBe('Loading file from WebGL path: https://h/games/x/StreamingAssets/advisor.json')
    expect(redigirLinha(null)).toBe('')
  })
})

describe('listaDoInput', () => {
  it('aceita vírgula, espaço e ponto e vírgula', () => {
    expect(listaDoInput(' a, b c;d ')).toEqual(['a', 'b', 'c', 'd'])
    expect(listaDoInput(undefined)).toEqual([])
  })
})

describe('deveBloquear', () => {
  it('deixa a API da própria homologação e o que não é API', () => {
    expect(deveBloquear(`${ORIGEM}/api/games`, ORIGEM)).toBe(false)
    expect(deveBloquear('https://cdn.exemplo.com/x.js', ORIGEM)).toBe(false)
  })

  it('bloqueia /api/ em outra origem e qualquer host da produção', () => {
    expect(deveBloquear('https://servico-abc.a.run.app/api/rankings', ORIGEM)).toBe(true)
    expect(deveBloquear('https://adapt2learn-api.web.app/qualquer', ORIGEM)).toBe(true)
  })

  it('deixa a API da homologação em outro host (a SPA chama o Cloud Run direto)', () => {
    const origens = [ORIGEM, 'https://api-homolog-xyz.a.run.app/api']
    expect(deveBloquear('https://api-homolog-xyz.a.run.app/api/me', origens)).toBe(false)
    expect(deveBloquear('https://outro-servico.a.run.app/api/logs', origens)).toBe(true)
    expect(
      registroDaRequisicao('https://api-homolog-xyz.a.run.app/api/me', 'GET', origens).via
    ).toBe('homologacao')
  })

  it('origensDaHomologacao descarta vazio e inválido', () => {
    expect(origensDaHomologacao([ORIGEM, '', 'lixo', undefined])).toEqual([ORIGEM])
    expect(origensDaHomologacao(ORIGEM)).toEqual([ORIGEM])
  })

  it('URL inválida não bloqueia nem quebra', () => {
    expect(deveBloquear('não é url', ORIGEM)).toBe(false)
  })
})

describe('registroDaRequisicao', () => {
  it('guarda método e caminho normalizado, sem query', () => {
    expect(registroDaRequisicao(`${ORIGEM}/api/rankings?user_id=u1`, 'post', ORIGEM)).toEqual({
      metodo: 'POST',
      caminho: '/api/rankings',
      via: 'homologacao',
    })
  })

  it('troca os valores da sessão por {param}, mesmo curtos', () => {
    const r = registroDaRequisicao(`${ORIGEM}/api/users/uidcurto/logs`, 'GET', ORIGEM, ['uidcurto'])
    expect(r.caminho).toBe('/api/users/{param}/logs')
  })

  it('marca como bloqueada a chamada fora da homologação', () => {
    expect(registroDaRequisicao('https://x.a.run.app/api/logs', 'POST', ORIGEM).via).toBe(
      'bloqueada'
    )
  })

  it('ignora o que não é API', () => {
    expect(registroDaRequisicao(`${ORIGEM}/games/x/Build/a.data`, 'GET', ORIGEM)).toBeNull()
    expect(registroDaRequisicao('lixo', 'GET', ORIGEM)).toBeNull()
  })
})

describe('agregar e relatorio', () => {
  const rotas = [['games'], ['rankings-nao']]
  const linhas = agregar(
    [
      { metodo: 'GET', caminho: '/api/games', via: 'homologacao', status: 200 },
      { metodo: 'GET', caminho: '/api/games', via: 'homologacao', status: 200 },
      { metodo: 'POST', caminho: '/api/rankings', via: 'homologacao', status: 404 },
      { metodo: 'POST', caminho: '/api/logs', via: 'bloqueada' },
    ],
    rotas
  )

  it('uma linha por método, caminho e via, com vezes, status e contrato', () => {
    expect(linhas).toEqual([
      {
        metodo: 'GET',
        caminho: '/api/games',
        via: 'homologacao',
        vezes: 2,
        status: ['200'],
        contrato: 'confere',
      },
      {
        metodo: 'POST',
        caminho: '/api/logs',
        via: 'bloqueada',
        vezes: 1,
        status: ['sem resposta'],
        contrato: 'fora',
      },
      {
        metodo: 'POST',
        caminho: '/api/rankings',
        via: 'homologacao',
        vezes: 1,
        status: ['404'],
        contrato: 'fora',
      },
    ])
  })

  it('o resumo diz quais procurados o jogo chamou', () => {
    const md = relatorio([
      { id: 'J1', segundos: 60, carregou: true, linhas },
      { id: 'J2', segundos: 60, carregou: false, linhas: [] },
    ])
    expect(md).toContain('**Chamou /api/logs, /api/rankings.**')
    expect(md).toContain('| POST | `/api/rankings` | homologacao | 1 | 404 | fora |')
    expect(md).toContain('Canvas do jogo **não apareceu**')
    expect(md).toContain('Nenhuma chamada à API.')
    expect(md).toContain('não prova')
  })

  it('ehProcurado pega o caminho e o que fica debaixo dele', () => {
    expect(ehProcurado('/api/users/{param}')).toBe(true)
    expect(ehProcurado('/api/logsx')).toBe(false)
    expect(ehProcurado('/api/games')).toBe(false)
  })
})
