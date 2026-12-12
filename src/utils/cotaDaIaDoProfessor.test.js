import { describe, expect, it } from 'vitest'
import {
  RECURSO,
  TEXTO_DA_ORIGEM,
  ajusteDaEscola,
  campoDe,
  configDaPlataforma,
  desligaTudo,
  lerCota,
  mensagemDaCota,
  resumoDaEscola,
  veCotaDaEscola,
} from './cotaDaIaDoProfessor'
import { RECURSO as RECURSO_DA_IA } from './iaDoProfessor'
import { recursoLigado } from './recursos'

const comRecurso = extra => ({ recursos_ligados: [RECURSO], ...extra })

describe('cota de IA do professor (#221)', () => {
  it('o recurso é o mesmo da IA da mesa do professor', () => {
    expect(RECURSO).toBe(RECURSO_DA_IA)
  })

  it('lê o campo: inteiro de 0 a 1000; vazio é null', () => {
    expect(lerCota('')).toEqual({ ok: true, valor: null })
    expect(lerCota('  ')).toEqual({ ok: true, valor: null })
    expect(lerCota(' 20 ')).toEqual({ ok: true, valor: 20 })
    expect(lerCota('0')).toEqual({ ok: true, valor: 0 })
    expect(lerCota('1000')).toEqual({ ok: true, valor: 1000 })
    expect(lerCota('1001')).toEqual({ ok: false, erro: 'Use um valor de 0 até 1.000.' })
    expect(lerCota('2,5').ok).toBe(false)
    expect(lerCota('-1').ok).toBe(false)
    expect(lerCota('vinte').ok).toBe(false)
  })

  it('plataforma: campo obrigatório; 0 é aceito e pede confirmação', () => {
    expect(configDaPlataforma('')).toEqual({ ok: false, erro: 'Escreva a cota diária.' })
    expect(configDaPlataforma('25')).toEqual({ ok: true, config: { cota_diaria: 25 } })
    const zero = configDaPlataforma('0')
    expect(zero).toEqual({ ok: true, config: { cota_diaria: 0 } })
    expect(desligaTudo(zero.config)).toBe(true)
    expect(desligaTudo({ cota_diaria: 1 })).toBe(false)
    expect(desligaTudo(undefined)).toBe(false)
  })

  it('escola só aperta: acima do teto é erro antes do PUT; vazio volta à plataforma', () => {
    expect(ajusteDaEscola('', 30)).toEqual({ ok: true, ajuste: {} })
    expect(ajusteDaEscola('30', 30)).toEqual({ ok: true, ajuste: { cota_diaria: 30 } })
    expect(ajusteDaEscola('0', 30)).toEqual({ ok: true, ajuste: { cota_diaria: 0 } })
    expect(ajusteDaEscola('31', 30)).toEqual({
      ok: false,
      erro: 'A escola só pode apertar: o teto da plataforma é 30 pedidos por dia.',
    })
    expect(ajusteDaEscola('2', 1).erro).toContain('1 pedido por dia')
    // Sem teto lido, a API é quem confere.
    expect(ajusteDaEscola('500', undefined)).toEqual({ ok: true, ajuste: { cota_diaria: 500 } })
    expect(ajusteDaEscola('abc', 30).ok).toBe(false)
  })

  it('campo e resumo a partir da resposta', () => {
    expect(campoDe(20)).toBe('20')
    expect(campoDe(0)).toBe('0')
    expect(campoDe(undefined)).toBe('')
    expect(resumoDaEscola({ cota_diaria: 20, teto: { cota_diaria: 30 }, ajuste: {} })).toBe(
      'Vale hoje: 20 pedidos por professor por dia · teto da plataforma: 30 pedidos.'
    )
    expect(resumoDaEscola({ cota_diaria: 0, teto: { cota_diaria: 30 } })).toBe(
      'Hoje a IA está desligada para os professores da escola · teto da plataforma: 30 pedidos.'
    )
    expect(resumoDaEscola(null)).toBe('')
  })

  it('traduz as recusas: 422 do teto, 422 de validação, 403 e 409 com texto', () => {
    const teto = { status: 422, detail: { motivo: 'acima_do_teto', mensagem: 'x', teto: 30 } }
    expect(mensagemDaCota(teto, 'Falhou.')).toBe(
      'A escola só pode apertar: o teto da plataforma é 30 pedidos por dia.'
    )
    expect(mensagemDaCota({ status: 422, detail: { mensagem: 'Outra recusa' } }, 'Falhou.')).toBe(
      'Outra recusa'
    )
    expect(
      mensagemDaCota(
        { status: 422, detail: [{ loc: ['body', 'cota_diaria'], msg: 'too big' }] },
        'Falhou.'
      )
    ).toBe('Falhou. Use um número inteiro de 0 até 1.000.')
    expect(
      mensagemDaCota(
        { status: 403, detail: 'Só o administrador da escola ajusta a cota' },
        'Falhou.'
      )
    ).toBe('Só o administrador da escola ajusta a cota')
    expect(mensagemDaCota({ status: 403 }, 'Falhou.')).toBe(
      'Você não tem permissão para mudar esta cota.'
    )
    expect(mensagemDaCota({ status: 500 }, 'Falhou.')).toBe('Falhou.')
    expect(mensagemDaCota(null, 'Falhou.')).toBe('Falhou.')
  })

  it('quem vê a seção em Minha escola: recurso ligado e school_admin ou a marca', () => {
    expect(veCotaDaEscola(comRecurso({ role: 'school_admin' }), recursoLigado)).toBe(true)
    expect(
      veCotaDaEscola(comRecurso({ role: 'teacher', platform_admin: true }), recursoLigado)
    ).toBe(true)
    expect(veCotaDaEscola(comRecurso({ role: 'teacher' }), recursoLigado)).toBe(false)
    expect(veCotaDaEscola({ role: 'school_admin', recursos_ligados: [] }, recursoLigado)).toBe(
      false
    )
    expect(veCotaDaEscola(null, recursoLigado)).toBe(false)
  })

  it('o texto de cada origem do contrato existe', () => {
    for (const o of ['documento', 'piso', 'documento_invalido']) {
      expect(TEXTO_DA_ORIGEM[o]).toBeTruthy()
    }
  })
})
