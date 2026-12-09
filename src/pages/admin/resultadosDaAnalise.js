/**
 * As linhas que o painel de métricas customizadas mostra, a partir da resposta
 * de `POST /events/game/custom` (adapt2learn#390).
 *
 * Módulo puro, testado sem DOM (ver o comentário de `confirmationPhrase.js`).
 *
 * O backend devolve `resultados`, uma entrada por operação na ordem pedida.
 * Antes só havia o dicionário `results`, cuja chave `<operação>_<campo>`
 * colidia: dois `count` do mesmo campo (com e sem condição) viravam uma linha
 * só, e o professor perdia um dos números sem aviso. `results` continua
 * chegando e é lido só se `resultados` faltar (backend anterior à mudança).
 */

const NOMES = { count: 'contagem', sum: 'soma', avg: 'média', ratio: 'proporção' }

function ultimoPedaco(campo) {
  const partes = String(campo ?? '').split('.')
  return partes[partes.length - 1]
}

function descreveCondicao(condicao) {
  if (!condicao || typeof condicao !== 'object') return ''
  if ('value' in condicao) return ` = ${String(condicao.value)}`
  return ''
}

/** `[{ chave, rotulo, valor }]`, uma por operação, com chave única para o React. */
export function linhasDoResultado(resposta) {
  const lista = resposta?.resultados
  if (Array.isArray(lista)) {
    return lista.map((r, i) => ({
      chave: `${i}`,
      rotulo: `${NOMES[r.operacao] ?? r.operacao} ${ultimoPedaco(r.campo)}${descreveCondicao(r.condicao)}`,
      valor: r.valor ?? null,
    }))
  }
  return Object.entries(resposta?.results || {}).map(([chave, valor]) => ({
    chave,
    rotulo: chave.replace(/_/g, ' '),
    valor,
  }))
}
