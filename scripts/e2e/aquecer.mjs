// Aquecimento do backend da homologação antes do E2E (front #114).
//
// O Cloud Run da homologação não tem instância mínima: depois do deploy, a
// primeira chamada paga a partida a frio, que já passou dos 20 s do login em
// e2e/apoio.js. Aqui uma rota pública e barata (GET /api/schools, pela mesma
// reescrita do Hosting que o app usa) é chamada até responder 2xx, com teto.
// Não aumentamos o timeout de todo expect: isso esconderia lentidão real.
//
// O log só traz status e tempo, nunca o corpo da resposta.

import { pathToFileURL } from 'node:url'

export const ROTA_DO_AQUECIMENTO = '/api/schools'

/** URL que o aquecimento chama, a partir da base do E2E. */
export function urlDoAquecimento(base) {
  const u = new URL(base)
  if (u.protocol !== 'https:' && u.hostname !== 'localhost' && u.hostname !== '127.0.0.1') {
    throw new Error('a URL do E2E precisa ser https')
  }
  return new URL(ROTA_DO_AQUECIMENTO, u).toString()
}

/**
 * Chama `url` até responder 2xx ou estourar `limiteMs`. Nunca rejeita: devolve
 * o resultado para quem chama decidir. Cada tentativa tem o próprio teto
 * (`tentativaMs`), para uma conexão pendurada não comer o limite inteiro.
 * @returns {Promise<{ok: boolean, tentativas: number, ms: number, ultimo: string}>}
 */
export async function aquecer({
  url,
  fetchFn = fetch,
  agora = Date.now,
  esperar = ms => new Promise(r => setTimeout(r, ms)),
  limiteMs = 90_000,
  intervaloMs = 3_000,
  tentativaMs = 30_000,
  aoTentar = () => {},
}) {
  const inicio = agora()
  let tentativas = 0
  let ultimo = 'nenhuma tentativa'
  while (true) {
    tentativas += 1
    const restante = limiteMs - (agora() - inicio)
    try {
      const resp = await fetchFn(url, {
        method: 'GET',
        signal: AbortSignal.timeout(Math.max(1, Math.min(tentativaMs, restante))),
      })
      ultimo = `HTTP ${resp.status}`
      if (resp.ok) {
        const ms = agora() - inicio
        aoTentar({ tentativas, ultimo, ms })
        return { ok: true, tentativas, ms, ultimo }
      }
    } catch (err) {
      ultimo = err?.name === 'TimeoutError' ? 'sem resposta no prazo da tentativa' : 'falha de rede'
    }
    const ms = agora() - inicio
    aoTentar({ tentativas, ultimo, ms })
    if (ms + intervaloMs >= limiteMs) return { ok: false, tentativas, ms, ultimo }
    await esperar(intervaloMs)
  }
}

/** Linha de log do resultado. Só status e tempo. */
export function resumoDoAquecimento({ ok, tentativas, ms, ultimo }) {
  const s = (ms / 1000).toFixed(1)
  return ok
    ? `backend da homologação respondeu em ${s} s (${tentativas} tentativa(s))`
    : `backend da homologação não respondeu em ${s} s (${tentativas} tentativa(s), última: ${ultimo})`
}

// Linha de comando: node scripts/e2e/aquecer.mjs (lê E2E_BASE_URL).
// Sai com 0 mesmo sem resposta: o aviso fica no log, e o Playwright mostra a
// falha real logo depois.
if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const url = urlDoAquecimento(process.env.E2E_BASE_URL ?? '')
  const r = await aquecer({
    url,
    aoTentar: ({ tentativas, ultimo, ms }) =>
      console.log(`tentativa ${tentativas}: ${ultimo} (${(ms / 1000).toFixed(1)} s)`),
  })
  const linha = resumoDoAquecimento(r)
  console.log(r.ok ? linha : `::warning::${linha}`)
}
