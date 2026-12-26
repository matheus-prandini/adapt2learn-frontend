// A IA que cria as questões (adapt2learn#849). Regras puras das três telas: a
// da plataforma (aba "IA das questões" do /admin), a da escola ("Minha
// escola") e o seletor do professor no envio. Quem recusa de fato é a API:
// aqui só se monta o corpo, se avisa antes e se traduz a resposta.

export const ETAPAS = Object.freeze([
  {
    id: 'pool_inicial',
    nome: 'Questões do documento',
    explicacao: 'As questões criadas quando o professor envia um documento.',
  },
  {
    id: 'treino',
    nome: 'Treino do aluno',
    explicacao: 'As questões criadas a partir das dificuldades de cada aluno.',
  },
  {
    id: 'conferencia',
    nome: 'Conferência do treino',
    explicacao:
      'Uma segunda IA resolve a questão sem ver a resposta. Nunca pode ser a mesma do treino.',
  },
])

export const AUTO = 'Automático'
export const IA_PADRAO = 'a IA padrão da plataforma'

/** @param {string} etapa */
export function nomeDaEtapa(etapa) {
  return ETAPAS.find(e => e.id === etapa)?.nome ?? etapa
}

/** "US$ 1,20"; sem número, `null`. */
export function dolares(valor) {
  if (typeof valor !== 'number' || !Number.isFinite(valor)) return null
  if (valor > 0 && valor < 0.01) return 'menos de US$ 0,01'
  return `US$ ${valor.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
}

/** "26/12"; valor que não é data, `null`. */
export function diaEMes(valor) {
  const d = valor ? new Date(valor) : null
  if (!d || Number.isNaN(d.getTime())) return null
  return d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })
}

const CUSTO_EM_PALAVRAS = {
  $: 'mais barata que a automática',
  $$: 'custo parecido com o da automática',
  $$$: 'mais cara que a automática',
}

/** @param {string | null | undefined} faixa */
export function custoEmPalavras(faixa) {
  return faixa && Object.hasOwn(CUSTO_EM_PALAVRAS, faixa) ? CUSTO_EM_PALAVRAS[faixa] : null
}

// --- a escola -------------------------------------------------------------------

/** As etapas que a tela mostra: com IA para escolher, ou com aviso a dar. */
export function etapasComEscolha(resposta) {
  if (resposta?.disponivel !== true || !Array.isArray(resposta.etapas)) return []
  return resposta.etapas.filter(e => e.opcoes?.length > 0 || avisoDaEtapa(e))
}

/** `{etapa: modelo}` do que está gravado e ainda vale; o resto é automático. */
export function escolhasDe(resposta) {
  const escolhas = {}
  for (const e of etapasComEscolha(resposta)) {
    if (e.escolha && !e.aviso) escolhas[e.etapa] = e.escolha
  }
  return escolhas
}

/** Só as etapas com IA escolhida; '' (automático) sai do corpo do PUT. */
export function corpoDaEscola(escolhas) {
  return { escolhas: Object.fromEntries(Object.entries(escolhas).filter(([, m]) => Boolean(m))) }
}

/** "Automático: hoje usa IA X, desde 26/12." */
export function textoDoAuto(etapa) {
  if (!etapa?.auto && etapa?.em_uso === false) return 'Ainda sem IA definida.'
  const desde = etapa?.auto ? diaEMes(etapa.auto_desde) : null
  return `Hoje usa ${etapa?.auto ?? IA_PADRAO}${desde ? `, desde ${desde}` : ''}.`
}

const AVISOS = {
  escolha_fora_da_lista:
    'A IA que a escola tinha escolhido saiu da lista aprovada. Esta etapa voltou para o automático.',
  conferencia_igual_ao_treino:
    'A IA escolhida ficou igual à da outra etapa do treino, e as duas precisam ser diferentes. Esta etapa voltou para o automático.',
}

/** @param {{ aviso?: string | null } | null | undefined} etapa */
export function avisoDaEtapa(etapa) {
  const codigo = etapa?.aviso
  return codigo && Object.hasOwn(AVISOS, codigo) ? AVISOS[codigo] : null
}

/**
 * O custo do mês com estas escolhas, e se passa do orçamento. `null` quando a
 * escola não usou nenhuma etapa ainda (não há de onde estimar).
 */
export function custoDoMes(resposta, escolhas) {
  let daIa = 0
  let temUso = false
  for (const e of resposta?.etapas ?? []) {
    if (!e.em_uso) continue
    const opcao = escolhas[e.etapa] && e.opcoes.find(o => o.modelo === escolhas[e.etapa])
    const valor = opcao ? opcao.estimativa_usd_mes : e.auto_estimativa_usd_mes
    if (typeof valor !== 'number') continue
    daIa += valor
    temUso = true
  }
  if (!temUso) return null
  const total = daIa + (resposta.outros_gastos_usd_mes ?? 0)
  const orcamento = resposta.orcamento_usd_mes ?? null
  return { total, orcamento, acima: orcamento !== null && total > orcamento }
}

/** O professor escolhe no envio? E entre quais? */
export function opcoesDoEnvio(resposta) {
  if (resposta?.disponivel !== true || resposta.pode_escolher_no_envio !== true) return []
  return resposta.etapas?.find(e => e.etapa === 'pool_inicial')?.opcoes ?? []
}

/** O que o automático do envio usa: a IA da escola, se ela escolheu uma. */
export function rotuloDoAutoNoEnvio(resposta) {
  const pool = resposta?.etapas?.find(e => e.etapa === 'pool_inicial')
  return `A da escola (${pool?.vale ?? IA_PADRAO})`
}

// --- a plataforma ------------------------------------------------------------------

const vazioPorEtapa = () => Object.fromEntries(ETAPAS.map(e => [e.id, '']))
const texto = n => (typeof n === 'number' ? String(n).replace('.', ',') : '')

/** Uma IA nova no formulário: sem nenhuma etapa marcada. */
export function iaNova(modelo) {
  return {
    modelo,
    rotulo: '',
    texto: '',
    etapas: Object.fromEntries(
      ETAPAS.map(e => [e.id, { ligada: false, nota: '', evidencia: '', entrada: '', saida: '' }])
    ),
  }
}

/** A config da API nos campos de texto da tela. */
export function formularioDe(config) {
  const comTodas = mapa => ({ ...vazioPorEtapa(), ...(mapa ?? {}) })
  return {
    aprovadas: (config?.aprovadas ?? []).map(ia => {
      const nova = iaNova(ia.modelo)
      for (const [etapa, m] of Object.entries(ia.etapas ?? {})) {
        nova.etapas[etapa] = {
          ligada: true,
          nota: texto(m.nota),
          evidencia: m.evidencia ?? '',
          entrada: texto(m.tokens_medios?.entrada),
          saida: texto(m.tokens_medios?.saida),
        }
      }
      return { ...nova, rotulo: ia.rotulo ?? '', texto: ia.texto ?? '' }
    }),
    minimo: Object.fromEntries(ETAPAS.map(e => [e.id, texto(config?.minimo_de_qualidade?.[e.id])])),
    auto: comTodas(config?.auto),
    reserva: comTodas(config?.reserva),
    quemEscolhe: config?.quem_escolhe ?? 'escola',
  }
}

/** As IAs marcadas para a etapa, na ordem da tela. */
export function aprovadasNaEtapa(formulario, etapa) {
  return formulario.aprovadas.filter(ia => ia.etapas[etapa]?.ligada)
}

/** Um número de 0 a `max`, com vírgula ou ponto. `null` = vazio; `NaN` = não é número. */
export function lerNumero(valor, max, { inteiro = false } = {}) {
  const t = String(valor ?? '').trim()
  if (!t) return null
  if (!(inteiro ? /^\d+$/ : /^\d+([.,]\d+)?$/).test(t)) return NaN
  const n = Number(t.replace(',', '.'))
  return n <= max ? n : NaN
}

/**
 * O corpo da config, ou os problemas por campo (as chaves são as da API, para
 * os dois lados caírem no mesmo lugar da tela).
 * @returns {{ ok: true, config: any } | { ok: false, problemas: Record<string, string> }}
 */
export function configDe(formulario) {
  /** @type {Record<string, string>} */
  const problemas = {}
  const aprovadas = formulario.aprovadas.map((ia, i) => {
    if (!ia.rotulo.trim()) problemas[`aprovadas.${i}.rotulo`] = 'Escreva o nome que a escola vê.'
    const etapas = {}
    for (const { id } of ETAPAS) {
      const campos = ia.etapas[id]
      if (!campos?.ligada) continue
      const onde = `aprovadas.${i}.etapas.${id}`
      const nota = lerNumero(campos.nota, 100)
      if (nota === null || Number.isNaN(nota)) problemas[`${onde}.nota`] = 'Use de 0 a 100.'
      if (!campos.evidencia.trim()) problemas[`${onde}.evidencia`] = 'Diga de onde vem a nota.'
      const medida = { nota, evidencia: campos.evidencia.trim() }
      const entrada = lerNumero(campos.entrada, 10_000_000, { inteiro: true })
      const saida = lerNumero(campos.saida, 10_000_000, { inteiro: true })
      if (entrada !== null || saida !== null) {
        if (entrada === null || saida === null || Number.isNaN(entrada) || Number.isNaN(saida)) {
          problemas[`${onde}.tokens`] = 'Preencha os dois números, ou deixe os dois vazios.'
        }
        medida.tokens_medios = { entrada, saida }
      }
      etapas[id] = medida
    }
    if (!Object.keys(etapas).length) {
      problemas[`aprovadas.${i}.etapas`] = 'Marque ao menos uma etapa, ou tire a IA da lista.'
    }
    return { modelo: ia.modelo, rotulo: ia.rotulo.trim(), texto: ia.texto.trim(), etapas }
  })
  const minimo = {}
  for (const { id } of ETAPAS) {
    const n = lerNumero(formulario.minimo[id], 100)
    if (Number.isNaN(n)) problemas[`minimo_de_qualidade.${id}`] = 'Use de 0 a 100.'
    else if (n !== null) minimo[id] = n
  }
  const preenchidos = mapa => Object.fromEntries(Object.entries(mapa).filter(([, m]) => m))
  if (Object.keys(problemas).length) return { ok: false, problemas }
  return {
    ok: true,
    config: {
      aprovadas,
      minimo_de_qualidade: minimo,
      auto: preenchidos(formulario.auto),
      reserva: preenchidos(formulario.reserva),
      quem_escolhe: formulario.quemEscolhe,
    },
  }
}

/** Tira do auto e da reserva a IA que deixou de estar marcada na etapa. */
export function semOrfas(formulario) {
  const limpar = mapa =>
    Object.fromEntries(
      Object.entries(mapa).map(([etapa, modelo]) => [
        etapa,
        aprovadasNaEtapa(formulario, etapa).some(ia => ia.modelo === modelo) ? modelo : '',
      ])
    )
  return { ...formulario, auto: limpar(formulario.auto), reserva: limpar(formulario.reserva) }
}

/** Os problemas do 422, por campo; `{}` se o erro não é desse tipo. */
export function problemasDaRecusa(erro) {
  const lista = erro?.detail?.problemas
  if (!Array.isArray(lista)) return {}
  return Object.fromEntries(
    lista
      .filter(p => typeof p?.campo === 'string' && typeof p?.mensagem === 'string')
      .map(p => [p.campo, p.mensagem])
  )
}

/** @param {any} erro @param {string} padrao */
export function mensagemDaRecusa(erro, padrao) {
  const detail = erro?.detail
  if (typeof detail === 'string' && detail) return `${detail}.`
  if (typeof detail?.mensagem === 'string') return `${detail.mensagem}.`
  return padrao
}

/** "Questões do documento: de IA padrão para gpt-x." */
export function linhaDaTroca(troca) {
  return `${nomeDaEtapa(troca.etapa)}: de ${troca.de ?? 'IA padrão'} para ${troca.para ?? 'IA padrão'}`
}
