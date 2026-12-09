import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

/*
 * #159: no alto contraste do Windows (forced-colors: active) o navegador apaga
 * box-shadow e força a cor da borda. Uma regra de foco que tira o outline e
 * marca o foco só com sombra e borda deixa o campo sem foco visível ali.
 * Toda regra assim precisa de contrapartida com outline no bloco de cores
 * forçadas.
 */
const css = readFileSync(new URL('./global.css', import.meta.url), 'utf8')

/** Regras de nível de topo (seletor + corpo), fora de qualquer @media. */
function regrasDeTopo(texto) {
  const regras = []
  let profundidade = 0
  let inicio = 0
  let seletor = ''
  for (let i = 0; i < texto.length; i++) {
    const c = texto[i]
    if (c === '{') {
      if (profundidade === 0) seletor = texto.slice(inicio, i).trim()
      if (profundidade === 0) inicio = i + 1
      profundidade++
    } else if (c === '}') {
      profundidade--
      if (profundidade === 0) {
        regras.push({ seletor, corpo: texto.slice(inicio, i) })
        inicio = i + 1
      }
    }
  }
  return regras
}

const semComentarios = css.replace(/\/\*[\s\S]*?\*\//g, '')
const regras = regrasDeTopo(semComentarios)

function blocoDeCoresForcadas() {
  const bloco = regras.find(r => /^@media\s*\(\s*forced-colors:\s*active\s*\)$/.test(r.seletor))
  return bloco ? regrasDeTopo(bloco.corpo) : []
}

const seletoresDe = regra => regra.seletor.split(',').map(s => s.trim())

describe('foco visível no alto contraste do Windows (#159)', () => {
  const tiramContorno = regras.filter(
    r => !r.seletor.startsWith('@') && /outline:\s*(none|0)\b/.test(r.corpo)
  )
  const comContorno = blocoDeCoresForcadas().filter(r =>
    /outline:\s*\d+px\s+solid\s+Highlight/.test(r.corpo)
  )
  const cobertos = new Set(comContorno.flatMap(seletoresDe))

  it('há um bloco @media (forced-colors: active) com contorno Highlight', () => {
    expect(comContorno.length).toBeGreaterThan(0)
  })

  it('a regra de foco do campo de texto tira o contorno (é o caso que o bloco cobre)', () => {
    expect(tiramContorno.flatMap(seletoresDe)).toContain('.a2l-input:focus')
  })

  it('toda regra que tira o contorno tem contrapartida no bloco de cores forçadas', () => {
    const descobertos = tiramContorno.flatMap(seletoresDe).filter(s => !cobertos.has(s))
    expect(descobertos).toEqual([])
  })

  it('o seletor pesquisável com foco também ganha contorno (ele zera a sombra do react-select)', () => {
    expect(cobertos.has('.a2l-select__control--is-focused')).toBe(true)
  })
})
