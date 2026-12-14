// O `test` do E2E com o rótulo de rastreio do custo de IA (fe#263,
// adapt2learn#687): cada pedido do navegador à API leva
// `X-A2L-Rastreio: cenario=e2e; rodada=<id do run>; etapa=<nome do teste>`,
// para o custo de cada teste aparecer em Custo de IA → Rastreio. Só os
// pedidos a /api/: o Firebase, o jogo e o bundle seguem sem o header (um
// header novo num pedido ao Firebase pediria preflight de CORS).
//
// Os specs importam `test` e `expect` daqui, e não de '@playwright/test'.
import { expect, test as base } from '@playwright/test'
import { ehPedidoDaApi, HEADER_DO_RASTREIO, rotuloDoTeste } from '../scripts/e2e/rastreio.mjs'

export const test = base.extend({
  rotuloDoRastreio: [
    async ({ page }, use, testInfo) => {
      const rotulo = rotuloDoTeste(testInfo.titlePath.slice(1), process.env.GITHUB_RUN_ID)
      await page.route(ehPedidoDaApi, route =>
        route.fallback({
          headers: { ...route.request().headers(), [HEADER_DO_RASTREIO]: rotulo },
        })
      )
      await use(rotulo)
    },
    { auto: true },
  ],
})

export { expect }
