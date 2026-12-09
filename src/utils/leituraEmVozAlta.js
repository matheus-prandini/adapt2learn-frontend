// Leitura em voz alta do enunciado (front #127, backend adapt2learn#348).
// Regras puras, testadas sem DOM (ver o topo de pages/admin/confirmationPhrase.js):
// o que o botão Ouvir fala e quando ele aparece. O componente
// (components/BotaoOuvir.jsx) só liga isto à Web Speech API do navegador.
//
// Nada daqui sai do aparelho: a voz é a do navegador, sem rede, sem evento e
// sem log do conteúdo (critério 7 da #127).

/**
 * Escreve um número para a voz em português: "-3" vira "menos 3" e "2.5" vira
 * "2,5". Sem isso, algumas vozes falam "hífen três" ou "dois ponto cinco".
 * Texto que não é número passa sem mudança.
 * @param {string} texto
 */
export function numeroParaFala(texto) {
  const t = String(texto ?? '').trim()
  const m = /^([-−])?\s*(\d+)(?:[.,](\d+))?$/.exec(t)
  if (!m) return t
  const [, sinal, inteiro, decimal] = m
  return `${sinal ? 'menos ' : ''}${inteiro}${decimal ? `,${decimal}` : ''}`
}

/**
 * Os trechos que a voz fala, em ordem: o enunciado e depois
 * "Alternativa 1: 12", "Alternativa 2: 15"… Um trecho por fala, e não um texto
 * só, porque o Chrome corta falas longas no meio e porque a pausa entre
 * trechos ajuda quem acompanha devagar. Alternativa vazia sai da conta, mas a
 * numeração segue a posição dela na tela.
 * @param {unknown} enunciado
 * @param {unknown[]} [alternativas]
 * @returns {string[]}
 */
export function trechosParaLer(enunciado, alternativas = []) {
  const trechos = []
  const e = typeof enunciado === 'string' ? enunciado.trim() : ''
  if (e) trechos.push(e)
  if (Array.isArray(alternativas)) {
    alternativas.forEach((alt, i) => {
      const texto =
        typeof alt === 'number' && Number.isFinite(alt)
          ? String(alt)
          : typeof alt === 'string'
            ? alt
            : ''
      const falado = numeroParaFala(texto)
      if (falado) trechos.push(`Alternativa ${i + 1}: ${falado}`)
    })
  }
  return trechos
}

/**
 * A voz em português que o botão usa: pt-BR primeiro, depois qualquer pt-*.
 * `null` quando não há nenhuma, e aí o botão não aparece.
 * @param {ReadonlyArray<{ lang?: string }> | null | undefined} vozes
 */
export function vozEmPortugues(vozes) {
  if (!Array.isArray(vozes)) return null
  const lista = vozes
  const lang = v =>
    String(v?.lang ?? '')
      .replace('_', '-')
      .toLowerCase()
  return (
    lista.find(v => lang(v) === 'pt-br') ||
    lista.find(v => lang(v) === 'pt' || lang(v).startsWith('pt-')) ||
    null
  )
}

/**
 * Quando o botão Ouvir aparece (critério 1 da #127): a escola ligou o
 * recurso, o navegador fala, e há voz em português. Qualquer outro caso
 * esconde o botão, sem erro.
 * @param {{ ligado?: unknown, temSintese?: unknown, vozes?: ReadonlyArray<{ lang?: string }> | null }} estado
 */
export function podeOuvir({ ligado, temSintese, vozes } = {}) {
  return ligado === true && temSintese === true && vozEmPortugues(vozes) !== null
}
