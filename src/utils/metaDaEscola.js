// Meta semanal (front #53): a parte da equipe (painel da turma e ajuste da
// meta pela coordenação). Só a tela lazy "Minha turma" importa este módulo,
// para ele ficar fora do bundle do aluno.

export const META_MINIMA = 5
export const META_MAXIMA = 600

/**
 * Célula "meta da semana" do painel da turma. `abaixo` marca quem ainda não
 * chegou à meta; sem meta na escola, a coluna nem aparece (`null`).
 * @param {ReturnType<typeof normalizarProgresso>} progresso
 */
export function celulaDaMeta(progresso) {
  if (!progresso) return null
  const { minutosPraticados, metaMinutos, atingiu } = progresso
  return { texto: `${minutosPraticados} de ${metaMinutos} min`, abaixo: !atingiu }
}

/**
 * Valida o campo de minutos da coordenação. Vazio desliga (`null`). Aceita só
 * inteiro entre os limites do backend.
 * @param {string} texto
 * @returns {{ ok: true, minutos: number | null } | { ok: false, erro: string }}
 */
export function lerCampoDeMinutos(texto) {
  const t = String(texto ?? '').trim()
  if (t === '') return { ok: true, minutos: null }
  if (!/^\d+$/.test(t)) return { ok: false, erro: 'Use só números inteiros, em minutos.' }
  const n = Number(t)
  if (n < META_MINIMA || n > META_MAXIMA) {
    return { ok: false, erro: `A meta vai de ${META_MINIMA} a ${META_MAXIMA} minutos por semana.` }
  }
  return { ok: true, minutos: n }
}

/**
 * Quem pode mudar a meta: o school_admin da escola ou a marca platform_admin.
 * É o mesmo que o backend aceita no PUT; a tela só esconde o formulário.
 * @param {{ role?: unknown, platform_admin?: unknown } | null | undefined} perfil
 */
export function podeMudarMeta(perfil) {
  return perfil?.role === 'school_admin' || perfil?.platform_admin === true
}
