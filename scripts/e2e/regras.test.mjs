import { describe, expect, it, test } from 'vitest'
import {
  PARAMETROS_DO_JOGO,
  alternativaNumerica,
  alternativasNoJson,
  jogoParaOFluxo,
  problemasDaUrlDoJogo,
  motivoDoLoginQueFalhou,
  PREFIXO_DA_TURMA_DO_E2E,
  codigoDoRotulo,
  codigoErradoPara,
  nomeDaTurmaDoE2E,
  emailDoConviteDoE2E,
  ontemNoCampoDeData,
  jogosPermitidosPelaOferta,
  problemasDaListaPelaOferta,
  JOGO_DA_PARTIDA,
  problemasDaPartida,
  MESA_DA_SEMENTE,
  MARCA_DA_CORRECAO,
  enunciadoAlternado,
  bloomAlternado,
  motivoParaPularIa,
} from './regras.mjs'

const BASE = 'https://homologacao.exemplo.org'
const QUERY =
  'user_id=sint-aluno-1&school_id=escola-sintetica&game_id=AbC123&discipline=Matem%C3%A1tica&subarea=N%C3%BAmeros&session_number=2'

describe('problemasDaUrlDoJogo', () => {
  test('os seis parâmetros e o caminho certo: sem problema', () => {
    expect(problemasDaUrlDoJogo(`${BASE}/games/AbC123/20250713153206/?${QUERY}`, 'AbC123')).toEqual(
      []
    )
    expect(problemasDaUrlDoJogo(`${BASE}/games/AbC123/?${QUERY}`, 'AbC123')).toEqual([])
  })

  test('os nomes dos parâmetros são o contrato com os bundles', () => {
    expect(PARAMETROS_DO_JOGO).toEqual([
      'user_id',
      'school_id',
      'game_id',
      'discipline',
      'subarea',
      'session_number',
    ])
  })

  test.each(PARAMETROS_DO_JOGO)('falta %s: acusa', p => {
    const u = new URL(`${BASE}/games/AbC123/?${QUERY}`)
    u.searchParams.delete(p)
    expect(problemasDaUrlDoJogo(u.href, 'AbC123')).toContain(`parâmetro ${p} vazio ou ausente`)
  })

  test('parâmetro só com espaço conta como vazio', () => {
    const u = new URL(`${BASE}/games/AbC123/?${QUERY}`)
    u.searchParams.set('subarea', '  ')
    expect(problemasDaUrlDoJogo(u.href, 'AbC123')).toEqual(['parâmetro subarea vazio ou ausente'])
  })

  test('outro caminho ou outro jogo: acusa', () => {
    expect(problemasDaUrlDoJogo(`${BASE}/select?${QUERY}`, 'AbC123')).toContain(
      'o caminho não está em /games/<id do jogo>/'
    )
    expect(problemasDaUrlDoJogo(`${BASE}/games/AbC1234/?${QUERY}`, 'AbC123')).toContain(
      'o caminho não está em /games/<id do jogo>/'
    )
    expect(problemasDaUrlDoJogo(`${BASE}/games/Outro/?${QUERY}`, 'Outro')).toContain(
      'game_id da query não é o jogo escolhido'
    )
  })

  test('o problema nunca traz o valor do parâmetro (log público)', () => {
    const u = new URL(`${BASE}/games/X1/?${QUERY}`)
    const texto = problemasDaUrlDoJogo(u.href, 'AbC123').join(' ')
    expect(texto).not.toMatch(/sint-aluno-1|escola-sintetica/)
  })

  test('URL inválida', () => {
    expect(problemasDaUrlDoJogo('não é url', 'AbC123')).toEqual(['a URL do jogo não é válida'])
  })
})

describe('alternativaNumerica', () => {
  test.each([[12], [-3], [0.75], ['12'], ['-3'], ['2,5'], ['0.75'], [' 7 ']])('%j é', v => {
    expect(alternativaNumerica(v)).toBe(true)
  })
  test.each([['doze'], [''], [true], [null], [undefined], [NaN], ['1/2'], ['12a']])(
    '%j não é',
    v => {
      expect(alternativaNumerica(v)).toBe(false)
    }
  )
})

