import { describe, it, expect } from 'vitest'
import { estadoDeAcesso } from './acessoRestrito'

describe('estadoDeAcesso', () => {
  it('carga sem erro: a tela mostra o conteúdo', () => {
    expect(estadoDeAcesso({})).toEqual({ tipo: 'ok' })
    expect(estadoDeAcesso()).toEqual({ tipo: 'ok' })
  })

  it('403 é falta de permissão, não erro', () => {
    expect(estadoDeAcesso({ erro: { status: 403, message: 'Acesso negado' } })).toEqual({
      tipo: 'sem-permissao',
    })
  })

  it('401 e 5xx continuam sendo erro, com a mensagem da API ou a padrão', () => {
    expect(estadoDeAcesso({ erro: { status: 401, message: 'Sessão expirada' } })).toEqual({
      tipo: 'erro',
      mensagem: 'Sessão expirada',
    })
    expect(estadoDeAcesso({ erro: { status: 502, message: '' } }, 'Falha no plano.')).toEqual({
      tipo: 'erro',
      mensagem: 'Falha no plano.',
    })
  })

  it('erro sem status (rede) é erro', () => {
    expect(estadoDeAcesso({ erro: { message: 'Failed to fetch' } }).tipo).toBe('erro')
  })
})
