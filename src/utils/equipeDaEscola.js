// Regras da aba Equipe do /admin (front #108, adapt2learn#316), puras para
// teste sem DOM. Quem recusa de fato é a API.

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
