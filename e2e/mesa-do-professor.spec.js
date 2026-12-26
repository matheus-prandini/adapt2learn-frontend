// Mesa do professor (front #225): os fluxos novos do professor sintético sobre
// o que a semente grava para ele (adapt2learn#575): o painel da turma com a
// seta da semana e a ficha das 8 semanas (#214), Explorar o documento com a
// grade, a turma e o mapa (#216), corrigir e classificar uma questão (#214),
// a BNCC do ano (#224) e a IA do professor (#218).
//
// Antes do Playwright, o job regrava o documento da mesa e as turmas da
// semente com as semanas contadas da hora do E2E
// (scripts/preparar_mesa_do_professor.py, no backend): a ficha e a seta não
// dependem de quando a semente rodou, e a correção e a classificação que este
// teste grava voltam ao que eram. Por isso o teste não pula quando falta o
// documento: falha dizendo o que faltou.
//
// A IA é externa e gasta crédito: os testes de IA afirmam o fluxo (status,
// rótulo e resposta não vazia), nunca o texto, e pulam com o motivo quando o
// provedor está fora, a cota acabou ou o orçamento da escola esgotou
// (motivoParaPularIa). Gerar questões de verdade só com E2E_IA_GERAR=on.
import { expect, test } from './rastreio.js'
import { entrar } from './apoio.js'
import {
  MESA_DA_SEMENTE as MESA,
  bloomAlternado,
  enunciadoAlternado,
  motivoParaPularIa,
} from '../scripts/e2e/regras.mjs'

const caminhoDe = r => new URL(r.url()).pathname

/**
 * Prazo das chamadas que vão ao modelo (front #246). Medido nos lotes de
 * 12/12: o teste "perguntar ao documento" inteiro leva de 6 a 8 s quando a IA
 * responde, e as duas falhas do dia pararam no teto de 20 s do
 * `actionTimeout` (uma delas numa rota sem IA), o que aponta para instância
 * fria ou fila no provedor, e não para defeito. O backend não põe prazo
 * próprio na chamada ao modelo; 90 s dá folga para a instância fria sem
 * deixar o lote parado minutos numa rota travada.
 */
const PRAZO_DA_IA_MS = 90_000

/** Espera a resposta da API que casa com o método e o caminho. */
function respostaDe(page, metodo, padrao, { timeout } = {}) {
  return page.waitForResponse(
    r => r.request().method() === metodo && padrao.test(caminhoDe(r)),
    timeout ? { timeout } : undefined
  )
}

/** Como `respostaDe`, com o prazo das chamadas ao modelo, e o teste ganha esse tempo. */
function respostaDaIa(page, metodo, padrao) {
  test.setTimeout(test.info().timeout + PRAZO_DA_IA_MS)
  return respostaDe(page, metodo, padrao, { timeout: PRAZO_DA_IA_MS })
}

/** Pula o teste se a resposta da IA não é defeito da plataforma; senão confere 2xx. */
async function conferirIa(resposta, rota) {
  const corpo = await resposta.json().catch(() => null)
  const motivo = motivoParaPularIa(resposta.status(), corpo)
  test.skip(motivo !== null, `${rota}: ${motivo}`)
  expect(resposta.status(), rota).toBeLessThan(300)
}

/** Do login até a grade do documento da mesa, pela lista da área de criação. */
async function abrirExplorar(page) {
  await entrar(page, 'professor')
  await page.goto('/creation')
  await page.getByRole('tab', { name: 'Documentos' }).click()
  const cartao = page.locator('[role="button"].a2l-card').filter({ hasText: MESA.documento })
  const temDocumento = await cartao
    .first()
    .waitFor({ timeout: 20_000 })
    .then(() => true)
    .catch(() => false)
  if (!temDocumento) {
    throw new Error(
      `o professor sintético não tem o documento "${MESA.documento}": o preparo da mesa ` +
        '(scripts/preparar_mesa_do_professor.py, no backend) não rodou antes do E2E'
    )
  }
  await cartao.first().click()
  const grade = respostaDe(page, 'GET', /^\/api\/documents\/[^/]+\/explorar$/)
  await page.getByRole('button', { name: 'Explorar', exact: true }).click()
  await expect(page).toHaveURL(url =>
    new URL(url).pathname.endsWith(`/documento/${MESA.documentoId}/explorar`)
  )
  expect((await grade).status(), 'GET /documents/{id}/explorar').toBe(200)
  await expect(page.getByRole('heading', { name: 'Explorar o documento' })).toBeVisible()
}

