// Partida no jogo de mentira (front #202, adapt2learn#473): o aluno sintético
// abre o jogo da semente pelo caminho normal e o jogo joga uma partida curta
// pela API, como um jogo real (buscar item, mostrar alternativa, responder,
// registrar evento). A página marca cada chamada e cada alternativa com
// data-testid (MARCAS_DA_PARTIDA), e o teste reprova se alguma chamada não
// voltar 2xx, alguma alternativa não for numérica ou a partida não terminar.
//
// Enquanto a adapt2learn#473 não estiver na homologação (jogo fora da lista ou
// página sem a marca da partida), o teste é pulado com aviso, sem ficar vermelho.
import { expect, test } from '@playwright/test'
import { abrirJogo, entrar } from './apoio.js'
import {
  JOGO_DA_PARTIDA,
  MARCAS_DA_PARTIDA,
  problemasDaPartida,
  problemasDaUrlDoJogo,
} from '../scripts/e2e/regras.mjs'

const PRAZO_DA_PARTIDA_MS = 60_000

test.describe('partida no jogo de mentira', () => {
  test('o jogo joga uma partida pela API, tudo 2xx e alternativa numérica', async ({ page }) => {
    test.setTimeout(150_000)
    const preferido = process.env.E2E_JOGO_PARTIDA_ID || JOGO_DA_PARTIDA
    await entrar(page, 'aluno')

    const aberto = await abrirJogo(page, preferido)
    if (!aberto) {
      test.info().annotations.push({
        type: 'aviso',
        description: `${preferido} não está na lista do aluno: adapt2learn#473 ainda não está na homologação`,
      })
      test.skip(true, 'jogo de mentira da partida ausente')
      return
    }
    expect(aberto.resposta.status(), 'a página do jogo respondeu com erro').toBeLessThan(400)
    expect(problemasDaUrlDoJogo(aberto.resposta.url(), aberto.jogo.id)).toEqual([])

    const partida = page.locator(MARCAS_DA_PARTIDA.partida)
    const temPartida = await partida
      .waitFor({ state: 'attached', timeout: 15_000 })
      .then(() => true)
      .catch(() => false)
    if (!temPartida) {
      test.info().annotations.push({
        type: 'aviso',
        description:
          'a página do jogo não tem a marca da partida: adapt2learn#473 ainda não está na homologação',
      })
      test.skip(true, 'jogo de mentira ainda estático')
      return
    }

    // Espera sair de "jogando" (terminada ou falhou), até o prazo.
    await expect
      .poll(async () => (await partida.getAttribute('data-estado')) ?? null, {
        timeout: PRAZO_DA_PARTIDA_MS,
        intervals: [500, 1000, 2000],
      })
      .not.toBe('jogando')
      .catch(() => {})

    const leitura = {
      estado: await partida.getAttribute('data-estado'),
      chamadas: await page.locator(MARCAS_DA_PARTIDA.chamada).evaluateAll(els =>
        els.map(e => ({
          metodo: e.getAttribute('data-metodo'),
          rota: e.getAttribute('data-rota'),
          status: e.getAttribute('data-status'),
        }))
      ),
      alternativas: await page
        .locator(MARCAS_DA_PARTIDA.alternativa)
        .evaluateAll(els => els.map(e => (e.textContent ?? '').trim())),
      marcouNaoNumerica: (await page.locator(MARCAS_DA_PARTIDA.naoNumerica).count()) > 0,
    }
    expect(problemasDaPartida(leitura)).toEqual([])
  })
})
