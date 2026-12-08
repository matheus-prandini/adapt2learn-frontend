// Quem abre a tela "Minha escola" (front #34): professores pendentes e convites.
// É quem o backend aceita em `ensure_aprovador_de_professor` (adapt2learn#121):
// o `school_admin` da escola, e o `admin`, que já via a aba Professores. Quem
// tem a marca `platform_admin` com papel de professor segue pela aba
// Professores do /admin. Esconder ou mostrar a tela não afrouxa nada: quem
// recusa é a API (403 para quem não aprova, ou para outra escola).

export const PAPEIS_DA_ESCOLA = Object.freeze(['school_admin', 'admin'])

/** @param {{ role?: string | null } | null | undefined} perfil */
export function podeGerirEscola(perfil) {
  return typeof perfil?.role === 'string' && PAPEIS_DA_ESCOLA.includes(perfil.role)
}
