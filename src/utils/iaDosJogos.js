// Config da IA dos jogos (front #188; ADR 0015 §8, adapt2learn#436/#445).
// Regras puras das duas telas: a da plataforma (aba "IA dos jogos" do /admin,
// só a marca platform_admin) e a da escola ("Minha escola", school_admin, que
// só aperta). Quem recusa de fato é a API: aqui só se monta o pedido, se
// confere o que o próprio campo diz (inteiro, faixa) e se traduz a resposta.

export const RECURSO_IA = 'ia_nos_jogos'

/**
 * Os números que a plataforma edita na tela. `caminho` é seção.campo na
 * config; `opcional` aceita vazio (vira null: "sem teto" ou "o do provedor").
 * As faixas são as do contrato (ConfigIaDosJogos).
 */
export const CAMPOS_DA_PLATAFORMA = Object.freeze([
  { caminho: 'limites.por_minuto', rotulo: 'Falas por aluno por minuto', min: 1, max: 120 },
  { caminho: 'limites.por_dia', rotulo: 'Falas por aluno por dia', min: 1, max: 10000 },
  {
    caminho: 'limites.por_jogo_dia',
    rotulo: 'Falas por escola e jogo no dia',
    min: 1,
    max: 10000000,
    opcional: 'sem teto',
  },
  { caminho: 'entrada.max_caracteres', rotulo: 'Caracteres por fala do aluno', min: 1, max: 4000 },
  { caminho: 'entrada.max_falas', rotulo: 'Falas na memória da conversa', min: 1, max: 100 },
  { caminho: 'saida.max_tokens', rotulo: 'Tamanho da resposta (tokens)', min: 1, max: 4096 },
  {
    caminho: 'agente.max_tokens',
    rotulo: 'Teto de tokens que o jogo pode pedir',
    min: 1,
    max: 4096,
  },
  {
    caminho: 'agente.max_caracteres_instrucoes',
    rotulo: 'Teto das instruções do personagem (caracteres)',
    min: 1,
    max: 20000,
  },
  {
    caminho: 'agente.max_caracteres_recusa',
    rotulo: 'Teto da fala de recusa do personagem (caracteres)',
    min: 1,
    max: 1000,
  },
  {
    caminho: 'orcamento.corta_em',
    rotulo: 'Corta a conversa em (fração do orçamento mensal)',
    min: 0,
    minExclusivo: true,
    max: 2,
    decimal: true,
  },
  {
    caminho: 'moderacao.limiar',
    rotulo: 'Limiar da moderação (menor é mais estrito)',
    min: 0,
    minExclusivo: true,
    max: 1,
    decimal: true,
    opcional: 'o do provedor',
  },
])

/** Os números que a escola pode apertar (AjusteDaEscola). Vazio = vale o de cima. */
export const CAMPOS_DA_ESCOLA = Object.freeze([
  { caminho: 'limites.por_minuto', rotulo: 'Falas por aluno por minuto', min: 1, max: 120 },
  { caminho: 'limites.por_dia', rotulo: 'Falas por aluno por dia', min: 1, max: 10000 },
  {
    caminho: 'limites.por_jogo_dia',
    rotulo: 'Falas da escola neste jogo (ou em cada jogo) por dia',
    min: 1,
    max: 10000000,
  },
  {
    caminho: 'moderacao.limiar',
    rotulo: 'Limiar da moderação (menor é mais estrito)',
    min: 0,
    minExclusivo: true,
    max: 1,
    decimal: true,
  },
])

const ROTULOS = new Map(
  [...CAMPOS_DA_PLATAFORMA, ...CAMPOS_DA_ESCOLA].map(c => [c.caminho, c.rotulo])
)

export const TEXTO_DA_ORIGEM = Object.freeze({
  documento: 'Config gravada pela plataforma.',
  piso: 'Nada gravado ainda: valem os padrões da ADR 0015.',
  documento_invalido:
    'A config gravada não é válida: valem os padrões até ela ser gravada de novo pela tela.',
})

/** @param {unknown} obj @param {string} caminho */
export function valorEm(obj, caminho) {
  return caminho
    .split('.')
    .reduce((o, k) => (o && typeof o === 'object' ? /** @type {any} */ (o)[k] : undefined), obj)
}

/** Número da config como texto do campo, com vírgula decimal. */
function paraCampo(valor) {
  if (typeof valor !== 'number' || !Number.isFinite(valor)) return ''
  return String(valor).replace('.', ',')
}

