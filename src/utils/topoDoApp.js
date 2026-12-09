// Topo do app no celular (front #155, atrito AL10): até esta largura, o topo
// mostra só o primeiro nome, sem o papel, e nunca quebra linha. O nome
// completo segue no rótulo acessível. A largura é a do @media em
// styles/global.css (há teste que confere).

export const LARGURA_DO_TOPO_COMPACTO = 420

/** Teto do primeiro nome no topo compacto; o resto vira reticências. */
const MAXIMO_DO_CURTO = 14

/**
 * @param {string | null | undefined} nome
 * @returns {{ completo: string, curto: string }}
 */
export function nomesDoTopo(nome) {
  const completo = typeof nome === 'string' && nome.trim() ? nome.trim().replace(/\s+/g, ' ') : ''
  if (!completo) return { completo: 'Aluno(a)', curto: 'Aluno(a)' }
  const primeiro = completo.split(' ')[0]
  const curto =
    [...primeiro].length > MAXIMO_DO_CURTO
      ? `${[...primeiro].slice(0, MAXIMO_DO_CURTO - 1).join('')}…`
      : primeiro
  return { completo, curto }
}
