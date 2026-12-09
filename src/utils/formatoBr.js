// Números e datas no formato brasileiro para as telas de admin (front #141):
// "72,5%" em vez de "72.5%", e 08/12/2026 em vez de 12/08/2026.

const PORCENTAGEM = new Intl.NumberFormat('pt-BR', {
  style: 'percent',
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
})
const DECIMAL = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 })

/**
 * Fração (0,725) como porcentagem com vírgula ("72,5%"). Vazio ou não número
 * vira "0,0%", como a tela fazia com `?? 0`.
 * @param {unknown} fracao
 */
export function porcentagemBr(fracao) {
  const n = typeof fracao === 'number' && Number.isFinite(fracao) ? fracao : 0
  return PORCENTAGEM.format(n).replace(/\s/g, '')
}

/**
 * Número com vírgula decimal e até duas casas; inteiro fica inteiro. O que
 * não é número passa como está, e vazio vira "—".
 * @param {unknown} v
 */
export function numeroBr(v) {
  if (typeof v === 'number' && Number.isFinite(v)) return DECIMAL.format(v)
  return v ?? '—'
}

/**
 * Data ISO ("2026-12-08" ou com hora) como "08/12/2026", ou "08/12" com
 * `curta`. Lê só a parte da data, sem fuso, para o dia não andar para trás.
 * O que não for data ISO passa sem mudança.
 * @param {unknown} iso
 * @param {{ curta?: boolean }} [opcoes]
 */
export function dataBr(iso, { curta = false } = {}) {
  if (typeof iso !== 'string') return iso
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso)
  if (!m) return iso
  const [, ano, mes, dia] = m
  return curta ? `${dia}/${mes}` : `${dia}/${mes}/${ano}`
}