/**
 * Os campos de texto a partir de uma config ou de um ajuste.
 * @param {unknown} fonte
 * @param {ReadonlyArray<{ caminho: string }>} campos
 * @returns {Record<string, string>}
 */
export function formularioDe(fonte, campos) {
  return Object.fromEntries(campos.map(c => [c.caminho, paraCampo(valorEm(fonte, c.caminho))]))
}

/**
 * Lê um campo. Vazio: `{ ok: true, valor: null }`.
 * @param {string} texto
 * @param {{ rotulo: string, min: number, max: number, minExclusivo?: boolean, decimal?: boolean }} campo
 * @returns {{ ok: true, valor: number | null } | { ok: false, erro: string }}
 */
export function lerNumero(texto, campo) {
  const t = String(texto ?? '').trim()
  if (t === '') return { ok: true, valor: null }
  const normal = t.replace(',', '.')
  const formato = campo.decimal ? /^\d+(\.\d+)?$/ : /^\d+$/
  if (!formato.test(normal)) {
    return {
      ok: false,
      erro: campo.decimal ? 'Use um número, como 0,5.' : 'Use um número inteiro.',
    }
  }
  const n = Number(normal)
  const abaixo = campo.minExclusivo ? n <= campo.min : n < campo.min
  if (abaixo || n > campo.max) {
    const br = v => v.toLocaleString('pt-BR')
    const de = campo.minExclusivo ? `maior que ${br(campo.min)} e` : `de ${br(campo.min)}`
    return { ok: false, erro: `Use um valor ${de} até ${br(campo.max)}.` }
  }
  return { ok: true, valor: n }
}

function comValor(obj, caminho, valor) {
  const [secao, campo] = caminho.split('.')
  return { ...obj, [secao]: { ...(obj?.[secao] ?? {}), [campo]: valor } }
}

/**
 * A config inteira para o PUT da plataforma: a lida, com os números da tela
 * no lugar. O PUT substitui tudo, então o que a tela não edita (padrões,
 * categorias, frases de aliciamento, prefixo, classificador, respostas) vai
 * como veio. Campo obrigatório vazio é erro; opcional vazio vira null.
 * @param {unknown} configLida
 * @param {Record<string, string>} form
 * @returns {{ ok: true, config: Record<string, any> } | { ok: false, erros: Record<string, string> }}
 */
export function configDoFormulario(configLida, form) {
  let config = /** @type {Record<string, any>} */ ({ ...(configLida ?? {}) })
  /** @type {Record<string, string>} */
  const erros = {}
  for (const campo of CAMPOS_DA_PLATAFORMA) {
    const lido = lerNumero(form[campo.caminho], campo)
    if (!lido.ok) {
      erros[campo.caminho] = lido.erro
      continue
    }
    if (lido.valor === null && !campo.opcional) {
      erros[campo.caminho] = 'Preencha este campo.'
      continue
    }
    config = comValor(config, campo.caminho, lido.valor)
  }
  return Object.keys(erros).length ? { ok: false, erros } : { ok: true, config }
}

/**
 * O ajuste da escola para o PUT: só os números preenchidos, mais o que já
 * estava gravado e a tela não edita (padrões, categorias, frases). O PUT
 * substitui o ajuste do nível, e `{}` volta a valer o nível de cima.
 * @param {unknown} ajusteLido
 * @param {Record<string, string>} form
 * @returns {{ ok: true, ajuste: Record<string, any> } | { ok: false, erros: Record<string, string> }}
 */
export function ajusteDoFormulario(ajusteLido, form) {
  /** @type {Record<string, any>} */
  const ajuste = {}
  for (const [secao, valor] of Object.entries(
    /** @type {Record<string, any>} */ (ajusteLido ?? {})
  )) {
    if (valor && typeof valor === 'object') ajuste[secao] = { ...valor }
  }
  /** @type {Record<string, string>} */
  const erros = {}
  for (const campo of CAMPOS_DA_ESCOLA) {
    const lido = lerNumero(form[campo.caminho], campo)
    if (!lido.ok) {
      erros[campo.caminho] = lido.erro
      continue
    }
    const [secao, nome] = campo.caminho.split('.')
    if (lido.valor === null) {
      if (ajuste[secao]) delete ajuste[secao][nome]
    } else {
      ajuste[secao] = { ...(ajuste[secao] ?? {}), [nome]: lido.valor }
    }
  }
  for (const secao of Object.keys(ajuste)) {
    const sobra = Object.entries(ajuste[secao]).filter(([, v]) => v !== null && v !== undefined)
    if (sobra.length === 0) delete ajuste[secao]
    else ajuste[secao] = Object.fromEntries(sobra)
  }
  return Object.keys(erros).length ? { ok: false, erros } : { ok: true, ajuste }
}

