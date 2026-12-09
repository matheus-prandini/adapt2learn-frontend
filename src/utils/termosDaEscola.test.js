import { describe, expect, it } from 'vitest'
import {
  dataBr,
  hojeLocal,
  mensagemDaAlteracao,
  ordemDasEscolas,
  podeAtivar,
  problemasDosTermos,
  quantasPendentes,
  rotuloDoAviso,
} from './termosDaEscola'

const escola = (nome, pendentes = [], estado = 'piloto') => ({ id: nome, nome, estado, pendentes })

describe('datas', () => {
  it('hojeLocal usa o dia local, com zero à esquerda', () => {
    expect(hojeLocal(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05')
  })
  it('dataBr sem Date (sem susto de fuso)', () => {
    expect(dataBr('2026-11-20')).toBe('20/11/2026')
    expect(dataBr(null)).toBe('—')
    expect(dataBr('20/11/2026')).toBe('—')
  })
})

describe('problemasDosTermos', () => {
  const ok = { versaoContrato: 'v1', assinadoEm: '2026-12-01', motivo: 'assinado' }
  it('formulário válido', () => {
    expect(problemasDosTermos(ok, '2026-12-09')).toEqual({})
    expect(problemasDosTermos({ ...ok, assinadoEm: '2026-12-09' }, '2026-12-09')).toEqual({})
  })
  it('cada campo', () => {
    expect(problemasDosTermos({ ...ok, versaoContrato: '  ' }, '2026-12-09')).toEqual({
      versaoContrato: 'Informe a versão do contrato.',
    })
    expect(problemasDosTermos({ ...ok, versaoContrato: 'x'.repeat(51) }, '2026-12-09')).toEqual({
      versaoContrato: 'Até 50 caracteres.',
    })
    expect(problemasDosTermos({ ...ok, assinadoEm: '' }, '2026-12-09')).toEqual({
      assinadoEm: 'Informe a data da assinatura.',
    })
    expect(problemasDosTermos({ ...ok, assinadoEm: '2026-12-10' }, '2026-12-09')).toEqual({
      assinadoEm: 'A data da assinatura não pode ser no futuro.',
    })
    expect(problemasDosTermos({ ...ok, motivo: ' ab ' }, '2026-12-09')).toEqual({
      motivo: 'De 3 a 500 caracteres.',
    })
  })
})

describe('lista', () => {
  it('pendentes primeiro, depois por nome sem acento', () => {
    const lista = [escola('Zeta'), escola('Árvore'), escola('Beta', ['aviso aos responsáveis'])]
    expect(ordemDasEscolas(lista).map(e => e.nome)).toEqual(['Beta', 'Árvore', 'Zeta'])
    expect(quantasPendentes(lista)).toBe(1)
    expect(ordemDasEscolas(null)).toEqual([])
  })
  it('só quem não está ativa pode ser ativada', () => {
    expect(podeAtivar(escola('a', [], 'piloto'))).toBe(true)
    expect(podeAtivar(escola('a', [], 'encerrada'))).toBe(true)
    expect(podeAtivar(escola('a', [], 'ativa'))).toBe(false)
  })
  it('rótulo do aviso', () => {
    expect(rotuloDoAviso(true)).toBe('Aviso aos responsáveis feito')
    expect(rotuloDoAviso(false)).toBe('Aviso aos responsáveis ainda não feito')
  })
})

describe('mensagemDaAlteracao', () => {
  it('409 mostra o texto do backend, que lista o que falta', () => {
    const detail =
      'Para ficar ativa, a escola precisa do registro de: contrato (versão e data de assinatura); aviso aos responsáveis'
    expect(mensagemDaAlteracao({ status: 409, detail, message: `prefixo ${detail}` })).toBe(detail)
  })
  it('outros status em português', () => {
    expect(mensagemDaAlteracao({ status: 422, detail: [{}] })).toMatch(/futuro/)
    expect(mensagemDaAlteracao({ status: 404 })).toMatch(/não existe mais/)
    expect(mensagemDaAlteracao({ status: 403 })).toMatch(/administrador da plataforma/)
    expect(mensagemDaAlteracao({ status: 500, message: 'Erro inesperado (500).' })).toBe(
      'Erro inesperado (500).'
    )
    expect(mensagemDaAlteracao({ status: 409, detail: '', message: 'm' })).toBe('m')
  })
})
