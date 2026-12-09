import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { LARGURA_DO_TOPO_COMPACTO, nomesDoTopo } from './topoDoApp'

describe('nomesDoTopo (#155)', () => {
  it('no celular mostra só o primeiro nome; o completo fica para o leitor de tela', () => {
    expect(nomesDoTopo('Ana Clara Souza')).toEqual({ completo: 'Ana Clara Souza', curto: 'Ana' })
  })

  it('apara espaço e junta espaço repetido', () => {
    expect(nomesDoTopo('  Bia   Teste  ')).toEqual({ completo: 'Bia Teste', curto: 'Bia' })
  })

  it('sem nome, usa o rótulo genérico de antes', () => {
    for (const vazio of [undefined, null, '', '   ', 3]) {
      expect(nomesDoTopo(vazio)).toEqual({ completo: 'Aluno(a)', curto: 'Aluno(a)' })
    }
  })

  it('primeiro nome muito longo é cortado com reticências, sem quebrar acento', () => {
    const { curto } = nomesDoTopo('Maximilianoteste Exemplo')
    expect([...curto]).toHaveLength(14)
    expect(curto.endsWith('…')).toBe(true)
    expect(nomesDoTopo('Joãozinhoteste').curto).toBe('Joãozinhoteste')
    expect(nomesDoTopo('Joãozinhotestes').curto).toBe('Joãozinhotest…')
  })
})

describe('a largura do topo compacto bate com o CSS', () => {
  it('global.css usa a mesma largura na media query do topo', () => {
    const css = readFileSync(new URL('../styles/global.css', import.meta.url), 'utf8')
    const bloco = css.match(/@media \(max-width: (\d+)px\) \{\s*\.a2l-userchip__curto/)
    expect(bloco, 'media query do .a2l-userchip__curto').not.toBeNull()
    expect(Number(bloco[1])).toBe(LARGURA_DO_TOPO_COMPACTO)
    expect(LARGURA_DO_TOPO_COMPACTO).toBe(420)
  })
})