/** A linha da habilidade na grade (a tabela larga do desktop). */
const linhaDa = (page, codigo) =>
  page
    .getByRole('table', { name: /Questões do documento por habilidade/ })
    .getByRole('row')
    .filter({ has: page.getByRole('rowheader').filter({ hasText: codigo }) })

/**
 * Abre /turma e escolhe a turma pelo nome. A tela já abre o painel da primeira
 * turma ativa (pode ser uma "E2E …" de outra execução, ou esta mesma): por isso
 * as respostas do painel são anotadas desde antes da navegação, e o teste
 * espera a da turma escolhida, tenha ela vindo antes ou depois da escolha.
 */
/**
 * Escolhe a turma pelo nome, com ou sem a série entre parênteses. Ao contrário
 * de escolherOpcao, não cai na primeira opção: na homologação a primeira
 * costuma ser uma turma "E2E <run>" vazia, e o teste passaria a olhar a turma
 * errada.
 */
async function escolherTurma(select, turma) {
  await expect(select).toBeEnabled()
  // A lista de turmas chega depois do select (na BNCC ele já nasce com "Sem
  // turma"): espera a opção aparecer em vez de ler a lista uma vez só.
  let valor = ''
  await expect
    .poll(
      async () => {
        const opcoes = await select
          .locator('option')
          .evaluateAll(os => os.map(o => ({ valor: o.value, texto: o.textContent?.trim() ?? '' })))
        const alvo = opcoes.find(
          o => o.valor && (o.texto === turma || o.texto.startsWith(`${turma} (`))
        )
        valor = alvo?.valor ?? ''
        return Boolean(valor)
      },
      {
        timeout: 20_000,
        message: `a turma "${turma}" da semente não está no select; rode o preparo`,
      }
    )
    .toBe(true)
  await select.selectOption(valor)
  return valor
}

async function abrirPainelDa(page, turma) {
  const statusDoPainel = new Map()
  page.on('response', r => {
    const m = /^\/api\/classes\/([^/]+)\/painel$/.exec(caminhoDe(r))
    if (m && r.request().method() === 'GET')
      statusDoPainel.set(decodeURIComponent(m[1]), r.status())
  })
  await page.goto('/turma')
  await expect(page.getByRole('heading', { name: 'Minha turma' })).toBeVisible()
  const select = page.getByLabel('Turma', { exact: true })
  // A tela escolhe sozinha uma turma padrão quando a lista chega (a última vista
  // ou a mais recente, que na homologação costuma ser uma "E2E <run>" vazia), e
  // essa escolha pode chegar depois da nossa. Então escolhe de novo até a turma
  // pedida ficar no select com o painel dela carregado.
  let id = ''
  await expect(async () => {
    id = await escolherTurma(select, turma)
    await expect
      .poll(() => statusDoPainel.get(id), {
        timeout: 15_000,
        message: `GET /classes/{id}/painel de ${turma}`,
      })
      .toBe(200)
    await expect(select).toHaveValue(id, { timeout: 2_000 })
    await expect(page.locator('.a2l-stat').filter({ hasText: 'Acerto da turma' })).toBeVisible({
      timeout: 5_000,
    })
    await expect(select).toHaveValue(id, { timeout: 1_000 })
  }).toPass({ timeout: 60_000, intervals: [1_000, 2_000, 4_000] })
}

