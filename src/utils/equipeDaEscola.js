// Regras da equipe da escola (adapt2learn#316): a aba Equipe do /admin, para
// o platform_admin (front #108), e a seção da coordenação em /escola (front
// #111). Puras para teste sem DOM. Quem recusa de fato é a API.

const ROTULO_DO_PAPEL = {
  teacher: 'Professor(a)',
  teacher_pending: 'Professor(a) pendente',
  school_admin: 'Coordenação',
  admin: 'Administração',
}

/** Papel gravado em português; papel desconhecido aparece como veio. */
export function rotuloDoPapel(papel) {
  return ROTULO_DO_PAPEL[papel] ?? (typeof papel === 'string' && papel ? papel : '—')
}

/** @param {'pendente' | 'ativo' | string} estado */
export function rotuloDoEstado(estado) {
  return estado === 'pendente' ? 'Esperando aprovação' : 'Ativo'
}

/**
 * Só professor já aprovado se promove por aqui. Pendente se decide na aba
 * Professores (que também aprova direto como coordenação); quem já é
 * coordenação ou administração não tem o que promover.
 * @param {{ papel: string, estado: string }} membro
 */
export function podePromover(membro) {
  return membro?.papel === 'teacher' && membro?.estado === 'ativo'
}

/** Coordenação primeiro, depois professores, depois pendentes; nome em ordem. */
export function ordemDaEquipe(membros) {
  const peso = p => ({ school_admin: 0, admin: 1, teacher: 2, teacher_pending: 3 })[p] ?? 4
  return [...membros].sort(
    (a, b) => peso(a.papel) - peso(b.papel) || (a.nome || '').localeCompare(b.nome || '', 'pt-BR')
  )
}

/**
 * Mensagem de erro ao promover, pelo status.
 * @param {{ status?: number, message?: string } | null | undefined} erro
 */
export function mensagemDaPromocao(erro) {
  switch (erro?.status) {
    case 403:
      return 'Só o administrador da plataforma promove a coordenação.'
    case 404:
      return 'Conta não encontrada.'
    case 422:
      return 'Escreva um motivo de 3 a 500 caracteres.'
    default:
      return erro?.message || 'Não foi possível promover.'
  }
}

/**
 * Quem vê a equipe em "Minha escola" (front #111): só a coordenação
 * (`school_admin`). O backend dá 403 a professor, aluno e `admin`; o `admin`
 * vê a equipe pela aba Equipe do /admin, com a marca platform_admin.
 * @param {{ role?: string | null } | null | undefined} perfil
 */
export function coordenacaoVeEquipe(perfil) {
  return perfil?.role === 'school_admin'
}

/** Ordem alfabética do nome (pt-BR, sem caixa nem acento); sem nome vai ao fim. */
export function ordemAlfabetica(colegas) {
  return [...colegas].sort((a, b) => {
    if (!a.nome !== !b.nome) return a.nome ? -1 : 1
    return (a.nome || '').localeCompare(b.nome || '', 'pt-BR', { sensitivity: 'base' })
  })
}

/** Quantos esperam aprovação, para o atalho até a lista de pendentes. */
export function quantosPendentes(colegas) {
  return (colegas || []).filter(c => c?.estado === 'pendente').length
}
