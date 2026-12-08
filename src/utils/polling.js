// Polling com prazo e cancelamento, sem React.
//
// Toda tela que espera o backend terminar algo em segundo plano (deploy de
// jogo, geração de exemplos, desafios de palavra) repete a mesma conta:
// consultar de tempos em tempos, parar quando ficar pronto, parar no prazo e
// parar quando a tela sai. Esta é a conta, num lugar só e testada sem DOM.

/**
 * Espera `ms` milissegundos. Resolve `true` se o tempo passou e `false` se o
 * sinal foi abortado antes (na hora, sem esperar o resto).
 * @param {number} ms
 * @param {AbortSignal} [signal]
 * @returns {Promise<boolean>}
 */
export function esperar(ms, signal) {
  if (signal?.aborted) return Promise.resolve(false)
  return new Promise(resolve => {
    const aoAbortar = () => {
      clearTimeout(timer)
      resolve(false)
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', aoAbortar)
      resolve(true)
    }, ms)
    signal?.addEventListener('abort', aoAbortar, { once: true })
  })
}

/**
 * Consulta `tentar()` a cada `intervaloMs` (a primeira consulta também espera
 * o intervalo) até `pronto(resultado)` ser verdadeiro, o prazo estourar ou o
 * sinal ser abortado.
 *
 * Falha de `tentar()` não interrompe: conta como tentativa e segue. `aoFalhar`
 * é chamado só na PRIMEIRA falha de cada sequência (uma resposta boa zera a
 * sequência), para a tela não repetir o mesmo aviso a cada tentativa.
 *
 * Depois de abortado, nada mais é chamado: nem `pronto`, nem `aoFalhar`. O
 * resultado é `{ fim: 'cancelado' }`, e quem chama não deve mexer em estado.
 *
 * @template T
 * @param {{
 *   tentar: () => Promise<T>,
 *   pronto: (resultado: T) => boolean,
 *   intervaloMs: number,
 *   prazoMs: number,
 *   signal?: AbortSignal,
 *   aoFalhar?: (erro: unknown) => void,
 *   agora?: () => number,
 *   dormir?: (ms: number, signal?: AbortSignal) => Promise<boolean>,
 * }} opcoes
 * @returns {Promise<{ fim: 'pronto' | 'prazo' | 'cancelado', ultimo?: T, tentativas: number }>}
 */
export async function pollAte({
  tentar,
  pronto,
  intervaloMs,
  prazoMs,
  signal,
  aoFalhar,
  agora = Date.now,
  dormir = esperar,
}) {
  const inicio = agora()
  let falhasSeguidas = 0
  let tentativas = 0
  let ultimo

  for (;;) {
    const dormiu = await dormir(intervaloMs, signal)
    if (!dormiu || signal?.aborted) return { fim: 'cancelado', ultimo, tentativas }
    if (agora() - inicio > prazoMs) return { fim: 'prazo', ultimo, tentativas }

    tentativas += 1
    try {
      const resultado = await tentar()
      if (signal?.aborted) return { fim: 'cancelado', ultimo, tentativas }
      falhasSeguidas = 0
      ultimo = resultado
      if (pronto(resultado)) return { fim: 'pronto', ultimo, tentativas }
    } catch (erro) {
      if (signal?.aborted) return { fim: 'cancelado', ultimo, tentativas }
      falhasSeguidas += 1
      if (falhasSeguidas === 1) aoFalhar?.(erro)
    }
  }
}