describe('alternativasNoJson', () => {
  test('acha em qualquer profundidade, nas duas grafias', () => {
    const json = {
      question: 'x',
      data: [{ alternatives: ['1', '2'] }, { inner: { alternativas: [3] } }],
    }
    expect(alternativasNoJson(json)).toEqual(['1', '2', 3])
  })
  test('sem alternativa: lista vazia', () => {
    expect(alternativasNoJson({ question: 'só enunciado' })).toEqual([])
    expect(alternativasNoJson(null)).toEqual([])
  })
})

describe('jogoParaOFluxo', () => {
  const LISTA = [
    {
      id: 'jogo-sintetico-homologacao',
      name: 'Jogo Sintético',
      path: 'games/jogo-sintetico-homologacao',
    },
    { id: 'AbC123', name: 'Jogo A', path: 'games/AbC123' },
    { id: 'Zz9', name: 'Jogo Z', path: 'games/Zz9' },
    { id: 'SemPath', name: 'Sem path' },
  ]
  test('pula o id com hífen, que a serveGame recusa', () => {
    expect(jogoParaOFluxo(LISTA)).toEqual({ id: 'AbC123', nome: 'Jogo A' })
  })
  test('o preferido, quando serve', () => {
    expect(jogoParaOFluxo(LISTA, 'Zz9')).toEqual({ id: 'Zz9', nome: 'Jogo Z' })
  })
  test('preferido que não existe ou não serve: null, sem cair em outro', () => {
    expect(jogoParaOFluxo(LISTA, 'NaoExiste')).toBeNull()
    expect(jogoParaOFluxo(LISTA, 'jogo-sintetico-homologacao')).toBeNull()
    expect(jogoParaOFluxo(LISTA, 'SemPath')).toBeNull()
  })
  test('lista torta: null', () => {
    expect(jogoParaOFluxo(null)).toBeNull()
    expect(jogoParaOFluxo([{ id: 'x' }])).toBeNull()
  })
})

describe('motivoDoLoginQueFalhou (front #110)', () => {
  // Valores sintéticos.
  const CONTA = { email: 'aluno1.sintetico@homologacao.example.com', senha: 'Senha-Sintetica-123' }

  test('papel e texto do alerta', () => {
    expect(motivoDoLoginQueFalhou('aluno', 'E-mail ou senha incorretos.', CONTA)).toBe(
      'login de aluno falhou: E-mail ou senha incorretos.'
    )
    expect(motivoDoLoginQueFalhou('professor', '  Muitas   tentativas.\n Tente depois. ')).toBe(
      'login de professor falhou: Muitas tentativas. Tente depois.'
    )
  })
  test('nunca repete o e-mail nem a senha da conta, nem nada com cara de e-mail', () => {
    const m = motivoDoLoginQueFalhou(
      'aluno',
      `Conta ${CONTA.email} com senha ${CONTA.senha}; outra@exemplo.org também`,
      CONTA
    )
    expect(m).not.toContain(CONTA.email)
    expect(m).not.toContain(CONTA.senha)
    expect(m).not.toContain('outra@exemplo.org')
    expect(m).not.toMatch(/@/)
  })
  test('papel fora da lista vira "conta"; alerta vazio ou não texto é dito', () => {
    expect(motivoDoLoginQueFalhou('admin', 'x')).toBe('login de conta falhou: x')
    expect(motivoDoLoginQueFalhou('aluno', '   ')).toBe('login de aluno falhou: (alerta sem texto)')
    expect(motivoDoLoginQueFalhou('aluno', null)).toBe('login de aluno falhou: (alerta sem texto)')
  })
  test('texto longo é cortado em 200 caracteres', () => {
    const m = motivoDoLoginQueFalhou('aluno', 'a'.repeat(500))
    expect(m.length).toBe('login de aluno falhou: '.length + 201)
    expect(m.endsWith('…')).toBe(true)
  })
})

