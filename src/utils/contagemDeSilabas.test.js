import { describe, expect, test } from 'vitest'
import {
  alternarPalavra,
  ehItemDaContagem,
  ehLinguaPortuguesa,
  leituraDaRecusa,
  mostraBotaoDaContagem,
  normalizarPalavras,
  resumoDaGravacao,
} from './contagemDeSilabas'

describe('ehLinguaPortuguesa', () => {
  test.each([
    'Língua Portuguesa',
    'lingua portuguesa',
    '  LÍNGUA   portuguesa ',
    'Português',
    'portugues',
  ])('%s conta', d => expect(ehLinguaPortuguesa(d)).toBe(true))
  test.each(['Matemática', 'Inglês', '', null, undefined, 3])('%s não conta', d =>
    expect(ehLinguaPortuguesa(d)).toBe(false)
  )
})

describe('mostraBotaoDaContagem', () => {
  const base = { recursoLigado: true, comEstudo: false, disciplina: 'Língua Portuguesa' }
  test('recurso ligado, sem estudo, Língua Portuguesa: aparece', () => {
    expect(mostraBotaoDaContagem(base)).toBe(true)
  })
  test('estudo desconhecido (null) não esconde: o 409 esconde depois', () => {
    expect(mostraBotaoDaContagem({ ...base, comEstudo: null })).toBe(true)
  })
  test('escola com estudo não vê o botão', () => {
    expect(mostraBotaoDaContagem({ ...base, comEstudo: true })).toBe(false)
  })
  test('recurso desligado não vê o botão', () => {
    expect(mostraBotaoDaContagem({ ...base, recursoLigado: false })).toBe(false)
  })
  test('outra disciplina não vê o botão', () => {
    expect(mostraBotaoDaContagem({ ...base, disciplina: 'Matemática' })).toBe(false)
  })
})

describe('leituraDaRecusa', () => {
  const erro = (status, detail) => ({ status, detail, message: 'x [object Object]' })
  test('404 recurso_desligado e 409 escola_com_estudo escondem', () => {
    expect(leituraDaRecusa(erro(404, { motivo: 'recurso_desligado', mensagem: 'm' })).tipo).toBe(
      'esconder'
    )
    expect(leituraDaRecusa(erro(409, { motivo: 'escola_com_estudo', mensagem: 'm' })).tipo).toBe(
      'esconder'
    )
  })
  test('422 palavra_fora_da_tabela mostra as recusadas e diz que nada foi gravado', () => {
    const r = leituraDaRecusa(
      erro(422, {
        motivo: 'palavra_fora_da_tabela',
        mensagem: 'Algumas palavras não estão na tabela de sílabas. Nada foi gravado.',
        recusadas: ['XPTO', '', 4, 'ZZZ'],
      })
    )
    expect(r.tipo).toBe('recusadas')
    expect(r.recusadas).toEqual(['XPTO', 'ZZZ'])
    expect(r.mensagem).toContain('Nada foi gravado')
    expect(r.mensagem).not.toMatch(/gravad[oa]s? com sucesso|itens? novos? gravados?/i)
  })
  test('422 sem mensagem do backend ainda diz que nada foi gravado', () => {
    const r = leituraDaRecusa(erro(422, { motivo: 'palavra_fora_da_tabela', recusadas: ['A'] }))
    expect(r.mensagem).toContain('Nada foi gravado')
  })
  test('422 outra_disciplina vira mensagem', () => {
    const r = leituraDaRecusa(erro(422, { motivo: 'outra_disciplina', mensagem: 'Só LP.' }))
    expect(r).toEqual({ tipo: 'mensagem', mensagem: 'Só LP.', recusadas: [] })
  })
  test('erro sem motivo (rede, 5xx, detail texto) vira mensagem genérica, nunca [object Object]', () => {
    for (const e of [erro(500, 'falhou'), new Error('rede'), null, erro(422, [{ loc: [] }])]) {
      const r = leituraDaRecusa(e)
      expect(r.tipo).toBe('mensagem')
      expect(r.mensagem).not.toContain('[object')
    }
  })
})

describe('normalizarPalavras', () => {
  test('só texto, sem repetição, teto inteiro', () => {
    expect(normalizarPalavras({ palavras: ['SAPATO', 'BOLA', 'SAPATO', '', 3], teto: 30 })).toEqual(
      {
        palavras: ['SAPATO', 'BOLA'],
        teto: 30,
      }
    )
  })
  test('resposta estranha: lista vazia e teto 30', () => {
    expect(normalizarPalavras(null)).toEqual({ palavras: [], teto: 30 })
    expect(normalizarPalavras({ palavras: 'x', teto: 0 })).toEqual({ palavras: [], teto: 30 })
  })
})

describe('alternarPalavra', () => {
  test('marca, desmarca e para no teto', () => {
    expect(alternarPalavra([], 'BOLA', 2)).toEqual(['BOLA'])
    expect(alternarPalavra(['BOLA'], 'BOLA', 2)).toEqual([])
    expect(alternarPalavra(['A', 'B'], 'C', 2)).toEqual(['A', 'B'])
  })
})

describe('resumoDaGravacao', () => {
  test('criadas e já existentes, no singular e no plural', () => {
    expect(resumoDaGravacao({ criadas: 2, ja_existiam: 1 })).toBe(
      '2 itens novos gravados; 1 palavra já tinha item neste documento.'
    )
    expect(resumoDaGravacao({ criadas: 1, ja_existiam: 0 })).toBe('1 item novo gravado.')
    expect(resumoDaGravacao({ criadas: 0, ja_existiam: 3 })).toBe(
      '3 palavras já tinham item neste documento.'
    )
    expect(resumoDaGravacao({})).toBe('Nenhum item novo.')
  })
})

describe('ehItemDaContagem', () => {
  test('só o item com a marca', () => {
    expect(ehItemDaContagem({ marca: 'contagem_metalinguistica' })).toBe(true)
    expect(ehItemDaContagem({ marca: null })).toBe(false)
    expect(ehItemDaContagem({})).toBe(false)
    expect(ehItemDaContagem(null)).toBe(false)
  })
})