/** "limites.por_dia: 50 acima do teto 30" → rótulo da tela no lugar do caminho. */
function traduzirProblema(texto) {
  const m = /^([a-z_]+\.[a-z_]+): (.*)$/.exec(String(texto))
  if (!m) return String(texto)
  return `${ROTULOS.get(m[1]) ?? m[1]}: ${m[2].replace(/(\d)\.(\d)/g, '$1,$2')}`
}

/**
 * Mensagem de erro de gravação, legível. Cobre o 422 do "só aperta"
 * (`{mensagem, acima_do_teto}`), o 422 de validação (lista do pydantic), o
 * 409 (texto) e o resto pela mensagem do ApiError.
 * @param {any} erro
 * @param {string} padrao
 * @returns {string}
 */
export function mensagemDoErro(erro, padrao) {
  const detail = erro?.detail
  if (detail && typeof detail === 'object' && !Array.isArray(detail)) {
    const lista = Array.isArray(detail.acima_do_teto) ? detail.acima_do_teto : []
    const base = typeof detail.mensagem === 'string' ? detail.mensagem : padrao
    return lista.length ? `${base}. ${lista.map(traduzirProblema).join('; ')}.` : base
  }
  if (Array.isArray(detail)) {
    const itens = detail
      .map(d => {
        const onde = Array.isArray(d?.loc) ? d.loc.filter(p => p !== 'body').join('.') : ''
        const msg = typeof d?.msg === 'string' ? d.msg : ''
        return msg ? (onde ? `${ROTULOS.get(onde) ?? onde}: ${msg}` : msg) : null
      })
      .filter(Boolean)
    if (itens.length) return `${padrao} ${itens.join('; ')}`
  }
  if (typeof detail === 'string' && detail) return detail
  return padrao
}

/**
 * O mapa de recursos para o PATCH da escola. O PATCH **substitui** o mapa
 * gravado, então os outros recursos vão como estavam.
 * @param {Record<string, boolean> | null | undefined} atuais
 * @param {boolean} ligado
 * @returns {Record<string, boolean>}
 */
export function recursosComIa(atuais, ligado) {
  /** @type {Record<string, boolean>} */
  const saida = {}
  for (const [nome, valor] of Object.entries(atuais ?? {})) {
    if (typeof valor === 'boolean') saida[nome] = valor
  }
  saida[RECURSO_IA] = ligado === true
  return saida
}

/** Resumo do que a tela não edita na moderação, para o admin saber que existe. */
export function resumoDaModeracao(config) {
  const frases = valorEm(config, 'moderacao.padroes_de_aliciamento')
  const motivos = frases && typeof frases === 'object' ? Object.values(frases) : []
  const nFrases = motivos.reduce((s, l) => s + (Array.isArray(l) ? l.length : 0), 0)
  const categorias = valorEm(config, 'moderacao.categorias')
  const classificador = valorEm(config, 'moderacao.classificador.ligado') !== false
  return [
    `${nFrases} ${nFrases === 1 ? 'frase' : 'frases'} de aliciamento em ${motivos.length} ${motivos.length === 1 ? 'motivo' : 'motivos'}`,
    Array.isArray(categorias)
      ? `${categorias.length} categorias do provedor barradas`
      : 'todas as categorias do provedor barradas',
    classificador ? 'classificador infantil ligado' : 'classificador infantil DESLIGADO',
  ].join(' · ')
}

/**
 * A seção de Minha escola aparece só com o recurso ligado na escola (front
 * #182) e para quem pode apertar: a coordenação ou a marca da plataforma.
 * @param {any} perfil o `/me`
 * @param {(nome: string, fonte: any) => boolean} recursoLigado
 */
export function veIaDaEscola(perfil, recursoLigado) {
  if (!recursoLigado(RECURSO_IA, perfil)) return false
  return perfil?.role === 'school_admin' || perfil?.platform_admin === true
}

/** "Vale hoje: 30 · teto: 30" para a dica do campo da escola. */
export function dicaDoCampo(resposta, caminho) {
  const mostrar = v =>
    typeof v === 'number'
      ? v.toLocaleString('pt-BR')
      : caminho.endsWith('limiar')
        ? 'o do provedor'
        : 'sem teto'
  return `Vale hoje: ${mostrar(valorEm(resposta?.efetiva, caminho))} · teto: ${mostrar(
    valorEm(resposta?.teto, caminho)
  )}. Vazio: vale o de cima.`
}
