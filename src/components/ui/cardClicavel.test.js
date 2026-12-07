import { propsDeCardClicavel } from './cardClicavel'

/** Evento de teclado mínimo, sem DOM. */
function tecla(key, { noProprioCard = true } = {}) {
  const card = {}
  return {
    key,
    currentTarget: card,
    target: noProprioCard ? card : {},
    defaultPrevented: false,
    preventDefault() {
      this.defaultPrevented = true
    },
  }
}

describe('propsDeCardClicavel', () => {
  test('sem onClick não acrescenta nada (card estático continua sem foco)', () => {
    expect(propsDeCardClicavel({})).toEqual({})
    expect(propsDeCardClicavel()).toEqual({})
    expect(propsDeCardClicavel({ onClick: 'não é função' })).toEqual({})
  })

  test('com onClick: vira botão focável', () => {
    const p = propsDeCardClicavel({ onClick: () => {} })
    expect(p.role).toBe('button')
    expect(p.tabIndex).toBe(0)
    expect(typeof p.onKeyDown).toBe('function')
  })

  test.each([['Enter'], [' ']])('tecla %j aciona o onClick e evita a rolagem', key => {
    const onClick = vi.fn()
    const e = tecla(key)
    propsDeCardClicavel({ onClick }).onKeyDown(e)
    expect(onClick).toHaveBeenCalledTimes(1)
    expect(onClick).toHaveBeenCalledWith(e)
    expect(e.defaultPrevented).toBe(true)
  })

  test.each([['Tab'], ['Escape'], ['a'], ['ArrowDown']])('tecla %j não aciona', key => {
    const onClick = vi.fn()
    const e = tecla(key)
    propsDeCardClicavel({ onClick }).onKeyDown(e)
    expect(onClick).not.toHaveBeenCalled()
    expect(e.defaultPrevented).toBe(false)
  })

  test('Enter num elemento de dentro do card não aciona o card', () => {
    const onClick = vi.fn()
    const e = tecla('Enter', { noProprioCard: false })
    propsDeCardClicavel({ onClick }).onKeyDown(e)
    expect(onClick).not.toHaveBeenCalled()
    expect(e.defaultPrevented).toBe(false)
  })

  test('mantém role, tabIndex e onKeyDown de quem chama (sem acionar duas vezes)', () => {
    const onClick = vi.fn()
    const proprio = vi.fn()
    const p = propsDeCardClicavel({ onClick, role: 'tab', tabIndex: -1, onKeyDown: proprio })
    expect(p.role).toBe('tab')
    expect(p.tabIndex).toBe(-1)
    p.onKeyDown(tecla('Enter'))
    expect(proprio).toHaveBeenCalledTimes(1)
    expect(onClick).not.toHaveBeenCalled()
  })

  test('tabIndex 0 explícito é mantido (não é tratado como ausente)', () => {
    expect(propsDeCardClicavel({ onClick: () => {}, tabIndex: 0 }).tabIndex).toBe(0)
  })
})