describe('turma do E2E (front #129)', () => {
  test('nome com o id do run, ou com a hora quando roda na mão', () => {
    expect(nomeDaTurmaDoE2E('48195702633', '1')).toBe('E2E 48195702633-1')
    expect(nomeDaTurmaDoE2E(undefined, undefined, 1700000000000)).toBe('E2E local-1700000000000')
    expect(nomeDaTurmaDoE2E('abc; drop', '1', 5)).toBe('E2E local-5')
    expect(nomeDaTurmaDoE2E('48195702633', '1').startsWith(PREFIXO_DA_TURMA_DO_E2E)).toBe(true)
    expect(nomeDaTurmaDoE2E('9'.repeat(30), '9'.repeat(30)).length).toBeLessThanOrEqual(80)
  })

  test('o re-run do mesmo run cria uma turma com outro nome (#279)', () => {
    expect(nomeDaTurmaDoE2E('48195702633', '2')).not.toBe(nomeDaTurmaDoE2E('48195702633', '1'))
    // Sem o número da tentativa, a hora garante o nome único.
    expect(nomeDaTurmaDoE2E('48195702633', undefined, 7)).toBe('E2E local-7')
  })

  test('o código sai do rótulo acessível do cartão', () => {
    expect(codigoDoRotulo('Código 0 4 8 2 1 3')).toBe('048213')
    expect(codigoDoRotulo('Código 1 2 3')).toBeNull()
    expect(codigoDoRotulo(null)).toBeNull()
  })

  test('o código errado difere só no último dígito, e 9 vira 0', () => {
    expect(codigoErradoPara('048213')).toBe('048214')
    expect(codigoErradoPara('123459')).toBe('123450')
    expect(codigoErradoPara('048213')).not.toBe('048213')
    expect(() => codigoErradoPara('12')).toThrow()
  })
})

describe('oferta da escola (front #132)', () => {
  test('só restrita com lista de jogos restringe', () => {
    expect(jogosPermitidosPelaOferta({ restrita: true, jogos: ['AbC123'] })).toEqual(['AbC123'])
    expect(jogosPermitidosPelaOferta({ restrita: true, jogos: null })).toBeNull()
    expect(jogosPermitidosPelaOferta({ restrita: false, jogos: ['AbC123'] })).toBeNull()
    expect(jogosPermitidosPelaOferta(null)).toBeNull()
  })

  test('lista dentro da oferta não tem problema', () => {
    expect(problemasDaListaPelaOferta([{ id: 'AbC123' }], ['AbC123'])).toEqual([])
    expect(problemasDaListaPelaOferta([{ _id: 'AbC123' }], ['AbC123'])).toEqual([])
  })

  test('jogo fora da oferta e lista vazia são problemas', () => {
    expect(problemasDaListaPelaOferta([{ id: 'AbC123' }, { id: 'Fora9' }], ['AbC123'])).toEqual([
      'jogo fora da oferta na lista: Fora9',
    ])
    expect(problemasDaListaPelaOferta([], ['AbC123'])).toEqual(['a lista de jogos veio vazia'])
    expect(problemasDaListaPelaOferta([], null)).toEqual(['a lista de jogos veio vazia'])
    expect(problemasDaListaPelaOferta('nada', null)).toEqual(['a lista de jogos veio vazia'])
  })
})

describe('convite e escola em piloto do E2E', () => {
  test('o e-mail do convite é sintético e único por execução', () => {
    expect(emailDoConviteDoE2E('48195702633')).toBe(
      'convite.e2e.48195702633@homologacao.example.com'
    )
    expect(emailDoConviteDoE2E(undefined, 7)).toBe('convite.e2e.local-7@homologacao.example.com')
    expect(emailDoConviteDoE2E('a@b.com', 7)).toBe('convite.e2e.local-7@homologacao.example.com')
    expect(emailDoConviteDoE2E('1').endsWith('@homologacao.example.com')).toBe(true)
  })

  test('a data da assinatura é a de ontem, no formato do campo', () => {
    expect(ontemNoCampoDeData(Date.UTC(2026, 11, 9, 12))).toBe('2026-12-08')
    expect(ontemNoCampoDeData(Date.UTC(2027, 0, 1, 12))).toBe('2026-12-31')
  })
})