test.describe('mesa do professor', () => {
  test('painel da turma: acerto com a seta da semana e a ficha das 8 semanas', async ({ page }) => {
    await entrar(page, 'professor')
    await abrirPainelDa(page, MESA.turma)

    await test.step('a seta compara a semana com a anterior', async () => {
      const acerto = page.locator('.a2l-stat').filter({ hasText: 'Acerto da turma' })
      await expect(acerto).toBeVisible()
      // Com as 8 semanas do preparo, a semana anterior tem base: a seta aparece
      // (o título diz quanto subiu ou caiu), e não "pouca atividade".
      await expect(acerto.locator('[title$="semana anterior"]')).toBeVisible()
      await expect(acerto.getByText('pouca atividade para comparar')).toHaveCount(0)
    })

    await test.step('o nome do aluno abre a ficha com as 8 semanas', async () => {
      const alunos = page
        .locator('.a2l-card')
        .filter({ has: page.getByRole('heading', { name: 'Alunos', exact: true }) })
      const ficha = respostaDe(page, 'GET', /^\/api\/classes\/[^/]+\/alunos\/[^/]+$/)
      // O 2º aluno da turma joga com regularidade (PERFIS_DE_JOGO da semente).
      await alunos.getByRole('link', { name: /6A 02/ }).click()
      expect((await ficha).status(), 'GET /classes/{id}/alunos/{id}').toBe(200)
      await expect(page).toHaveURL(/\/turma\/[^/]+\/aluno\/[^/]+$/)
      const semanas = page.locator('.a2l-stat').filter({ hasText: 'Semanas com jogo' })
      await expect(semanas.locator('.a2l-stat__value')).toHaveText('8 de 8')
      await expect(page.getByRole('heading', { name: 'Acerto por semana' })).toBeVisible()
      // "Por habilidade" é o cartão de antes da adapt2learn#896.
      await expect(
        page.getByRole('heading', { name: /^(Mapa de habilidades|Por habilidade)$/ })
      ).toBeVisible()
      await expect(page.getByText('Nenhum jogo nas últimas 8 semanas')).toHaveCount(0)
    })
  })

  test('IA do professor: como aplicar com a turma, no painel', async ({ page }) => {
    await entrar(page, 'professor')
    await abrirPainelDa(page, MESA.turma)
    const cartao = page
      .locator('.a2l-card')
      .filter({ has: page.getByRole('heading', { name: 'Como aplicar com a turma' }) })
    await expect(cartao, 'o roteiro por IA não aparece: ia_do_professor desligado?').toBeVisible()
    const resposta = respostaDaIa(page, 'POST', /^\/api\/classes\/[^/]+\/como-aplicar$/)
    await cartao.getByRole('button', { name: 'Montar roteiro' }).click()
    await conferirIa(await resposta, 'POST /classes/{id}/como-aplicar')
    // O texto é da IA: confere só que o roteiro chegou, com rótulo e blocos.
    await expect(cartao.locator('.a2l-badge').first()).toBeVisible()
    await expect(cartao.locator('ol > li').first()).toBeVisible()
  })

  test('Explorar o documento: grade com buracos, acerto da turma e mapa de conceitos', async ({
    page,
  }) => {
    await abrirExplorar(page)

    await test.step('a grade: habilidade × dificuldade, com buracos', async () => {
      await expect(page.locator('.a2l-stat').filter({ hasText: 'Buracos' })).toBeVisible()
      const cheia = linhaDa(page, MESA.habilidadeCheia)
      await expect(cheia).toHaveCount(1)
      await expect(cheia.getByRole('button', { name: /Ver as questões$/ })).toHaveCount(3)
      const comBuraco = linhaDa(page, MESA.habilidadeComBuraco)
      await expect(comBuraco.getByRole('button', { name: /Ver as questões$/ })).toHaveCount(1)
      await expect(comBuraco.getByText(/^sem questão (média|difícil)$/)).toHaveCount(2)
      await expect(linhaDa(page, MESA.habilidadeSemQuestao)).toHaveCount(1)
    })

    await test.step('a turma pinta o acerto nas habilidades que casam', async () => {
      const grade = respostaDe(page, 'GET', /^\/api\/documents\/[^/]+\/explorar$/)
      await escolherTurma(page.getByLabel('Ver o acerto de uma turma'), MESA.turma)
      const r = await grade
      expect(r.status(), 'GET /documents/{id}/explorar?class_id').toBe(200)
      expect(new URL(r.url()).searchParams.get('class_id')).toBeTruthy()
      await expect(page.getByRole('columnheader', { name: `Turma ${MESA.turma}` })).toBeVisible()
      // A turma do 6º ano praticou EF06MA01: a célula da turma tem o percentual.
      await expect(linhaDa(page, MESA.habilidadeCheia).getByText(/\d+%/).first()).toBeVisible()
    })

    await test.step('o mapa de conceitos abre com os conceitos do documento', async () => {
      const mapa = respostaDe(page, 'GET', /^\/api\/documents\/[^/]+\/mapa$/)
      await page.getByRole('button', { name: 'Ver mapa de conceitos' }).click()
      expect((await mapa).status(), 'GET /documents/{id}/mapa').toBe(200)
      const regiao = page.getByRole('region', { name: 'Mapa de conceitos' })
      await expect(regiao).toBeVisible()
      await expect(regiao.getByText('Valor posicional').first()).toBeVisible()
      await expect(regiao.getByText('Porcentagem').first()).toBeVisible()
    })
  })

  test('questão do documento: corrigir o enunciado e ajustar a classificação', async ({ page }) => {
    await abrirExplorar(page)

    const exemplos = respostaDe(page, 'GET', /^\/api\/documents\/[^/]+\/examples$/)
    await linhaDa(page, MESA.habilidadeCheia)
      .getByRole('button', { name: /fácil\. Ver as questões$/ })
      .click()
    expect((await exemplos).status(), 'GET /documents/{id}/examples').toBe(200)
    const celula = page.getByRole('region', { name: `Questões de ${MESA.habilidadeCheia} · Fácil` })
    await expect(celula).toBeVisible()
    const questao = celula.locator('details').first()
    await questao.locator('summary').click()

    await test.step('corrigir questão: o enunciado muda e a questão fica marcada', async () => {
      await questao.getByRole('button', { name: 'Corrigir questão' }).click()
      const dialogo = page.getByRole('dialog', { name: 'Corrigir questão' })
      const enunciado = dialogo.getByLabel('Enunciado')
      const novo = enunciadoAlternado(await enunciado.inputValue())
      await enunciado.fill(novo)
      const resposta = respostaDe(page, 'PATCH', /^\/api\/documents\/[^/]+\/examples\/[^/]+$/)
      await dialogo.getByRole('button', { name: 'Salvar correção' }).click()
      expect((await resposta).status(), 'PATCH /documents/{id}/examples/{id}').toBeLessThan(300)
      await expect(dialogo).toHaveCount(0)
      await expect(page.getByText('Questão corrigida.')).toBeVisible()
      await expect(questao.locator('summary')).toContainText(novo)
      await expect(questao.getByText('Corrigida por você')).toBeVisible()
    })

    await test.step('ajustar a classificação: o Bloom muda e fica "Ajustada por você"', async () => {
      await questao.getByRole('button', { name: 'Ajustar', exact: true }).click()
      const dialogo = page.getByRole('dialog', { name: 'Ajustar classificação' })
      const bloom = dialogo.getByLabel('Nível de Bloom')
      await bloom.selectOption(bloomAlternado(await bloom.inputValue()))
      const resposta = respostaDe(
        page,
        'PUT',
        /^\/api\/documents\/[^/]+\/examples\/[^/]+\/classificacao$/
      )
      await dialogo.getByRole('button', { name: 'Salvar classificação' }).click()
      expect(
        (await resposta).status(),
        'PUT /documents/{id}/examples/{id}/classificacao'
      ).toBeLessThan(300)
      await expect(dialogo).toHaveCount(0)
      await expect(page.getByText('Classificação ajustada.')).toBeVisible()
      await expect(questao.getByText('Ajustada por você')).toBeVisible()
    })
  })

  test('IA do professor: perguntar ao documento e o botão de gerar no buraco', async ({ page }) => {
    await abrirExplorar(page)
    const painel = page
      .locator('.a2l-card')
      .filter({ has: page.getByRole('heading', { name: 'Perguntar ao documento' }) })
    await expect(painel, 'o painel da IA não aparece: ia_do_professor desligado?').toBeVisible()

    await test.step('gerar: o buraco da grade oferece gerar com IA', async () => {
      const gerar = linhaDa(page, MESA.habilidadeComBuraco).getByRole('button', {
        name: new RegExp(`^Gerar \\d com IA para ${MESA.habilidadeComBuraco},`),
      })
      await expect(gerar.first()).toBeVisible()
      // Gerar de verdade custa crédito, demora e enche o buraco até o próximo
      // preparo: só com E2E_IA_GERAR=on (o lote não liga).
      if (process.env.E2E_IA_GERAR === 'on') {
        const resposta = respostaDaIa(page, 'POST', /^\/api\/documents\/[^/]+\/gerar$/)
        await gerar.first().click()
        await conferirIa(await resposta, 'POST /documents/{id}/gerar')
        await expect(page.getByRole('status').first()).toBeVisible()
      } else {
        test.info().annotations.push({
          type: 'sem IA',
          description: 'gerar questões não foi pedido (E2E_IA_GERAR desligado)',
        })
      }
    })

    await test.step('perguntar: a resposta chega com o rótulo, sem conferir o texto', async () => {
      await painel.getByLabel('Sua pergunta').fill('Quanto vale o algarismo 4 em 2450?')
      const resposta = respostaDaIa(page, 'POST', /^\/api\/documents\/[^/]+\/perguntar$/)
      await painel.getByRole('button', { name: 'Perguntar' }).click()
      await conferirIa(await resposta, 'POST /documents/{id}/perguntar')
      await expect(painel.locator('.a2l-badge').first()).toBeVisible()
      await expect(painel.locator('[aria-live="polite"] p').nth(1)).not.toBeEmpty()
      await expect(painel.getByText(/de \d+ pedidos? de IA hoje/)).toBeVisible()
    })
  })

  test('BNCC do ano: a habilidade da turma mostra as questões e leva ao documento', async ({
    page,
  }) => {
    await entrar(page, 'professor')
    await page.getByRole('heading', { name: 'BNCC do ano', exact: true }).click()
    await expect(page).toHaveURL(url => new URL(url).pathname === '/bncc')
    await expect(page.getByRole('heading', { name: 'BNCC do ano', level: 1 })).toBeVisible()
    await expect(page.getByLabel('Ano')).toHaveValue('EF06')
    await expect(page.getByLabel('Disciplina')).toHaveValue('matematica')

    // Só a resposta pedida com a turma: a do ano sem turma pode chegar depois.
    const comTurma = page.waitForResponse(
      r =>
        r.request().method() === 'GET' &&
        caminhoDe(r) === '/api/bncc' &&
        Boolean(new URL(r.url()).searchParams.get('class_id'))
    )
    await escolherTurma(page.getByLabel('Turma', { exact: true }), MESA.turma)
    expect((await comTurma).status(), 'GET /bncc?class_id').toBe(200)

    const cartao = page.locator('.a2l-card').filter({
      has: page.getByRole('button', { name: `Copiar o código ${MESA.habilidadeCheia}` }),
    })
    await expect(cartao).toHaveCount(1)
    await expect(cartao.getByText(/nos documentos da escola/)).toBeVisible()
    await expect(cartao.getByText(/^Turma:/)).toBeVisible()
    const link = cartao.getByRole('link', {
      name: new RegExp(MESA.documento.replace(/[().]/g, '\\$&')),
    })
    await expect(link).toBeVisible()
    await link.click()
    await expect(page).toHaveURL(url =>
      new URL(url).pathname.endsWith(`/documento/${MESA.documentoId}/explorar`)
    )
    await expect(page.getByRole('heading', { name: 'Explorar o documento' })).toBeVisible()
  })
})
