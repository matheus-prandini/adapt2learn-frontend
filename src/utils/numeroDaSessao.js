/**
 * O número da sessão vindo da query string, ou `null` quando ele não serve.
 *
 * Sessão começa em 1 no backend (`count + 1`). Antes, as páginas faziam
 * `Number(session_number)`: parâmetro ausente virava `0` e texto virava `NaN`,
 * que o `JSON.stringify` grava como `null`. A resposta do aluno ia para uma
 * sessão que não existe. Só aceita inteiro positivo escrito em dígitos ASCII.
 *
 * @param {string | null | undefined} bruto
 * @returns {number | null}
 */
export function numeroDaSessao(bruto) {
  const texto = String(bruto ?? '').trim()
  if (!/^[1-9][0-9]{0,8}$/.test(texto)) return null
  return Number(texto)
}
