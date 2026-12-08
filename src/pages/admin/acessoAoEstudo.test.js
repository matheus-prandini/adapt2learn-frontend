import { describe, it, expect } from 'vitest'
import { estadoDoPlanoDeControle } from './acessoAoEstudo'

describe('estadoDoPlanoDeControle', () => {
  it('carga sem erro: a aba mostra o plano de controle', () => {
    expect(estadoDoPlanoDeControle({})).toEqual({ tipo: 'ok' })
    expect(estadoDoPlanoDeControle()).toEqual({ tipo: 'ok' })
  })

  it('403 é falta de permissão, não erro', () => {
    expect(estadoDoPlanoDeControle({ erro: { status: 403, message: 'Acesso negado' } })).toEqual({
      tipo: 'sem-permissao',
    })
  })

  it('401 e 5xx continuam sendo erro, com a mensagem da API', () => {
    expect(estadoDoPlanoDeControle({ erro: { status: 401, message: 'Sessão expirada' } })).toEqual({
      tipo: 'erro',
      mensagem: 'Sessão expirada',
    })
    expect(estadoDoPlanoDeControle({ erro: { status: 502, message: '' } })).toEqual({
      tipo: 'erro',
      mensagem: 'Falha ao carregar o plano de controle.',
    })
  })

  it('erro sem status (rede) é erro', () => {
    expect(estadoDoPlanoDeControle({ erro: { message: 'Failed to fetch' } }).tipo).toBe('erro')
  })
})
