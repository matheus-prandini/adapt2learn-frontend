import { describe, expect, it } from 'vitest'
import {
  CAMPOS_DA_ESCOLA,
  CAMPOS_DA_PLATAFORMA,
  ajusteDoFormulario,
  configDoFormulario,
  formularioDe,
  lerNumero,
  mensagemDoErro,
  recursosComIa,
  resumoDaModeracao,
  dicaDoCampo,
  veIaDaEscola,
} from './iaDosJogos'

// Config sintética no formato do contrato (ConfigIaDosJogos), com os padrões.
const config = () => ({
  limites: { por_minuto: 6, por_dia: 30, por_jogo_dia: null },
  entrada: { max_caracteres: 280, max_falas: 12, padroes: ['padrao-sintetico'] },
  saida: { max_tokens: 300 },
  agente: { max_tokens: 300, max_caracteres_instrucoes: 2000, max_caracteres_recusa: 200 },
  orcamento: { corta_em: 1 },
  moderacao: {
    limiar: null,
    categorias: null,
    padroes_de_aliciamento: { sintetico: ['frase a', 'frase b'] },
    classificador: { ligado: true, max_tokens: 60, prompt_versao: 'v1', tempo_limite_s: 10 },
  },
  prefixo: { versao: 'v1' },
  respostas: { recusa: 'Recusa sintética.', limite: 'Limite sintético.' },
})

describe('lerNumero', () => {
  const inteiro = { rotulo: 'x', min: 1, max: 120 }
  const fracao = { rotulo: 'y', min: 0, minExclusivo: true, max: 1, decimal: true }
  it('vazio é null; inteiro na faixa passa', () => {
    expect(lerNumero('  ', inteiro)).toEqual({ ok: true, valor: null })
    expect(lerNumero('120', inteiro)).toEqual({ ok: true, valor: 120 })
  })
  it('fora da faixa, fração em campo inteiro e texto recusam', () => {
    expect(lerNumero('121', inteiro)).toEqual({ ok: false, erro: 'Use um valor de 1 até 120.' })
    expect(lerNumero('0', inteiro).ok).toBe(false)
    expect(lerNumero('2,5', inteiro)).toEqual({ ok: false, erro: 'Use um número inteiro.' })
    expect(lerNumero('-3', inteiro).ok).toBe(false)
    expect(lerNumero('abc', inteiro).ok).toBe(false)
  })
  it('decimal aceita vírgula; o mínimo exclusivo recusa o 0', () => {
    expect(lerNumero('0,35', fracao)).toEqual({ ok: true, valor: 0.35 })
    expect(lerNumero('0', fracao)).toEqual({
      ok: false,
      erro: 'Use um valor maior que 0 e até 1.',
    })
  })
})

describe('config da plataforma', () => {
  it('formulário mostra os números, vírgula no decimal, vazio no null', () => {
    const form = formularioDe({ ...config(), orcamento: { corta_em: 0.8 } }, CAMPOS_DA_PLATAFORMA)
    expect(form['limites.por_minuto']).toBe('6')
    expect(form['limites.por_jogo_dia']).toBe('')
    expect(form['orcamento.corta_em']).toBe('0,8')
  })

  it('PUT leva a config inteira: o que a tela não edita vai como veio', () => {
    const lida = config()
    const form = { ...formularioDe(lida, CAMPOS_DA_PLATAFORMA), 'limites.por_dia': '20' }
    const r = configDoFormulario(lida, form)
    expect(r.ok).toBe(true)
    expect(r.config.limites).toEqual({ por_minuto: 6, por_dia: 20, por_jogo_dia: null })
    expect(r.config.moderacao.padroes_de_aliciamento).toEqual(lida.moderacao.padroes_de_aliciamento)
    expect(r.config.moderacao.classificador).toEqual(lida.moderacao.classificador)
    expect(r.config.respostas).toEqual(lida.respostas)
    expect(r.config.entrada.padroes).toEqual(['padrao-sintetico'])
  })

  it('obrigatório vazio e fora da faixa voltam como erro por campo, sem config', () => {
    const lida = config()
    const form = {
      ...formularioDe(lida, CAMPOS_DA_PLATAFORMA),
      'limites.por_minuto': '',
      'saida.max_tokens': '5000',
    }
    const r = configDoFormulario(lida, form)
    expect(r.ok).toBe(false)
    expect(Object.keys(r.erros).sort()).toEqual(['limites.por_minuto', 'saida.max_tokens'])
  })

  it('opcional vazio vira null (sem teto, limiar do provedor)', () => {
    const lida = { ...config(), limites: { ...config().limites, por_jogo_dia: 500 } }
    const form = { ...formularioDe(lida, CAMPOS_DA_PLATAFORMA), 'limites.por_jogo_dia': '' }
    expect(configDoFormulario(lida, form).config.limites.por_jogo_dia).toBeNull()
  })
})

