// Regras da tela de convites de professor (front #34, adapt2learn#123), puras
// para teste sem DOM.

/** Conferência leve antes de enviar; quem decide é o backend (EmailStr). */
export function emailParecido(email) {
  return typeof email === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())
}

/**
 * Situação do convite para a tela.
 * @param {{ usado: boolean, valido: boolean, expiraEm: string | null }} convite
 * @returns {{ tipo: 'usado' | 'valido' | 'vencido', texto: string }}
 */
export function situacaoDoConvite(convite) {
  if (convite.usado) return { tipo: 'usado', texto: 'Já usado' }
  const data = convite.expiraEm
    ? new Date(convite.expiraEm).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' })
    : null
  if (convite.valido) return { tipo: 'valido', texto: data ? `Vale até ${data}` : 'Válido' }
  return { tipo: 'vencido', texto: data ? `Venceu em ${data}` : 'Vencido' }
}

/**
 * Mensagem de erro ao convidar, pelo status.
 * @param {{ status?: number, message?: string } | null | undefined} erro
 */
export function mensagemDoConvite(erro) {
  switch (erro?.status) {
    case 409:
      return 'Este e-mail já usou o convite. O papel dele muda na lista de professores.'
    case 422:
      return 'E-mail inválido.'
    case 403:
      return 'Você só convida professores para a sua escola.'
    case 404:
      return 'Escola não encontrada no cadastro.'
    default:
      return erro?.message || 'Não foi possível convidar.'
  }
}

/**
 * Só convite ainda não usado se revoga: o usado já virou conta, e o papel dela
 * muda na lista da equipe (adapt2learn#303). Vencido também pode sair da lista.
 * @param {{ usado: boolean }} convite
 */
export function podeRevogar(convite) {
  return convite?.usado !== true
}

/**
 * Mensagem de erro ao remover convite, pelo status. O 404 não chega aqui:
 * `revogarConvite` o trata como convite que já sumiu.
 * @param {{ status?: number, message?: string } | null | undefined} erro
 */
export function mensagemDaRevogacao(erro) {
  switch (erro?.status) {
    case 409:
      return 'Este convite já foi usado. Mude o papel da pessoa na lista da equipe.'
    case 403:
      return 'Você só remove convites da sua escola.'
    default:
      return erro?.message || 'Não foi possível remover o convite.'
  }
}

/** Convites válidos primeiro, depois vencidos, depois usados; e-mail em ordem. */
export function ordemDosConvites(convites, situacao = situacaoDoConvite) {
  const peso = { valido: 0, vencido: 1, usado: 2 }
  return [...convites].sort(
    (a, b) =>
      peso[situacao(a).tipo] - peso[situacao(b).tipo] || a.email.localeCompare(b.email, 'pt-BR')
  )
}
