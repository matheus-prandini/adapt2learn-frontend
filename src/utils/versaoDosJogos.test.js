import { describe, expect, it } from 'vitest'
import {
  FRASE_DO_ESTUDO_NAS_VERSOES,
  escolhaParaGravar,
  fraseDaEscolha,
  mensagemDaVersao,
  mudouOJogo,
  normalizarJogosDaEscola,
  opcoesDeVersao,
  problemaDaEscolha,
  rotuloDaVersao,
} from './versaoDosJogos'

const V1 = '20260301090000'
const V2 = '20260415120000'

const bruta = {
  com_estudo: false,
  jogos: [
    {
      game_id: 'jogoB',
      nome: 'Labirinto',
      ativo: true,
      versao: null,
      versao_padrao: V1,
      versoes: [
        { versao: V1, publicada_em: '2026-03-01T12:00:00Z' },
        { versao: V2, publicada_em: null },
        { versao: V2 },
        { versao: 'abc' },
      ],
    },
    { game_id: 'jogoA', nome: 'Aritmética', ativo: false, versao: V1, versoes: [] },
    { nome: 'sem id', versoes: [] },
  ],
}

describe('rotuloDaVersao', () => {
  it('com data de publicação: data e hora de Brasília', () => {
    expect(rotuloDaVersao(V1, '2026-03-01T12:00:00Z')).toBe('Versão de 01/03/2026 09:00')
  })

  it('sem data (ou data inválida): a data do número da versão', () => {
    expect(rotuloDaVersao(V2)).toBe('Versão de 15/04/2026')
    expect(rotuloDaVersao(V2, 'ontem')).toBe('Versão de 15/04/2026')
  })

  it('versão fora do formato aparece como veio', () => {
    expect(rotuloDaVersao('v3')).toBe('Versão v3')
  })
})

describe('normalizarJogosDaEscola', () => {
  const { comEstudo, jogos } = normalizarJogosDaEscola(bruta)

  it('ordena por nome (pt-BR), descarta jogo sem id e lê o estudo', () => {
    expect(comEstudo).toBe(false)
    expect(jogos.map(j => j.gameId)).toEqual(['jogoA', 'jogoB'])
    expect(normalizarJogosDaEscola({ com_estudo: true }).comEstudo).toBe(true)
  })

  it('versões da mais nova para a mais velha, sem repetir e sem formato inválido', () => {
    expect(jogos[1].versoes).toEqual([
      { versao: V2, publicadaEm: null },
      { versao: V1, publicadaEm: '2026-03-01T12:00:00Z' },
    ])
  })

  it('ativo só é falso quando vem falso; sem nome, usa o id', () => {
    expect(jogos[0].ativo).toBe(false)
    expect(normalizarJogosDaEscola({ jogos: [{ game_id: 'x' }] }).jogos[0]).toMatchObject({
      nome: 'x',
      ativo: true,
      versao: null,
      versaoPadrao: null,
      versoes: [],
    })
  })

  it('resposta vazia ou estranha não derruba', () => {
    for (const r of [null, undefined, {}, { jogos: 'x' }]) {
      expect(normalizarJogosDaEscola(r)).toEqual({ comEstudo: false, jogos: [] })
    }
  })
})

describe('opcoesDeVersao', () => {
  const { jogos } = normalizarJogosDaEscola(bruta)

  it('padrão primeiro (com a versão padrão), depois as publicadas', () => {
    expect(opcoesDeVersao(jogos[1])).toEqual([
      { valor: '', rotulo: 'Padrão da plataforma (versão de 01/03/2026)' },
      { valor: V2, rotulo: 'Versão de 15/04/2026' },
      { valor: V1, rotulo: 'Versão de 01/03/2026 09:00' },
    ])
  })

  it('a escolhida que sumiu da lista continua como opção', () => {
    expect(opcoesDeVersao(jogos[0])).toEqual([
      { valor: '', rotulo: 'Padrão da plataforma' },
      { valor: V1, rotulo: 'Versão de 01/03/2026' },
    ])
  })
})

describe('escolhaParaGravar e mudouOJogo', () => {
  it('sempre as duas chaves; vazio e fora do formato viram null', () => {
    expect(escolhaParaGravar({ versao: '', ativo: true })).toEqual({ versao: null, ativo: true })
    expect(escolhaParaGravar({ versao: 'x', ativo: 1 })).toEqual({ versao: null, ativo: false })
    expect(escolhaParaGravar({ versao: V1, ativo: true })).toEqual({ versao: V1, ativo: true })
  })

  it('compara versão e ativo, com vazio igual a null', () => {
    const gravado = { versao: null, ativo: true }
    expect(mudouOJogo(gravado, { versao: '', ativo: true })).toBe(false)
    expect(mudouOJogo(gravado, { versao: V1, ativo: true })).toBe(true)
    expect(mudouOJogo(gravado, { versao: null, ativo: false })).toBe(true)
  })
})

describe('problemaDaEscolha', () => {
  const jogos = [
    { gameId: 'a', ativo: true },
    { gameId: 'b', ativo: false },
  ]

  it('recusa desligar o único jogo ativo', () => {
    expect(problemaDaEscolha(jogos, 'a', { ativo: false })).toMatch(/único jogo ativo/)
  })

  it('deixa desligar quando há outro ativo, e ligar sempre', () => {
    expect(
      problemaDaEscolha([...jogos, { gameId: 'c', ativo: true }], 'a', { ativo: false })
    ).toBeNull()
    expect(problemaDaEscolha(jogos, 'b', { ativo: true })).toBeNull()
  })
})

describe('fraseDaEscolha', () => {
  const { jogos } = normalizarJogosDaEscola(bruta)

  it('versão escolhida, padrão e desligar', () => {
    expect(fraseDaEscolha(jogos[1], { versao: V1, ativo: true })).toBe(
      'Os alunos da escola vão abrir Labirinto na versão de 01/03/2026 09:00.'
    )
    expect(fraseDaEscolha(jogos[1], { versao: null, ativo: true })).toBe(
      'Os alunos da escola vão abrir Labirinto na versão padrão da plataforma.'
    )
    expect(fraseDaEscolha(jogos[1], { versao: V1, ativo: false })).toBe(
      'Labirinto deixa de aparecer para os alunos da escola.'
    )
  })

  it('ligar um jogo desligado diz que ele volta a aparecer', () => {
    expect(fraseDaEscolha(jogos[0], { versao: null, ativo: true })).toBe(
      'Os alunos da escola vão abrir Aritmética na versão padrão da plataforma. O jogo volta a aparecer para eles.'
    )
  })
})

describe('mensagemDaVersao', () => {
  it('409 de estudo e de cadastro inválido', () => {
    expect(mensagemDaVersao({ status: 409, detail: 'Escola com estudo vinculado: …' })).toBe(
      FRASE_DO_ESTUDO_NAS_VERSOES
    )
    expect(mensagemDaVersao({ status: 409, detail: 'Cadastro da escola inválido: …' })).toMatch(
      /cadastro da escola/
    )
  })

  it('403, 404, 422, 5xx e o resto', () => {
    expect(mensagemDaVersao({ status: 403 })).toMatch(/equipe da escola/)
    expect(mensagemDaVersao({ status: 404 })).toMatch(/catálogo/)
    expect(mensagemDaVersao({ status: 422 })).toMatch(/não está publicada/)
    expect(mensagemDaVersao({ status: 503 })).toMatch(/Tente de novo/)
    expect(mensagemDaVersao({ message: 'falhou' })).toBe('falhou')
    expect(mensagemDaVersao(null)).toBe('Não foi possível gravar a versão do jogo.')
  })
})