describe('ajuste da escola', () => {
  it('só os números preenchidos; o resto do ajuste gravado continua', () => {
    const lido = { entrada: { padroes: ['extra'] }, limites: { por_dia: 20 } }
    const form = {
      ...formularioDe(lido, CAMPOS_DA_ESCOLA),
      'limites.por_minuto': '3',
      'moderacao.limiar': '0,4',
    }
    expect(ajusteDoFormulario(lido, form)).toEqual({
      ok: true,
      ajuste: {
        entrada: { padroes: ['extra'] },
        limites: { por_dia: 20, por_minuto: 3 },
        moderacao: { limiar: 0.4 },
      },
    })
  })

  it('apagar todos os números volta a valer o nível de cima ({})', () => {
    const lido = { limites: { por_dia: 20 } }
    const form = formularioDe({}, CAMPOS_DA_ESCOLA)
    expect(ajusteDoFormulario(lido, form)).toEqual({ ok: true, ajuste: {} })
  })

  it('campo fora da faixa do contrato volta como erro local', () => {
    const r = ajusteDoFormulario({}, { 'limites.por_minuto': '500' })
    expect(r).toEqual({ ok: false, erros: { 'limites.por_minuto': 'Use um valor de 1 até 120.' } })
  })
})

describe('mensagemDoErro', () => {
  it('422 do "só aperta": a lista com o rótulo da tela', () => {
    const erro = {
      status: 422,
      detail: {
        mensagem: 'O ajuste só pode apertar o que protege o aluno',
        acima_do_teto: [
          'limites.por_dia: 50 acima do teto 30',
          'moderacao.limiar: 0.6 acima do teto 0.5',
        ],
      },
    }
    expect(mensagemDoErro(erro, 'Não gravou.')).toBe(
      'O ajuste só pode apertar o que protege o aluno. Falas por aluno por dia: 50 acima do teto 30; ' +
        'Limiar da moderação (menor é mais estrito): 0,6 acima do teto 0,5.'
    )
  })

  it('422 de validação: campo e motivo', () => {
    const erro = {
      status: 422,
      detail: [{ loc: ['body', 'limites', 'por_dia'], msg: 'muito alto' }],
    }
    expect(mensagemDoErro(erro, 'Não gravou.')).toBe(
      'Não gravou. Falas por aluno por dia: muito alto'
    )
  })

  it('409 em texto passa; erro sem detalhe usa o padrão, nunca [object Object]', () => {
    expect(mensagemDoErro({ status: 409, detail: 'Escola com estudo vinculado' }, 'x')).toBe(
      'Escola com estudo vinculado'
    )
    expect(mensagemDoErro(new Error('rede'), 'Não gravou.')).toBe('Não gravou.')
    expect(mensagemDoErro({ detail: {} }, 'Não gravou.')).toBe('Não gravou.')
  })
})

describe('recursosComIa', () => {
  it('liga e desliga sem perder os outros recursos (o PATCH substitui o mapa)', () => {
    expect(recursosComIa({ outro_recurso: true }, true)).toEqual({
      outro_recurso: true,
      ia_nos_jogos: true,
    })
    expect(recursosComIa({ ia_nos_jogos: true, outro_recurso: false }, false)).toEqual({
      ia_nos_jogos: false,
      outro_recurso: false,
    })
    expect(recursosComIa(null, true)).toEqual({ ia_nos_jogos: true })
  })
})

describe('resumoDaModeracao', () => {
  it('conta frases, categorias e o classificador', () => {
    expect(resumoDaModeracao(config())).toBe(
      '2 frases de aliciamento em 1 motivo · todas as categorias do provedor barradas · classificador infantil ligado'
    )
  })
})

describe('Minha escola', () => {
  const ligado = nomes => (nome, fonte) => (fonte?.recursos_ligados ?? []).includes(nome) && nomes
  it('só com o recurso ligado e para a coordenação ou a plataforma', () => {
    const com = { recursos_ligados: ['ia_nos_jogos'] }
    expect(veIaDaEscola({ ...com, role: 'school_admin' }, ligado(true))).toBe(true)
    expect(veIaDaEscola({ ...com, role: 'teacher', platform_admin: true }, ligado(true))).toBe(true)
    expect(veIaDaEscola({ ...com, role: 'teacher' }, ligado(true))).toBe(false)
    expect(veIaDaEscola({ role: 'school_admin', recursos_ligados: [] }, ligado(true))).toBe(false)
  })
  it('dica mostra o que vale e o teto; null é "sem teto" ou "o do provedor"', () => {
    const r = {
      efetiva: { limites: { por_dia: 20, por_jogo_dia: null }, moderacao: { limiar: 0.5 } },
      teto: { limites: { por_dia: 30, por_jogo_dia: null }, moderacao: { limiar: null } },
    }
    expect(dicaDoCampo(r, 'limites.por_dia')).toBe(
      'Vale hoje: 20 · teto: 30. Vazio: vale o de cima.'
    )
    expect(dicaDoCampo(r, 'limites.por_jogo_dia')).toMatch(/^Vale hoje: sem teto · teto: sem teto/)
    expect(dicaDoCampo(r, 'moderacao.limiar')).toMatch(/^Vale hoje: 0,5 · teto: o do provedor/)
  })
})
