/**
 * Props que deixam um Card clicável usável por teclado. Um `<div onClick>`
 * não recebe foco nem responde a Enter/Espaço, então quem navega por teclado
 * ou por acionador (tecnologia assistiva) não alcança a ação.
 *
 * Só preenche o que falta: `role`, `tabIndex` e `onKeyDown` passados por quem
 * chama são mantidos como estão.
 *
 * @param {{ onClick?: Function, role?: string, tabIndex?: number, onKeyDown?: Function }} props
 */
export function propsDeCardClicavel({ onClick, role, tabIndex, onKeyDown } = {}) {
  if (typeof onClick !== 'function') return {}
  return {
    role: role ?? 'button',
    tabIndex: tabIndex ?? 0,
    onKeyDown:
      onKeyDown ??
      (e => {
        // Tecla num elemento de dentro (campo, botão) não aciona o card.
        if (e.target !== e.currentTarget) return
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault() // Espaço rolaria a página
          onClick(e)
        }
      }),
  }
}
