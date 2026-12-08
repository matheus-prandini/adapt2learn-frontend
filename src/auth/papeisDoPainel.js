// Quem abre a tela "Minha turma" (front #52, adapt2learn#150). É a mesma
// equipe que o backend aceita em `GET /classes/{class_id}/painel`
// (`PAPEIS_DE_EQUIPE` em app/api/deps.py): professor, school_admin e admin.
// Esconder ou mostrar a tela não afrouxa nada: quem recusa é a API, que dá
// 403 ao professor de outra turma e ao school_admin de outra escola.

export const PAPEIS_DO_PAINEL = Object.freeze(['teacher', 'school_admin', 'admin'])

/** @param {string | undefined | null} papel */
export function podeVerPainelDaTurma(papel) {
  return typeof papel === 'string' && PAPEIS_DO_PAINEL.includes(papel)
}
