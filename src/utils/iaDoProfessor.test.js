import { describe, expect, it } from 'vitest'
import {
  MAX_CONSULTAS,
  deveParar,
  iaLigada,
  mensagemDaIa,
  perguntaValida,
  recursoDesligado,
  resumoDaGeracao,
  textoDoSaldo,
} from './iaDoProfessor'

const geracao = extra => ({
  status: 'concluida',
  pedidas: 3,
  criadas: 3,
  descartes: { outra_dificuldade: 0, outra_habilidade: 0, alternativa_fora_do_tipo: 0 },
  ...extra,
})

describe('recurso', () => {
  it('só com ia_do_professor nos recursos ligados do /me', () => {
    expect(iaLigada({ recursos_ligados: ['ia_do_professor'] })).toBe(true)
    expect(iaLigada({ recursos_ligados: ['outro'] })).toBe(false)
    expect(iaLigada(null)).toBe(false)
  })

  it('404 recurso_desligado esconde; outro 404 não', () => {
    expect(recursoDesligado({ status: 404, detail: { motivo: 'recurso_desligado' } })).toBe(true)
    expect(recursoDesligado({ status: 404, detail: 'Document not found' })).toBe(false)
  })
})

describe('mensagemDaIa', () => {
  it('mostra a mensagem do backend quando ela vem no detail objeto', () => {
    const e = { status: 429, detail: { motivo: 'cota', mensagem: 'Você usou os 30 pedidos.' } }
    expect(mensagemDaIa(e)).toBe('Você usou os 30 pedidos.')
    const estudo = { status: 409, detail: { motivo: 'escola_com_estudo', mensagem: 'Com estudo.' } }
    expect(mensagemDaIa(estudo)).toBe('Com estudo.')
  })

  it('detail texto em 409/429/422/404 aparece; nunca "[object Object]"', () => {
    expect(mensagemDaIa({ status: 409, detail: 'Escola com estudo.' })).toBe('Escola com estudo.')
    expect(mensagemDaIa({ status: 422, detail: [{ loc: ['body'] }] })).not.toContain('[object')
  })

  it('5xx sem mensagem cai na tradução comum, sem detalhe técnico', () => {
    const m = mensagemDaIa({ status: 500, detail: 'Traceback xyz' })
    expect(m).not.toContain('Traceback')
    expect(mensagemDaIa({})).toBe('Não foi possível falar com a IA agora.')
  })
})

describe('polling', () => {
  it('para no fim da geração e no teto de consultas', () => {
    expect(deveParar({ status: 'gerando' }, 1)).toBe(false)
    for (const status of ['concluida', 'falhou', 'interrompida']) {
      expect(deveParar({ status }, 1)).toBe(true)
    }
    expect(deveParar({ status: 'gerando' }, MAX_CONSULTAS)).toBe(true)
  })
})

describe('textos', () => {
  it('saldo com plural e limites', () => {
    expect(textoDoSaldo(12, 30)).toBe('12 de 30 pedidos de IA hoje')
    expect(textoDoSaldo(0, 1)).toBe('0 de 1 pedido de IA hoje')
    expect(textoDoSaldo(40, 30)).toBe('30 de 30 pedidos de IA hoje')
    expect(textoDoSaldo(null, 30)).toBe('')
    expect(textoDoSaldo(1, 0)).toBe('')
  })

  it('resumo da geração conta descartes e diz que a cota voltou', () => {
    expect(resumoDaGeracao(geracao())).toBe('3 questões novas de 3 pedidas.')
    expect(
      resumoDaGeracao(
        geracao({
          criadas: 1,
          descartes: { outra_dificuldade: 1, outra_habilidade: 0, alternativa_fora_do_tipo: 1 },
        })
      )
    ).toBe(
      '1 questão nova de 3 pedidas; 2 descartadas por não baterem com a célula; o que faltou voltou para a sua cota.'
    )
    expect(resumoDaGeracao(geracao({ status: 'falhou' }))).toContain('voltaram para a sua cota')
    expect(resumoDaGeracao(geracao({ status: 'gerando' }))).toBe('Gerando questões…')
    expect(resumoDaGeracao(null)).toBe('')
  })

  it('pergunta de 3 a 500 caracteres', () => {
    expect(perguntaValida('oi')).toBe(false)
    expect(perguntaValida('  o que é?  ')).toBe(true)
    expect(perguntaValida('a'.repeat(501))).toBe(false)
  })
})
