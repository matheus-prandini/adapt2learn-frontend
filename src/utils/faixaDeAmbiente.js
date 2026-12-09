// Texto da faixa da homologação (front #154). Módulo à parte de
// utils/ambiente.js de propósito: só a faixa, que é lazy, o importa, e assim o
// formato de data fica fora do bundle do aluno.

const DATA_DE_BRASILIA = new Intl.DateTimeFormat('pt-BR', {
  timeZone: 'America/Sao_Paulo',
  day: '2-digit',
  month: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
})

/**
 * "09/12 13:17" no fuso de Brasília, ou '' quando a data não é válida.
 * @param {unknown} iso
 */
export function dataDoBuild(iso) {
  if (typeof iso !== 'string' || !iso) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  return DATA_DE_BRASILIA.format(d).replace(',', '')
}

/**
 * Texto da faixa. Versão ou data que faltem saem da frase, sem "undefined".
 * @param {{ versao?: unknown, buildEm?: unknown }} build
 */
export function textoDaFaixa({ versao, buildEm } = {}) {
  const partes = ['Homologação', 'dado sintético']
  if (typeof versao === 'string' && versao) partes.push(`versão ${versao}`)
  const data = dataDoBuild(buildEm)
  if (data) partes.push(data)
  return partes.join(' · ')
}
