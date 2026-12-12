// Cota de IA do professor (front #221; adapt2learn#554, PR #558). Regras puras
// das duas telas: a da plataforma (aba "IA do professor" do /admin, só a marca
// platform_admin) e a da escola ("Minha escola", school_admin, que só aperta).
// Quem recusa de fato é a API: aqui só se lê o campo, se avisa antes do PUT o
// que ela recusaria e se traduz a resposta.

/** O recurso da IA da mesa do professor (o mesmo de utils/iaDoProfessor). */
export const RECURSO = 'ia_do_professor'

/** A faixa do contrato (ConfigIaDoProfessor e AjusteIaDoProfessor). */
export const COTA_MIN = 0
export const COTA_MAX = 1000

/** O padrão do backend quando nada foi gravado (o piso da #547). */
export const COTA_PADRAO = 30

export const TEXTO_DA_ORIGEM = Object.freeze({
  documento: 'Cota gravada pela plataforma.',
  piso: `Nada gravado ainda: vale o padrão de ${COTA_PADRAO} pedidos por dia.`,
  documento_invalido: `A cota gravada não é válida: vale o padrão de ${COTA_PADRAO} até ela ser gravada de novo pela tela.`,
})

/** "1 pedido" / "30 pedidos". */
export function pedidos(n) {
  return `${n.toLocaleString('pt-BR')} ${n === 1 ? 'pedido' : 'pedidos'}`
}

/**
 * Lê o campo da cota. Vazio: `{ ok: true, valor: null }` (quem chama decide
 * se vazio vale).
 * @param {unknown} texto
 * @returns {{ ok: true, valor: number | null } | { ok: false, erro: string }}
 */
export function lerCota(texto) {
  const t = String(texto ?? '').trim()
  if (t === '') return { ok: true, valor: null }
  if (!/^\d+$/.test(t)) return { ok: false, erro: 'Use um número inteiro, como 20.' }
  const n = Number(t)
  if (n < COTA_MIN || n > COTA_MAX) {
    return {
      ok: false,
      erro: `Use um valor de ${COTA_MIN} até ${COTA_MAX.toLocaleString('pt-BR')}.`,
    }
  }
  return { ok: true, valor: n }
}

/**
 * O corpo do PUT da plataforma. O campo é obrigatório: 0 desliga a IA de todo
 * professor, e a tela pede confirmação para isso (`desligaTudo`).
 * @param {unknown} texto
 * @returns {{ ok: true, config: { cota_diaria: number } } | { ok: false, erro: string }}
 */
export function configDaPlataforma(texto) {
  const lido = lerCota(texto)
  if (!lido.ok) return lido
  if (lido.valor === null) return { ok: false, erro: 'Escreva a cota diária.' }
  return { ok: true, config: { cota_diaria: lido.valor } }
}

/** 0 na plataforma desliga os pedidos de IA de todo professor de toda escola. */
export function desligaTudo(config) {
  return config?.cota_diaria === 0
}

/**
 * O corpo do PUT da escola. Vazio volta a valer a plataforma (`{}`). Só
 * aperta: acima do teto é erro aqui também, para não ir ao servidor à toa.
 * @param {unknown} texto
 * @param {number | null | undefined} teto
 * @returns {{ ok: true, ajuste: { cota_diaria?: number } } | { ok: false, erro: string }}
 */
export function ajusteDaEscola(texto, teto) {
  const lido = lerCota(texto)
  if (!lido.ok) return lido
  if (lido.valor === null) return { ok: true, ajuste: {} }
  if (Number.isInteger(teto) && lido.valor > teto) {
    return {
      ok: false,
      erro: `A escola só pode apertar: o teto da plataforma é ${pedidos(teto)} por dia.`,
    }
  }
  return { ok: true, ajuste: { cota_diaria: lido.valor } }
}

/** O número como texto do campo; vazio sem número. */
export function campoDe(valor) {
  return Number.isInteger(valor) ? String(valor) : ''
}

/** "Vale hoje: 20 pedidos por professor · teto da plataforma: 30." */
export function resumoDaEscola(resposta) {
  const vale = resposta?.cota_diaria
  const teto = resposta?.teto?.cota_diaria
  if (!Number.isInteger(vale) || !Number.isInteger(teto)) return ''
  const hoje =
    vale === 0
      ? 'Hoje a IA está desligada para os professores da escola'
      : `Vale hoje: ${pedidos(vale)} por professor por dia`
  return `${hoje} · teto da plataforma: ${pedidos(teto)}.`
}

/**
 * Mensagem em português para a recusa. O 422 do "só aperta" vem com
 * `detail.motivo === 'acima_do_teto'` e `detail.teto`; o 422 de validação do
 * FastAPI vem como lista; 403 e 409 trazem texto em `detail`.
 * @param {any} erro
 * @param {string} padrao
 */
export function mensagemDaCota(erro, padrao) {
  const detail = erro?.detail
  if (detail && typeof detail === 'object' && !Array.isArray(detail)) {
    if (detail.motivo === 'acima_do_teto' && Number.isInteger(detail.teto)) {
      return `A escola só pode apertar: o teto da plataforma é ${pedidos(detail.teto)} por dia.`
    }
    if (typeof detail.mensagem === 'string' && detail.mensagem) return detail.mensagem
    return padrao
  }
  if (Array.isArray(detail)) {
    return `${padrao} Use um número inteiro de ${COTA_MIN} até ${COTA_MAX.toLocaleString('pt-BR')}.`
  }
  if (typeof detail === 'string' && detail) return detail
  if (erro?.status === 403) return 'Você não tem permissão para mudar esta cota.'
  return padrao
}

/**
 * Quem vê a cota em Minha escola: com a IA do professor ligada na escola, o
 * school_admin (que grava) e a marca platform_admin. O professor comum não vê
 * a seção: o saldo dele aparece na própria IA ("N de M").
 * @param {any} perfil
 * @param {(nome: string, fonte: any) => boolean} recursoLigado
 */
export function veCotaDaEscola(perfil, recursoLigado) {
  if (!recursoLigado(RECURSO, perfil)) return false
  return perfil?.role === 'school_admin' || perfil?.platform_admin === true
}