describe('partida no jogo de mentira (#202)', () => {
  const boa = () => ({
    estado: 'terminada',
    chamadas: [
      { metodo: 'GET', rota: '/api/word-challenges', status: '200' },
      { metodo: 'POST', rota: '/api/user_responses', status: '201' },
    ],
    alternativas: ['3', '5', '2,5'],
    marcouNaoNumerica: false,
  })

  it('partida inteira, tudo 2xx, alternativas numéricas: passa', () => {
    expect(problemasDaPartida(boa())).toEqual([])
  })

  it('chamada que não voltou 2xx ou nem voltou reprova, com método, rota e status', () => {
    const r = problemasDaPartida({
      ...boa(),
      chamadas: [
        { metodo: 'post', rota: '/api/events/game', status: '404' },
        { metodo: 'GET', rota: '/api/examples', status: 'erro' },
        { metodo: 'GET', rota: '/api/x', status: '302' },
      ],
    })
    expect(r).toEqual([
      'POST /api/events/game voltou 404',
      'GET /api/examples voltou erro',
      'GET /api/x voltou 302',
    ])
  })

  it('alternativa com texto reprova, pela leitura ou pela marca da página', () => {
    expect(problemasDaPartida({ ...boa(), alternativas: ['3', 'três'] })).toEqual([
      'alternativa não numérica na partida (1)',
    ])
    expect(problemasDaPartida({ ...boa(), marcouNaoNumerica: true })).toEqual([
      'alternativa não numérica na partida (1)',
    ])
  })

  it('não terminou, falhou, sem chamada ou sem alternativa reprova', () => {
    expect(problemasDaPartida({ ...boa(), estado: 'jogando' })).toEqual([
      'a partida não terminou no prazo (estado: jogando)',
    ])
    expect(problemasDaPartida({ ...boa(), estado: 'falhou' })).toEqual([
      'a partida terminou em falha',
    ])
    expect(problemasDaPartida({ ...boa(), estado: null })[0]).toMatch(/sem estado/)
    expect(problemasDaPartida({ ...boa(), chamadas: [] })).toEqual([
      'o jogo não fez nenhuma chamada à API',
    ])
    expect(problemasDaPartida({ ...boa(), alternativas: [] })).toEqual([
      'o jogo não mostrou nenhuma alternativa',
    ])
  })

  it('o jogo da partida tem id que a serveGame aceita', () => {
    expect(
      jogoParaOFluxo([{ id: JOGO_DA_PARTIDA, name: 'J', path: 'p' }], JOGO_DA_PARTIDA)
    ).toEqual({ id: JOGO_DA_PARTIDA, nome: 'J' })
  })
})

describe('mesa do professor (front #225)', () => {
  it('alterna a marca da correção no enunciado, sem acumular', () => {
    const base = 'Qual é o maior: 305 ou 350?'
    const um = enunciadoAlternado(base)
    expect(um).toBe(`${base}${MARCA_DA_CORRECAO}`)
    expect(enunciadoAlternado(um)).toBe(base)
    expect(enunciadoAlternado(`${um}  `)).toBe(base)
    expect(enunciadoAlternado(enunciadoAlternado(um))).toBe(um)
  })

  it('alterna o Bloom entre dois valores válidos', () => {
    expect(bloomAlternado('apply')).toBe('understand')
    expect(bloomAlternado('remember')).toBe('apply')
    expect(bloomAlternado('')).toBe('apply')
  })

  test.each([
    [502, undefined, /IA externa/],
    [503, { detail: { motivo: 'ia_indisponivel' } }, /IA externa/],
    [504, undefined, /IA externa/],
    [429, { detail: { motivo: 'cota' } }, /cota/],
    [409, { detail: { motivo: 'orcamento_esgotado' } }, /orçamento/],
  ])('pula com motivo: HTTP %i', (status, corpo, motivo) => {
    expect(motivoParaPularIa(status, corpo)).toMatch(motivo)
  })

  test.each([
    [200, {}],
    [404, { detail: { motivo: 'recurso_desligado' } }],
    [409, { detail: { motivo: 'sem_texto' } }],
    [403, undefined],
    [500, undefined],
  ])('não pula: HTTP %i segue ou falha', (status, corpo) => {
    expect(motivoParaPularIa(status, corpo)).toBeNull()
  })

  it('a mesa da semente aponta para a turma e o documento do backend', () => {
    expect(MESA_DA_SEMENTE.documentoId).toBe('sint-documento-mesa')
    expect(MESA_DA_SEMENTE.buracos).toBe(5)
  })
})
