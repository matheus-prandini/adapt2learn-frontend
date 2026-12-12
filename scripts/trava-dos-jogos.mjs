#!/usr/bin/env node
/**
 * Trava do deploy de produção da SPA enquanto os jogos não estão prontos para
 * sair do Hosting (adapt2learn#184, passo 4; ADR 0009 do backend, §4).
 *
 * Desde a front #81 o build não leva mais `public/games`: `/games/**` cai sempre
 * na `serveGame`, e o jogo abre pela pasta versionada `games/<id>/<versao>/`
 * (com recuo para o apelido). Publicar esse build em produção antes de duas
 * coisas estarem lá quebra jogo de aluno:
 *
 * 1. a versão ativa de cada jogo copiada para a pasta versionada, com o
 *    marcador `.publicada` (o `copiar_versoes_ativas.yml`);
 * 2. a `serveGame` versionada (a da #76) no ar, que é quem serve essa pasta.
 *
 * Esta trava confere as duas, só lendo: lista o bucket (sem baixar nada) e, para
 * cada jogo com a versão ativa copiada, faz um HEAD em
 * `<site>/games/<id>/<versao>/`. As pastas de versão nunca estiveram no Hosting,
 * então essa resposta vem da `serveGame`: 2xx só se ela é a versionada e a cópia
 * existe. Um jogo que não passa bloqueia o deploy inteiro.
 *
 * E o arquivo grande (fe#234): a resposta da function tem teto de 32 MiB, e um
 * `build.wasm` maior chega cortado (o jogo não abre, com 200). Para cada versão
 * copiada que tem arquivo acima de 30 MiB (fora `.br`/`.gz`), a trava faz um
 * GET nele, sem seguir redirecionamento, e só passa com 302 para
 * `https://storage.googleapis.com/` (a URL assinada da #196, ligada pela
 * variável `ARQUIVO_GRANDE_POR_URL_ASSINADA` da function). O HEAD da pasta não
 * pegava isso.
 *
 * Uso: `node scripts/trava-dos-jogos.mjs --bucket <bucket> --site <https://…> [--so-arquivos-grandes]`
 * Com `--so-arquivos-grandes` (o smoke do `deploy_servegame.yml`), confere só
 * os arquivos grandes das versões publicadas, sem exigir que todo jogo esteja
 * copiado.
 * Sai 0 quando libera, 1 quando bloqueia, 2 se faltou argumento.
 */
