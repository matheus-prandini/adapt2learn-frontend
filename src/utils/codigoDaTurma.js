// Regras da tela "Minhas turmas" (front #34, adapt2learn#122), puras para
// teste sem DOM. O código da turma tem 6 dígitos e vale 30 dias; o aluno digita.

/**
 * Código em dois grupos de três, para ler em voz alta e projetar: "048 213".
 * O que não for um código válido vira travessão (a tela não inventa código).
 * @param {string | null | undefined} codigo
 */
export function codigoParaProjetar(codigo) {
  if (typeof codigo !== 'string' || !/^[0-9]{6}$/.test(codigo)) return '—'
  return `${codigo.slice(0, 3)} ${codigo.slice(3)}`
}

const DIA_MS = 24 * 60 * 60 * 1000

/**
 * Situação do código para a tela.
 * @param {string | null | undefined} codigo
 * @param {string | null | undefined} expiraEm ISO
 * @param {Date} [agora]
 * @returns {{ tipo: 'sem-codigo' | 'expirado' | 'vence-logo' | 'valido', texto: string }}
 */
export function situacaoDoCodigo(codigo, expiraEm, agora = new Date()) {
  if (typeof codigo !== 'string' || !/^[0-9]{6}$/.test(codigo)) {
    return { tipo: 'sem-codigo', texto: 'Sem código. Gere um código novo.' }
  }
  const fim = typeof expiraEm === 'string' ? Date.parse(expiraEm) : NaN
  if (Number.isNaN(fim)) return { tipo: 'valido', texto: 'Código ativo.' }
  const restante = fim - agora.getTime()
  const data = new Date(fim).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' })
  if (restante <= 0) return { tipo: 'expirado', texto: `Expirou em ${data}. Gere um código novo.` }
  if (restante <= 3 * DIA_MS) return { tipo: 'vence-logo', texto: `Vence logo: vale até ${data}.` }
  return { tipo: 'valido', texto: `Vale até ${data}.` }
}

/** Nome da turma que o backend aceita: de 1 a 80 caracteres, sem contar espaço nas pontas. */
export function nomeDeTurmaValido(nome) {
  const t = typeof nome === 'string' ? nome.trim() : ''
  return t.length >= 1 && t.length <= 80
}

/** Turmas ativas primeiro, depois por nome (pt-BR, números em ordem natural). */
export function ordemDasTurmas(turmas) {
  return [...turmas].sort(
    (a, b) =>
      Number(b.ativa) - Number(a.ativa) ||
      a.nome.localeCompare(b.nome, 'pt-BR', { numeric: true, sensitivity: 'base' })
  )
}
