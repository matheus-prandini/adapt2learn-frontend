// Regras da tela dos termos da escola (front #119, adapt2learn#333), fora dos
// componentes para serem testadas sem DOM.

export const ROTULO_DO_ESTADO = Object.freeze({
  ativa: 'Ativa',
  piloto: 'Piloto',
  encerrada: 'Encerrada',
})

/** Data `AAAA-MM-DD` de hoje no fuso de quem usa (o backend recusa data futura). */
export function hojeLocal(agora = new Date()) {
  const p = n => String(n).padStart(2, '0')
  return `${agora.getFullYear()}-${p(agora.getMonth() + 1)}-${p(agora.getDate())}`
}

/** `AAAA-MM-DD` → `DD/MM/AAAA`, sem passar por Date (sem susto de fuso). */
export function dataBr(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso ?? '')
  return m ? `${m[3]}/${m[2]}/${m[1]}` : '—'
}

/**
 * Problemas do formulário de registro, por campo (vazio = pode enviar).
 * @param {{ versaoContrato: string, assinadoEm: string, motivo: string }} form
 * @param {string} hoje `AAAA-MM-DD`
 * @returns {{ versaoContrato?: string, assinadoEm?: string, motivo?: string }}
 */
export function problemasDosTermos(form, hoje) {
  const erros = {}
  const versao = (form.versaoContrato ?? '').trim()
  if (!versao) erros.versaoContrato = 'Informe a versão do contrato.'
  else if (versao.length > 50) erros.versaoContrato = 'Até 50 caracteres.'
  if (!/^\d{4}-\d{2}-\d{2}$/.test(form.assinadoEm ?? '')) {
    erros.assinadoEm = 'Informe a data da assinatura.'
  } else if (form.assinadoEm > hoje) {
    erros.assinadoEm = 'A data da assinatura não pode ser no futuro.'
  }
  const motivo = (form.motivo ?? '').trim()
  if (motivo.length < 3 || motivo.length > 500) erros.motivo = 'De 3 a 500 caracteres.'
  return erros
}

/** Escolas com registro pendente primeiro; depois por nome (pt-BR). */
export function ordemDasEscolas(escolas) {
  return [...(escolas ?? [])].sort(
    (a, b) =>
      Number(b.pendentes.length > 0) - Number(a.pendentes.length > 0) ||
      a.nome.localeCompare(b.nome, 'pt-BR', { sensitivity: 'base' })
  )
}

export function quantasPendentes(escolas) {
  return (escolas ?? []).filter(e => e.pendentes.length > 0).length
}

/** Só quem não está ativa ganha o botão "Ativar". */
export function podeAtivar(escola) {
  return escola?.estado !== 'ativa'
}

/**
 * Mensagem de erro do registro ou da ativação. No 409 o backend já explica em
 * português o que falta ("Para ficar ativa, a escola precisa do registro de:
 * …"): a tela mostra o texto dele, sem prefixo.
 * @param {{ status?: number, detail?: unknown, message?: string }} erro
 */
export function mensagemDaAlteracao(erro) {
  if (erro?.status === 409 && typeof erro.detail === 'string' && erro.detail.trim()) {
    return erro.detail
  }
  if (erro?.status === 422) return 'Confira os campos: a data não pode ser no futuro.'
  if (erro?.status === 404) return 'Esta escola não existe mais. Recarregue a lista.'
  if (erro?.status === 403) return 'Só o administrador da plataforma altera escolas.'
  return erro?.message || 'Não foi possível alterar a escola.'
}

/**
 * Texto do aviso aos responsáveis.
 * @param {boolean} feito
 */
export function rotuloDoAviso(feito) {
  return feito ? 'Aviso aos responsáveis feito' : 'Aviso aos responsáveis ainda não feito'
}
