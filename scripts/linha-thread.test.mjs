// front #256 (par de adapt2learn#659): a linha Thread na PR, na auditoria e na
// liberação. Os mesmos casos de tests/test_linha_thread.py do backend. Tudo
// sintético.
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import {
  mesmaThread,
  principal,
  problemasDaAuditoria,
  problemasDaLiberacao,
  problemasDaPr,
  threadDoTexto,
} from './linha-thread.mjs'

const CORPO_PR = `<!-- claude-projects-attribution: {} -->
_Requested by alguém_

Thread: Guardião da linha

## O que muda
`

describe('threadDoTexto', () => {
  it.each([
    ['Thread: Guardião da linha', 'Guardião da linha'],
    [
      '**Thread:** Implantar a nova estrutura do time (coordena; não implementa)',
      'Implantar a nova estrutura do time',
    ],
    ['**Thread**: Backend', 'Backend'],
    ['- Thread: `Frontend`', 'Frontend'],
    ['texto\n  Thread:   QA e revisor  \nmais', 'QA e revisor'],
  ])('%j → %s', (texto, nome) => {
    expect(threadDoTexto(texto)).toBe(nome)
  })

  it.each([
    [null],
    [''],
    ['sem linha nenhuma'],
    ['<!-- Thread: escondida -->'],
    ['```\nThread: no bloco\n```'],
    ['A Thread: no meio da frase não vale'],
    ['Thread:'],
    ['Thread:   '],
  ])('sem linha visível: %j', texto => {
    expect(threadDoTexto(texto)).toBeNull()
  })
})

it('mesmaThread ignora caixa e espaço', () => {
  expect(mesmaThread('Guardião  da Linha', 'guardião da linha')).toBe(true)
  expect(mesmaThread('Backend', 'Frontend')).toBe(false)
  expect(mesmaThread(null, 'Backend')).toBe(false)
})

it('PR com e sem linha; PR de bot passa', () => {
  expect(problemasDaPr(CORPO_PR)).toEqual([])
  const problemas = problemasDaPr('## O que muda\nnada')
  expect(problemas).toHaveLength(1)
  expect(problemas[0]).toContain('Thread: <nome')
  expect(problemasDaPr(null, true)).toEqual([])
})

describe('auditoria', () => {
  it('de outra thread passa', () => {
    const c = '## Auditoria externa (QA/revisor)\n\nThread: QA e revisor\n\nSha `abc`.'
    expect(problemasDaAuditoria(CORPO_PR, c)).toEqual([])
  })

  it('da mesma thread reprova (P7)', () => {
    const [p, ...resto] = problemasDaAuditoria(
      CORPO_PR,
      '## Auditoria externa\n\nThread: guardião da linha'
    )
    expect(resto).toEqual([])
    expect(p).toContain('P7')
  })

  it('sem thread, ou PR sem thread, reprova', () => {
    expect(problemasDaAuditoria(CORPO_PR, '## Auditoria externa\n\nok')).toHaveLength(1)
    expect(problemasDaAuditoria('sem linha', '## Auditoria externa\nThread: QA')).toHaveLength(1)
  })

  it('comentário que não é auditoria não é conferido', () => {
    expect(problemasDaAuditoria(CORPO_PR, 'Thread: guardião da linha\nvalendo')).toEqual([])
  })
})

const ISSUE = '**Valor:** x\n\n**Thread:** Produto (abriu a issue)\n'

describe('liberação', () => {
  it('por outra thread passa', () => {
    const c = [{ body: 'Liberada pelo coordenador.\n\nThread: Guardião da linha' }]
    expect(problemasDaLiberacao(ISSUE, c)).toEqual([])
  })

  it('sem comentário de liberação reprova', () => {
    const [p] = problemasDaLiberacao(ISSUE, [{ body: 'Thread: Backend\nComecei.' }])
    expect(p).toContain('sem comentário de liberação')
  })

  it('pela thread que abriu reprova (P1)', () => {
    const [p] = problemasDaLiberacao(ISSUE, [{ body: 'Libero esta.\nThread: produto' }])
    expect(p).toContain('mesma thread que a abriu')
  })

  it('vale a última liberação', () => {
    const c = [
      { body: 'Libero.\nThread: Produto' },
      { body: 'Liberada de fato.\nThread: Coordenador' },
    ]
    expect(problemasDaLiberacao(ISSUE, c)).toEqual([])
  })
})

describe('principal (linha de comando)', () => {
  const pastas = []
  afterEach(() => {
    while (pastas.length) rmSync(pastas.pop(), { recursive: true, force: true })
  })
  const arquivo = (nome, dados) => {
    const p = mkdtempSync(join(tmpdir(), 'linha-thread-'))
    pastas.push(p)
    const caminho = join(p, nome)
    writeFileSync(caminho, typeof dados === 'string' ? dados : JSON.stringify(dados))
    return caminho
  }
  const rodar = argv => {
    const linhas = []
    const codigo = principal(argv, l => linhas.push(l))
    return { codigo, saida: linhas.join('\n') }
  }

  it('pr: passa com a linha, reprova sem ela com ::error', () => {
    const ok = arquivo('e.json', { pull_request: { body: CORPO_PR, user: { type: 'User' } } })
    expect(rodar(['pr', '--evento', ok]).codigo).toBe(0)
    const ruim = arquivo('e.json', { pull_request: { body: 'nada', user: { type: 'User' } } })
    const r = rodar(['pr', '--evento', ruim])
    expect(r.codigo).toBe(1)
    expect(r.saida).toContain('::error title=corpo da PR::')
  })

  it('auditoria: só em comentário de PR', () => {
    const comment = { body: '## Auditoria externa\nThread: guardião da linha' }
    const emIssue = arquivo('e.json', { issue: { body: CORPO_PR }, comment })
    expect(rodar(['auditoria', '--evento', emIssue]).codigo).toBe(0)
    const emPr = arquivo('e.json', { issue: { body: CORPO_PR, pull_request: {} }, comment })
    expect(rodar(['auditoria', '--evento', emPr]).codigo).toBe(1)
  })

  it('liberação: reprova e grava o comentário a postar', () => {
    const evento = arquivo('e.json', {
      label: { name: 'pronto-para-implementar' },
      issue: { body: ISSUE },
    })
    const comentarios = arquivo('c.json', '[]')
    const saida = join(pastas[pastas.length - 1], 'saida.md')
    const r = rodar([
      'liberacao',
      '--evento',
      evento,
      '--comentarios',
      comentarios,
      '--saida',
      saida,
    ])
    expect(r.codigo).toBe(1)
    expect(readFileSync(saida, 'utf8')).toContain('Thread: <nome de quem liberou>')
  })

  it('liberação: outro rótulo não é conferido', () => {
    const evento = arquivo('e.json', { label: { name: 'triagem' }, issue: { body: ISSUE } })
    expect(rodar(['liberacao', '--evento', evento]).codigo).toBe(0)
  })

  it('uso errado sai 2', () => {
    expect(rodar([]).codigo).toBe(2)
    expect(rodar(['outro', '--evento', 'x']).codigo).toBe(2)
  })

  it('nunca imprime o corpo da PR', () => {
    const corpo = 'segredoSintetico123\n## sem linha'
    const ruim = arquivo('e.json', { pull_request: { body: corpo, user: { type: 'User' } } })
    expect(rodar(['pr', '--evento', ruim]).saida).not.toContain('segredoSintetico123')
  })
})
