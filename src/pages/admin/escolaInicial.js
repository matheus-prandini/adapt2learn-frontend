/**
 * Escola que o painel abre selecionada. Professor abre na própria escola: o
 * backend só deixa professor listar alunos da escola dele (adapt2learn#83), e
 * abrir em outra mostraria um "acesso negado" logo na entrada. Admin (e
 * professor sem escola no perfil) abre na primeira escola da lista que veio da
 * API (#33); enquanto a lista não chega, nenhuma ('').
 *
 * @param {{ role?: string, school_id?: string | null } | null | undefined} profile
 * @param {{ id: string }[]} [escolas] a lista de GET /schools, já normalizada
 */
export function escolaInicial(profile, escolas = []) {
  if (profile?.role === 'teacher' && profile.school_id) return profile.school_id
  return escolas[0]?.id ?? ''
}
