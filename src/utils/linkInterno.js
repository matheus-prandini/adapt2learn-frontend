// Regra do clique do LinkInterno (front #118), fora do componente para ser
// testada sem DOM. É a mesma que o <Link> do react-router segue: só navega
// pela SPA no clique simples, com o botão principal, sem modificador e sem
// abrir em outra aba. O resto fica com o navegador (Ctrl+clique abre aba nova,
// botão do meio etc.).

/**
 * @param {{ button?: number, defaultPrevented?: boolean, metaKey?: boolean,
 *   altKey?: boolean, ctrlKey?: boolean, shiftKey?: boolean }} evento
 * @param {string} [target]
 */
export function deveNavegarNaSpa(evento, target) {
  if (evento.defaultPrevented) return false
  if (evento.button !== 0) return false
  if (target && target !== '_self') return false
  return !(evento.metaKey || evento.altKey || evento.ctrlKey || evento.shiftKey)
}
