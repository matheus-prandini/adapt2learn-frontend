// Regras da IA da mesa do professor (front #217), fora dos componentes para
// serem testadas sem DOM: tradução de erro, recurso, fim do polling e saldo.
import { mapApiError } from '../api/httpClient'
import { recursoLigado } from './recursos'

export const RECURSO = 'ia_do_professor'

/** Status em que a geração terminou e o polling para. */
export const STATUS_FINAIS = Object.freeze(['concluida', 'falhou', 'interrompida'])

/** Intervalo do polling da geração e o teto de consultas (~10 min, o prazo do job). */
export const INTERVALO_MS = 4000
export const MAX_CONSULTAS = 160

export const DIFICULDADES = Object.freeze({ easy: 'fácil', medium: 'média', hard: 'difícil' })

/** A tela só mostra a IA com o recurso ligado na escola (perfil do /me). */
export function iaLigada(profile) {
  return recursoLigado(RECURSO, profile)
}

/** `true` quando o 404 é o recurso desligado: a tela esconde a IA em vez de mostrar erro. */
export function recursoDesligado(erro) {
  return erro?.status === 404 && erro?.detail?.motivo === 'recurso_desligado'
}

/** O polling para quando a geração terminou ou a tela já consultou demais. */
export function deveParar(geracao, consultas) {
  return STATUS_FINAIS.includes(geracao?.status) || consultas >= MAX_CONSULTAS
}

/** "12 de 30 pedidos de IA hoje"; vazio sem dado. */
export function textoDoSaldo(restantes, cota) {
  if (!Number.isInteger(restantes) || !Number.isInteger(cota) || cota <= 0) return ''
  const n = Math.max(0, Math.min(restantes, cota))
  return `${n} de ${cota} ${cota === 1 ? 'pedido' : 'pedidos'} de IA hoje`
}

/**
 * Mensagem em português para o professor. O backend explica a recusa em
 * `detail.mensagem` (cota, orçamento, escola com estudo, pool do piloto, sem
 * trecho, IA fora) ou em `detail` texto (roteiro): mostra a dele. Nos demais
 * (403, 5xx sem detalhe), a tradução comum, sem detalhe técnico.
 */
export function mensagemDaIa(erro, padrao = 'Não foi possível falar com a IA agora.') {
  const detalhe = erro?.detail
  if (detalhe && typeof detalhe === 'object' && !Array.isArray(detalhe)) {
    const m = typeof detalhe.mensagem === 'string' ? detalhe.mensagem.trim() : ''
    if (m) return m
  }
  const status = erro?.status
  if (typeof detalhe === 'string' && detalhe.trim() && [404, 409, 422, 429].includes(status)) {
    return detalhe.trim()
  }
  if (status === 422) return 'O pedido não foi aceito. Confira o que foi escrito.'
  return status ? mapApiError(status, padrao) : padrao
}

/** Resumo do fim da geração, para a célula. */
export function resumoDaGeracao(g) {
  if (!g) return ''
  if (g.status === 'falhou') return 'A geração falhou. Os pedidos voltaram para a sua cota.'
  if (g.status === 'interrompida') {
    return 'A geração foi interrompida. Os pedidos voltaram para a sua cota.'
  }
  if (g.status !== 'concluida') return 'Gerando questões…'
  const d = g.descartes ?? {}
  const descartadas =
    (d.outra_dificuldade ?? 0) + (d.outra_habilidade ?? 0) + (d.alternativa_fora_do_tipo ?? 0)
  const criadas = g.criadas === 1 ? '1 questão nova' : `${g.criadas} questões novas`
  const partes = [`${criadas} de ${g.pedidas} pedidas`]
  if (descartadas > 0) {
    partes.push(
      descartadas === 1
        ? '1 descartada por não bater com a célula'
        : `${descartadas} descartadas por não baterem com a célula`
    )
  }
  if (g.criadas < g.pedidas) partes.push('o que faltou voltou para a sua cota')
  return partes.join('; ') + '.'
}

/** A pergunta só vai se tiver de 3 a 500 caracteres (o backend recusa fora disso). */
export function perguntaValida(texto) {
  const t = typeof texto === 'string' ? texto.trim() : ''
  return t.length >= 3 && t.length <= 500
}
