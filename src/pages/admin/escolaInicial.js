import { SCHOOLS } from '../../constants/schools'

/**
 * Escola que o painel abre selecionada. Professor abre na própria escola: o
 * backend só deixa professor listar alunos da escola dele (adapt2learn#83), e
 * abrir em outra mostraria um "acesso negado" logo na entrada. Admin (e
 * professor sem escola no perfil) mantém o padrão de antes.
 *
 * @param {{ role?: string, school_id?: string | null } | null | undefined} profile
 */
export function escolaInicial(profile) {
  if (profile?.role === 'teacher' && profile.school_id) return profile.school_id
  return SCHOOLS[1]
}