import { execFileSync } from 'node:child_process'
import { appendFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { lerObjetos, planoDoJogo, separarPasta } from './copiar-versoes-ativas.mjs'

/** Prazo de cada HEAD, e quantas tentativas antes de dizer que não abriu. */
export const PRAZO_DA_SONDA_MS = 10_000
export const TENTATIVAS_DA_SONDA = 3

/** O mesmo `LIMITE_COM_TAMANHO` de `functions/caminho.js`: acima, só por URL assinada. */
export const LIMITE_DA_RESPOSTA = 30 * 1024 * 1024
/** Para onde a URL assinada aponta. */
export const ORIGEM_DO_STORAGE = 'https://storage.googleapis.com/'

const MOTIVO = {
  procurar: 'a versão ativa não está copiada para a pasta versionada (rode copiar_versoes_ativas)',
  'id-fora-do-padrao': 'a serveGame recusa este id: sem o Hosting, o jogo deixaria de abrir',
  'nao-abriu': 'a versão copiada não abriu pelo site (a serveGame versionada está no ar?)',
  'arquivo-grande':
    'arquivo acima de 30 MiB não sai por URL assinada e chegaria cortado ao aluno ' +
    '(variable SERVEGAME_URL_ASSINADA=on e Run do deploy_servegame; functions/README.md)',
  erro: 'não foi possível conferir',
}

/**
 * Situação de um jogo para a trava, sem rede: o que o bucket já diz.
 * @param {{ id: string, apelido: Map<string, unknown>, versoes: Map<string, { publicada: boolean, arquivos: Map<string, unknown> }> }} pasta
 * @returns {{ situacao: 'ja-copiada', versao: string } | { situacao: 'sem-apelido' | 'procurar' | 'id-fora-do-padrao' }}
 */
export function situacaoNoBucket({ id, apelido, versoes }) {
  // Sem ZIP: a trava não procura a versão, só confere se ela já foi copiada.
  const plano = planoDoJogo({ id, apelido, versoes, zips: [] })
  if (plano.situacao === 'ja-copiada') return { situacao: 'ja-copiada', versao: plano.versao }
  return { situacao: plano.situacao }
}

/**
 * Decide se o deploy sai. Libera só se há ao menos um jogo e cada jogo com
 * apelido tem a versão ativa copiada e aberta pelo site.
 * @param {{ id: string, situacao: string, versao?: string, sonda?: boolean | null, detalhe?: string }[]} jogos
 * @returns {{ libera: boolean, bloqueios: { id: string, motivo: string }[], prontos: number, ignorados: number }}
 */
export function decisaoDaTrava(jogos) {
  const bloqueios = []
  let prontos = 0
  let ignorados = 0
  for (const j of jogos) {
    if (j.situacao === 'sem-apelido') {
      // Pasta sem apelido não é servida hoje: não há jogo para quebrar.
      ignorados += 1
    } else if (j.situacao === 'ja-copiada') {
      if (j.sonda !== true) {
        bloqueios.push({ id: j.id, motivo: `${MOTIVO['nao-abriu']} (${j.versao})` })
      } else if (j.grande && j.grande.ok !== true) {
        bloqueios.push({
          id: j.id,
          motivo: `${MOTIVO['arquivo-grande']}: \`${j.grande.arquivo}\` (${j.versao})`,
        })
      } else prontos += 1
    } else {
      const motivo = MOTIVO[j.situacao] ?? MOTIVO.erro
      bloqueios.push({ id: j.id, motivo: j.detalhe ? `${motivo}: ${j.detalhe}` : motivo })
    }
  }
  if (jogos.length === 0) {
    // Lista vazia é mais provável falta de leitura no bucket do que "não há jogo".
    bloqueios.push({ id: '—', motivo: 'nenhum jogo listado no bucket' })
  }
  return { libera: bloqueios.length === 0, bloqueios, prontos, ignorados }
}

/** Resumo em Markdown para o run. */
export function resumoDaTrava({ libera, bloqueios, prontos, ignorados }) {
  const linhas = [
    `### Trava dos jogos (#184 passo 4): ${libera ? 'LIBERADO' : 'BLOQUEADO'}`,
    '',
    `Jogos prontos: ${prontos}. Ignorados (sem apelido): ${ignorados}. Bloqueios: ${bloqueios.length}.`,
  ]
  if (bloqueios.length) {
    linhas.push('', '| jogo | motivo |', '| --- | --- |')
    for (const b of bloqueios) linhas.push(`| ${b.id} | ${b.motivo} |`)
    linhas.push(
      '',
      'O build desta versão não leva os jogos: publicá-lo agora deixaria esses jogos sem abrir. ' +
        'Antes: o deploy_servegame.yml em produção e o copiar_versoes_ativas.yml com aplicar.'
    )
  }
  return linhas.join('\n')
}

/**
 * URL da sonda de uma versão, ou `null` se o site, o id ou a versão não têm o
 * formato esperado (nada de URL montada com texto arbitrário).
 */
export function urlDaSonda(site, id, versao) {
  if (!/^https:\/\/[A-Za-z0-9.-]+$/.test(site)) return null
  if (!/^[A-Za-z0-9]{1,64}$/.test(id) || !/^[0-9]{14}$/.test(versao)) return null
  return `${site}/games/${id}/${versao}/`
}

/**
 * HEAD na pasta da versão: `true` só com 2xx, sem seguir redirecionamento.
 * @param {string} url
 * @param {{ fetch?: typeof fetch, esperar?: (ms: number) => Promise<void> }} [mundo]
 */
export async function versaoAbre(url, { fetch: f = fetch, esperar } = {}) {
  const pausa = esperar ?? (ms => new Promise(r => setTimeout(r, ms)))
  for (let i = 0; i < TENTATIVAS_DA_SONDA; i++) {
    try {
      const resp = await f(url, {
        method: 'HEAD',
        redirect: 'manual',
        signal: AbortSignal.timeout(PRAZO_DA_SONDA_MS),
      })
      if (resp.status >= 200 && resp.status < 300) return true
    } catch {
      // erro de rede ou prazo: tenta de novo
    }
    if (i < TENTATIVAS_DA_SONDA - 1) await pausa(2000)
  }
  return false
}

/**
 * O maior arquivo da pasta acima do teto da resposta, fora os `.br`/`.gz` do
 * Unity (que saem com `Content-Encoding` e a function não redireciona). `null`
 * se não há nenhum. Conta o tamanho no bucket (`armazenado`, quando o objeto
 * foi gravado em gzip): abaixo do teto, o comprimido sai pela function, com 200.
 * @param {Map<string, { tamanho: number, armazenado?: number }>} arquivos
 * @returns {string | null}
 */
export function arquivoGrande(arquivos) {
  let maior = null
  let tamanho = LIMITE_DA_RESPOSTA
  for (const [nome, a] of arquivos) {
    if (/\.(br|gz)$/i.test(nome)) continue
    // O que a serveGame manda é o objeto do bucket: o comprimido, se ele foi
    // gravado em gzip (fe#236), e não o tamanho original.
    const t = Number(a.armazenado ?? a.tamanho)
    if (t > tamanho) {
      maior = nome
      tamanho = t
    }
  }
  return maior
}

/** URL de um arquivo da versão, ou `null` se algo foge do formato. */
export function urlDoArquivo(site, id, versao, arquivo) {
  const pasta = urlDaSonda(site, id, versao)
  if (!pasta) return null
  const partes = String(arquivo).split('/')
  if (partes.some(p => !/^[A-Za-z0-9._-]+$/.test(p) || p === '.' || p === '..')) return null
  return pasta + partes.map(encodeURIComponent).join('/')
}

/**
 * GET no arquivo grande, sem seguir redirecionamento: `true` só com 302 para o
 * Storage. Um 200 é o stream que o Cloud Run corta em 32 MiB: o corpo é
 * descartado sem baixar.
 * @param {string} url
 * @param {{ fetch?: typeof fetch, esperar?: (ms: number) => Promise<void> }} [mundo]
 */
export async function grandeSaiPorUrlAssinada(url, { fetch: f = fetch, esperar } = {}) {
  const pausa = esperar ?? (ms => new Promise(r => setTimeout(r, ms)))
  for (let i = 0; i < TENTATIVAS_DA_SONDA; i++) {
    try {
      const resp = await f(url, {
        method: 'GET',
        redirect: 'manual',
        signal: AbortSignal.timeout(PRAZO_DA_SONDA_MS),
      })
      const destino = resp.headers?.get?.('location') ?? ''
      await resp.body?.cancel?.().catch?.(() => {})
      if (resp.status === 302 && destino.startsWith(ORIGEM_DO_STORAGE)) return true
    } catch {
      // erro de rede ou prazo: tenta de novo
    }
    if (i < TENTATIVAS_DA_SONDA - 1) await pausa(2000)
  }
  return false
}

/** Sonda o arquivo grande de uma versão; `undefined` se ela não tem nenhum. */
async function sondarGrande(site, id, versao, arquivos) {
  const arquivo = arquivoGrande(arquivos)
  if (!arquivo) return undefined
  const url = urlDoArquivo(site, id, versao, arquivo)
  return { arquivo, ok: url ? await grandeSaiPorUrlAssinada(url) : false }
}

function rodar(cmd, args) {
  return execFileSync(cmd, args, { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 })
}

async function principal(argv) {
  const valor = nome => {
    const i = argv.indexOf(nome)
    return i > -1 ? (argv[i + 1] ?? '') : ''
  }
  const bucket = valor('--bucket')
  const site = valor('--site')
  const soGrandes = argv.includes('--so-arquivos-grandes')
  if (
    !bucket ||
    bucket.startsWith('-') ||
    bucket.includes('/') ||
    !urlDaSonda(site, 'a', '0'.repeat(14))
  ) {
    console.error('uso: node scripts/trava-dos-jogos.mjs --bucket <bucket> --site <https://host>')
    return 2
  }
  // Uma listagem só, do prefixo inteiro: cada jogo é separado daqui.
  const objetos = lerObjetos(
    JSON.parse(
      rodar('gcloud', [
        'storage',
        'objects',
        'list',
        `gs://${bucket}/public/games/**`,
        '--format=json',
      ]) || '[]'
    )
  )
  const ids = [
    ...new Set(objetos.map(o => o.nome.match(/^public\/games\/([^/]+)\//)?.[1]).filter(Boolean)),
  ].sort()
  if (soGrandes) return conferirSoGrandes({ objetos, ids, site })
  const jogos = []
  for (const id of ids) {
    try {
      const doJogo = objetos.filter(o => o.nome.startsWith(`public/games/${id}/`))
      const { apelido, versoes } = separarPasta(doJogo, id)
      const s = situacaoNoBucket({ id, apelido, versoes })
      if (s.situacao === 'ja-copiada') {
        const url = urlDaSonda(site, id, s.versao)
        const sonda = url ? await versaoAbre(url) : false
        const grande = sonda
          ? await sondarGrande(site, id, s.versao, versoes.get(s.versao).arquivos)
          : undefined
        jogos.push({ id, ...s, sonda, ...(grande ? { grande } : {}) })
      } else {
        jogos.push({ id, ...s })
      }
    } catch (err) {
      jogos.push({
        id,
        situacao: 'erro',
        detalhe: String(err?.message ?? err)
          .split('\n')[0]
          .slice(0, 200),
      })
    }
  }
  const decisao = decisaoDaTrava(jogos)
  const texto = resumoDaTrava(decisao)
  console.log(texto)
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${texto}\n`)
  return decisao.libera ? 0 : 1
}

/**
 * Só os arquivos grandes, de toda versão publicada (o smoke do
 * deploy_servegame.yml). Bloqueia se um deles não sai por URL assinada; sem
 * arquivo grande, passa e diz que não conferiu nada.
 */
export function decisaoDosGrandes(sondas) {
  const bloqueios = sondas
    .filter(s => s.ok !== true)
    .map(s => ({
      id: s.id,
      motivo: `${MOTIVO['arquivo-grande']}: \`${s.arquivo}\` (${s.versao})`,
    }))
  return { libera: bloqueios.length === 0, bloqueios, conferidos: sondas.length }
}

async function conferirSoGrandes({ objetos, ids, site }) {
  const sondas = []
  for (const id of ids) {
    const { versoes } = separarPasta(
      objetos.filter(o => o.nome.startsWith(`public/games/${id}/`)),
      id
    )
    for (const [versao, pasta] of versoes) {
      if (!pasta.publicada) continue
      const g = await sondarGrande(site, id, versao, pasta.arquivos)
      if (g) sondas.push({ id, versao, ...g })
    }
  }
  const d = decisaoDosGrandes(sondas)
  const linhas = [
    `### Arquivos grandes pela serveGame (fe#234): ${d.libera ? 'OK' : 'FALHOU'}`,
    '',
    d.conferidos
      ? `Arquivos acima de 30 MiB conferidos: ${d.conferidos}.`
      : 'Nenhuma versão publicada tem arquivo acima de 30 MiB: nada a conferir.',
  ]
  for (const s of sondas) {
    linhas.push(
      `- ${s.id} ${s.versao} \`${s.arquivo}\`: ${s.ok ? '302 para o Storage' : 'NÃO redireciona'}`
    )
  }
  const texto = linhas.join('\n')
  console.log(texto)
  if (!d.libera) console.log(`::error::${MOTIVO['arquivo-grande']}`)
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${texto}\n`)
  return d.libera ? 0 : 1
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  principal(process.argv).then(
    codigo => {
      process.exitCode = codigo
    },
    err => {
      console.error(`::error::trava dos jogos: ${String(err?.message ?? err).split('\n')[0]}`)
      process.exitCode = 1
    }
  )
}
