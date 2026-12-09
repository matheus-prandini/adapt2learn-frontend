import { describe, expect, test } from 'vitest'
import { deveNavegarNaSpa } from './linkInterno'

const simples = { button: 0, defaultPrevented: false }

describe('deveNavegarNaSpa', () => {
  test('clique simples com o botão principal navega pela SPA', () => {
    expect(deveNavegarNaSpa(simples)).toBe(true)
    expect(deveNavegarNaSpa(simples, '_self')).toBe(true)
  })

  test('modificador fica com o navegador (aba nova, download…)', () => {
    for (const tecla of ['metaKey', 'altKey', 'ctrlKey', 'shiftKey']) {
      expect(deveNavegarNaSpa({ ...simples, [tecla]: true })).toBe(false)
    }
  })

  test('botão do meio ou direito, target de outra aba e evento já tratado', () => {
    expect(deveNavegarNaSpa({ ...simples, button: 1 })).toBe(false)
    expect(deveNavegarNaSpa({ ...simples, button: 2 })).toBe(false)
    expect(deveNavegarNaSpa(simples, '_blank')).toBe(false)
    expect(deveNavegarNaSpa({ ...simples, defaultPrevented: true })).toBe(false)
  })
})
