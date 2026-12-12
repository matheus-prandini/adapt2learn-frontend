#!/usr/bin/env node
/**
 * Copia a versão ativa de cada jogo para a pasta versionada dele, de uma vez
 * (front #84; adapt2learn#184, passo 4; ADR 0009 do backend, §1).
 *
 * A versão ativa sai do próprio bucket, sem ler o Firestore: o apelido
 * `public/games/<id>/` é a versão ativa extraída (o `deploy_game.yml` o espelha
 * da versão publicada). Para cada jogo, o script procura a versão cujo conteúdo
 * é igual ao do apelido (mesmos arquivos, mesmo tamanho e mesmo md5; o lixo de
 * sistema, como `.DS_Store` e `__MACOSX/`, não conta e não sobe, front #232):
 *
 * 1. primeiro entre as versões já publicadas (`<versao>/.publicada`). Se uma
 *    bate, o jogo já está pronto e nada é feito;
 * 2. senão, entre os ZIPs de `games/<id>/deploys/`, da versão mais nova para a
 *    mais velha, até achar a que bate. A mais nova nem sempre é a ativa
 *    (reativar uma versão antiga é comum), por isso compara em vez de supor.
 *
 * Achada a versão, ela passa pelos mesmos portões do `deploy_game.yml`
 * (`decisaoDoPortao`: caminho absoluto recusa; chave ou dado pessoal em
 * `StreamingAssets/` recusa, adapt2learn#469) e só então é copiada:
 * `gsutil rsync` **sem `-d`**, e o marcador `.publicada` sobe por último. Uma
 * versão com `.publicada` nunca é reescrita. Nada é apagado.
 *
 * Por padrão é ENSAIO: lista o que copiaria e não escreve nada. Só escreve com
 * `--aplicar`.
 *
 * `--do-apelido` (só na homologação, recusado no bucket de produção): quando
 * nenhum ZIP bate, a versão sai do próprio apelido, que é a versão ativa
 * extraída. Baixa o apelido, confere que o que baixou é o que está no bucket,
 * passa pelos mesmos portões e publica numa versão nova (data e hora UTC). A
 * homologação recebeu os jogos só pelo apelido, sem ZIP (espelho da
 * adapt2learn#394), e sem isto nunca teria pasta versionada. `--jogo <id>` faz
 * só um jogo.
 *
 * Uso: `node scripts/copiar-versoes-ativas.mjs --bucket <bucket> [--aplicar]
 *   [--do-apelido] [--jogo <id>]`
 * Sai 0 se nenhum jogo deu erro, 1 se algum deu, 2 se faltou argumento.
 */
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import {
  appendFileSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { medirJogo } from './medir-caminhos-dos-jogos.mjs'
import { decisaoDaPublicacao } from './recusar-caminho-absoluto.mjs'
import { motivoCurto, procurarNoQueEServido } from './recusar-chave-no-jogo.mjs'
import {
  META_MD5,
  META_TAMANHO,
  argsDoComprimido,
  comprimivel,
  ehLixoDeSistema,
  gzipDeterministico,
  hexParaBase64,
  md5Hex,
  publicarVersao,
  resumoDaCompressao,
  serveGameServeGzip,
  tirarLixoDeSistema,
} from './publicar-versao.mjs'

export { ehLixoDeSistema, tirarLixoDeSistema }

export const ID = /^[A-Za-z0-9]{1,64}$/
export const VERSAO = /^[0-9]{14}$/
export { MARCADOR } from './publicar-versao.mjs'
import { MARCADOR } from './publicar-versao.mjs'

// --- regras puras -----------------------------------------------------------

/**
 * Normaliza a saída de `gcloud storage objects list --format=json`. Aceita os
 * dois jeitos de escrever os campos (`md5_hash`/`md5Hash`, `name`/`url`,
 * `content_encoding`/`contentEncoding`, `custom_fields`/`metadata`), no topo ou
 * dentro de `metadata`.
 *
 * Objeto gravado em gzip na publicação (fe#236): `tamanho` e `md5` são os do
 * arquivo original (metadado `a2l-original-*`), que é o que se compara com o
 * apelido; `armazenado` é o tamanho no bucket, que é o que a serveGame manda.
 * @param {unknown} json
 * @returns {{ nome: string, tamanho: number, md5: string | null, armazenado: number,
 *   codificacao: string | null }[]}
 */
export function lerObjetos(json) {
  const lista = Array.isArray(json) ? json : []
  return lista
    .map(o => {
      const m = o?.metadata && typeof o.metadata === 'object' ? { ...o.metadata, ...o } : o
      let nome = String(m?.name ?? m?.url ?? m?.storage_url ?? '')
      nome = nome.replace(/^gs:\/\/[^/]+\//, '')
      const tamanho = Number(m?.size)
      const md5 = m?.md5_hash ?? m?.md5Hash ?? null
      const codificacao = m?.content_encoding ?? m?.contentEncoding ?? o?.metadata?.contentEncoding
      const custom = { ...(o?.metadata?.metadata ?? {}), ...(o?.custom_fields ?? {}) }
      const armazenado = Number.isFinite(tamanho) ? tamanho : -1
      const gzip = String(codificacao ?? '').toLowerCase() === 'gzip'
      const md5Original = gzip ? hexParaBase64(custom[META_MD5]) : null
      const tamanhoOriginal = gzip ? Number(custom[META_TAMANHO]) : NaN
      return {
        nome,
        tamanho: gzip ? (Number.isSafeInteger(tamanhoOriginal) ? tamanhoOriginal : -1) : armazenado,
        // Sem o metadado, um objeto em gzip não tem md5 comparável: -1 e null
        // fazem a comparação recusar, em vez de comparar comprimido com cru.
        md5: gzip ? md5Original : md5 ? String(md5) : null,
        armazenado,
        codificacao: codificacao ? String(codificacao) : null,
      }
    })
    .filter(o => o.nome && !o.nome.endsWith('/'))
}

function arquivoDe(o) {
  const a = { tamanho: o.tamanho, md5: o.md5 }
  if (o.armazenado !== undefined && o.armazenado !== o.tamanho) a.armazenado = o.armazenado
  if (o.codificacao) a.codificacao = o.codificacao
  return a
}

/**
 * Separa os objetos de `public/games/<id>/` em apelido e versões.
 * @param {{ nome: string, tamanho: number, md5: string | null }[]} objetos
 * @param {string} id
 */
export function separarPasta(objetos, id) {
  const prefixo = `public/games/${id}/`
  /** @type {Map<string, { tamanho: number, md5: string | null }>} */
  const apelido = new Map()
  /** @type {Map<string, { arquivos: Map<string, { tamanho: number, md5: string | null }>, publicada: boolean }>} */
  const versoes = new Map()
  for (const o of objetos) {
    if (!o.nome.startsWith(prefixo)) continue
    const rel = o.nome.slice(prefixo.length)
    const [primeiro, ...resto] = rel.split('/')
    if (VERSAO.test(primeiro) && resto.length > 0) {
      const v = versoes.get(primeiro) ?? { arquivos: new Map(), publicada: false }
      const dentro = resto.join('/')
      if (dentro === MARCADOR) v.publicada = true
      else v.arquivos.set(dentro, arquivoDe(o))
      versoes.set(primeiro, v)
    } else {
      apelido.set(rel, arquivoDe(o))
    }
  }
  return { apelido, versoes }
}

const semLixo = mapa => new Map([...mapa].filter(([nome]) => !ehLixoDeSistema(nome)))

/**
 * Mesmo conteúdo: os mesmos arquivos, com o mesmo tamanho, e o mesmo md5 onde
 * os dois lados o têm (objeto composto do GCS não tem md5). O lixo de sistema
 * (`ehLixoDeSistema`) não conta, de nenhum dos dois lados.
 */
export function mesmoConteudo(apelido, outro) {
  const a = semLixo(apelido)
  const b = semLixo(outro)
  if (a.size === 0 || a.size !== b.size) return false
  for (const [nome, x] of a) {
    const y = b.get(nome)
    if (!y || x.tamanho !== y.tamanho) return false
    if (x.md5 && y.md5 && x.md5 !== y.md5) return false
  }
  return true
}

/** Versões dos ZIPs (`.../deploys/<14 dígitos>.zip`), da mais nova para a mais velha. */
export function versoesDosZips(nomes) {
  const vs = new Set()
  for (const n of nomes) {
    const m = String(n).match(/\/deploys\/([0-9]{14})\.zip$/)
    if (m) vs.add(m[1])
  }
  return [...vs].sort().reverse()
}

/**
 * O que dá para decidir sem baixar nada.
 * @returns {{ situacao: 'id-fora-do-padrao' | 'sem-apelido' | 'ja-copiada', versao?: string }
 *   | { situacao: 'procurar', candidatas: string[] }}
 */
export function planoDoJogo({ id, apelido, versoes, zips }) {
  if (!ID.test(id)) return { situacao: 'id-fora-do-padrao' }
  if (apelido.size === 0) return { situacao: 'sem-apelido' }
  for (const v of [...versoes.keys()].sort().reverse()) {
    const pasta = versoes.get(v)
    if (pasta.publicada && mesmoConteudo(apelido, pasta.arquivos)) {
      return { situacao: 'ja-copiada', versao: v }
    }
  }
  // Versão publicada que não bate não é candidata: é imutável e não é a ativa.
  const publicadas = new Set([...versoes].filter(([, p]) => p.publicada).map(([v]) => v))
  return { situacao: 'procurar', candidatas: zips.filter(v => !publicadas.has(v)) }
}

const ROTULO = {
  'id-fora-do-padrao': 'pulado: id fora do padrão da serveGame',
  'sem-apelido': 'pulado: sem apelido no bucket',
  'ja-copiada': 'já copiada',
  'sem-versao-que-bata': 'nenhuma versão bate com o apelido',
  recusada: 'recusada pelo portão',
  copiaria: 'copiaria (ensaio)',
  copiada: 'copiada',
  recomprimiria: 'recomprimiria (ensaio)',
  recomprimida: 'recomprimida',
  'nada-a-recomprimir': 'nada a recomprimir',
  erro: 'erro',
}

/** Resumo em Markdown, um jogo por linha. */
export function resumo(resultados, { aplicar, comprimir = false, recomprimir = false }) {
  const oQue = recomprimir
    ? 'Recompressão das versões ativas'
    : `Cópia das versões ativas${comprimir ? ' (em gzip)' : ''}`
  const linhas = [
    `### ${oQue}: ${aplicar ? 'APLICADA' : 'ensaio (nada foi escrito)'}`,
    '',
    '| jogo | versão | situação | detalhe |',
    '| --- | --- | --- | --- |',
  ]
  for (const r of resultados) {
    linhas.push(
      `| ${r.id} | ${r.versao ?? '—'} | ${ROTULO[r.situacao] ?? r.situacao} | ${r.detalhe ?? ''} |`
    )
  }
  const conta = {}
  for (const r of resultados) conta[r.situacao] = (conta[r.situacao] ?? 0) + 1
  linhas.push(
    '',
    Object.entries(conta)
      .map(([s, n]) => `${ROTULO[s] ?? s}: ${n}`)
      .join(' · ')
  )
  return linhas.join('\n')
}

/**
 * Os portões do `deploy_game.yml`, na mesma ordem: a medição de caminhos e
 * depois chave ou dado pessoal no que é servido. O motivo diz só tipo e
 * arquivo, nunca valor.
 * @param {{ publica: boolean, motivo: string }} medida `decisaoDaPublicacao`
 * @param {{ arquivo: string, campo: string, tipo: string }[]} achados `procurarNoQueEServido`
 * @returns {{ publica: boolean, motivo: string }}
 */
export function decisaoDoPortao(medida, achados) {
  if (!medida.publica) return medida
  if (achados.length) return { publica: false, motivo: motivoCurto(achados) }
  return medida
}

/** Os portões sobre a pasta extraída de uma versão: o `medir` do mundo real. */
export function medirPasta(pasta) {
  return decisaoDoPortao(decisaoDaPublicacao(medirJogo(pasta)), procurarNoQueEServido(pasta))
}

// --- o caminho de um jogo, com o mundo injetado -----------------------------

/**
 * @param {string} id
 * @param {{
 *   aplicar: boolean,
 *   listarPasta: (id: string) => { nome: string, tamanho: number, md5: string | null }[],
 *   listarZips: (id: string) => string[],
 *   extrair: (id: string, versao: string) => string,
 *   manifestoLocal: (pasta: string) => Map<string, { tamanho: number, md5: string | null }>,
 *   medir: (pasta: string) => { publica: boolean, motivo: string },
 *   jaPublicada: (id: string, versao: string) => boolean,
 *   copiar: (pasta: string, id: string, versao: string) => void,
 *   limpar: (pasta: string) => void,
 * }} mundo
 */
export function processarJogo(id, mundo) {
  const { apelido, versoes } = separarPasta(mundo.listarPasta(id), id)
  const plano = planoDoJogo({ id, apelido, versoes, zips: versoesDosZips(mundo.listarZips(id)) })
  if (plano.situacao !== 'procurar') return { id, ...plano }

  for (const versao of plano.candidatas) {
    const pasta = mundo.extrair(id, versao)
    try {
      if (!mesmoConteudo(apelido, mundo.manifestoLocal(pasta))) continue
      const medida = mundo.medir(pasta)
      if (!medida.publica) return { id, versao, situacao: 'recusada', detalhe: medida.motivo }
      if (!mundo.aplicar) return { id, versao, situacao: 'copiaria' }
      // Confere de novo logo antes de escrever: outra execução pode ter publicado.
      if (mundo.jaPublicada(id, versao)) return { id, versao, situacao: 'ja-copiada' }
      mundo.copiar(pasta, id, versao)
      return { id, versao, situacao: 'copiada' }
    } finally {
      mundo.limpar(pasta)
    }
  }
  if (mundo.doApelido) return versaoDoApelido(id, apelido, mundo)
  return {
    id,
    situacao: 'sem-versao-que-bata',
    detalhe: `${plano.candidatas.length} ZIP(s) comparado(s)`,
  }
}

/** Nome de versão a partir de uma data: AAAAMMDDhhmmss em UTC, como os ZIPs. */
export function versaoDaData(data) {
  return data.toISOString().replace(/\D/g, '').slice(0, 14)
}

/**
 * Sem ZIP que bata, e só com `--do-apelido` (homologação): publica o próprio
 * apelido como versão nova. O que baixou tem de bater com o bucket, e passa
 * pelos mesmos portões de uma versão vinda de ZIP.
 */
export function versaoDoApelido(id, apelido, mundo) {
  const versao = mundo.versaoNova()
  const pasta = mundo.baixarApelido(id)
  try {
    if (!mesmoConteudo(apelido, mundo.manifestoLocal(pasta))) {
      return {
        id,
        situacao: 'sem-versao-que-bata',
        detalhe: 'o apelido baixado não bate com o bucket',
      }
    }
    const medida = mundo.medir(pasta)
    if (!medida.publica) return { id, versao, situacao: 'recusada', detalhe: medida.motivo }
    if (!mundo.aplicar) return { id, versao, situacao: 'copiaria', detalhe: 'do apelido' }
    if (mundo.jaPublicada(id, versao)) return { id, versao, situacao: 'ja-copiada' }
    mundo.copiar(pasta, id, versao)
    return { id, versao, situacao: 'copiada', detalhe: 'do apelido' }
  } finally {
    mundo.limpar(pasta)
  }
}

// --- a parte que fala com o mundo -------------------------------------------

function rodar(cmd, args, opcoes = {}) {
  return execFileSync(cmd, args, { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024, ...opcoes })
}

function md5Base64(arquivo) {
  return createHash('md5').update(readFileSync(arquivo)).digest('base64')
}

export function manifestoLocal(pasta) {
  const mapa = new Map()
  const andar = dir => {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      const p = join(dir, e.name)
      if (e.isDirectory()) andar(p)
      else if (e.isFile()) {
        mapa.set(relative(pasta, p).split('\\').join('/'), {
          tamanho: statSync(p).size,
          md5: md5Base64(p),
        })
      }
    }
  }
  andar(pasta)
  return mapa
}

/** Igual ao "Unzip and flatten" do deploy_game.yml: a pasta que tem o index.html. */
export function extrairZip(zip, destino) {
  const tmp = join(destino, 'tmp')
  const versao = join(destino, 'versao')
  mkdirSync(tmp, { recursive: true })
  mkdirSync(versao, { recursive: true })
  rodar('unzip', ['-q', '-o', zip, '-d', tmp])
  const achar = dir => {
    const entradas = readdirSync(dir, { withFileTypes: true }).sort((a, b) =>
      a.name.localeCompare(b.name)
    )
    if (entradas.some(e => e.isFile() && e.name === 'index.html')) return dir
    for (const e of entradas) {
      if (e.isDirectory() && e.name !== '__MACOSX') {
        const achado = achar(join(dir, e.name))
        if (achado) return achado
      }
    }
    return null
  }
  const alvo = achar(tmp)
  if (!alvo) throw new Error('index.html não encontrado dentro do ZIP')
  for (const nome of readdirSync(alvo)) renameSync(join(alvo, nome), join(versao, nome))
  rmSync(tmp, { recursive: true, force: true })
  return versao
}

/**
 * O que recomprimir numa versão já publicada (fe#236): os arquivos
 * comprimíveis que ainda estão crus no bucket. A versão é imutável no
 * conteúdo, e continua: o objeto em gzip descomprime para os mesmos bytes, e o
 * md5 é conferido antes de subir.
 * @param {Map<string, { tamanho: number, md5: string | null, codificacao?: string }>} arquivos
 * @returns {{ rel: string, tamanho: number, md5: string | null }[]}
 */
export function planoDeRecompressao(arquivos) {
  return [...arquivos]
    .filter(([rel, a]) => comprimivel(rel) && !a.codificacao)
    .map(([rel, a]) => ({ rel, tamanho: a.tamanho, md5: a.md5 }))
    .sort((x, y) => x.rel.localeCompare(y.rel))
}

/**
 * Recomprime a versão ativa de um jogo, se ela já estiver copiada.
 * @param {string} id
 * @param {{ aplicar: boolean, listarPasta: Function, recomprimirArquivo: (id: string, versao: string, arq: { rel: string, tamanho: number, md5: string | null }) => { antes: number, depois: number } }} mundo
 */
export function recomprimirJogo(id, mundo) {
  const { apelido, versoes } = separarPasta(mundo.listarPasta(id), id)
  const plano = planoDoJogo({ id, apelido, versoes, zips: [] })
  if (plano.situacao !== 'ja-copiada') {
    return { id, situacao: plano.situacao === 'procurar' ? 'sem-versao-que-bata' : plano.situacao }
  }
  const { versao } = plano
  const lista = planoDeRecompressao(versoes.get(versao).arquivos)
  if (!lista.length) return { id, versao, situacao: 'nada-a-recomprimir' }
  if (!mundo.aplicar) {
    const mb = (lista.reduce((t, a) => t + a.tamanho, 0) / 1e6).toFixed(1)
    return {
      id,
      versao,
      situacao: 'recomprimiria',
      detalhe: `${lista.length} arquivo(s), ${mb} MB crus`,
    }
  }
  const comprimidos = lista.map(a => ({ rel: a.rel, ...mundo.recomprimirArquivo(id, versao, a) }))
  return { id, versao, situacao: 'recomprimida', detalhe: resumoDaCompressao(comprimidos) }
}

function mundoReal(bucket, aplicar, { comprimir = false, doApelido = false } = {}) {
  const raiz = `gs://${bucket}`
  return {
    aplicar,
    doApelido,
    versaoNova: () => versaoDaData(new Date()),
    // As pastas de versão ficam de fora (-x), como no rsync do apelido do
    // deploy_game.yml.
    baixarApelido: id => {
      const dir = mkdtempSync(join(tmpdir(), `apelido-${id}-`))
      const pasta = join(dir, 'apelido')
      mkdirSync(pasta)
      rodar(
        'gsutil',
        ['-m', '-q', 'rsync', '-r', '-x', '^[0-9]{14}/', `${raiz}/public/games/${id}`, pasta],
        { stdio: 'inherit' }
      )
      return pasta
    },
    listarPasta: id =>
      lerObjetos(
        JSON.parse(
          rodar('gcloud', [
            'storage',
            'objects',
            'list',
            `${raiz}/public/games/${id}/**`,
            '--format=json',
          ]) || '[]'
        )
      ),
    listarZips: id => {
      try {
        return rodar('gcloud', ['storage', 'ls', `${raiz}/games/${id}/deploys/*.zip`])
          .split('\n')
          .filter(Boolean)
      } catch {
        return []
      }
    },
    extrair: (id, versao) => {
      const dir = mkdtempSync(join(tmpdir(), `jogo-${id}-${versao}-`))
      const zip = join(dir, 'deploy.zip')
      rodar('gcloud', ['storage', 'cp', `${raiz}/games/${id}/deploys/${versao}.zip`, zip])
      const pasta = extrairZip(zip, dir)
      rmSync(zip, { force: true })
      return pasta
    },
    manifestoLocal,
    medir: medirPasta,
    jaPublicada: (id, versao) => {
      try {
        rodar('gsutil', ['-q', 'stat', `${raiz}/public/games/${id}/${versao}/${MARCADOR}`])
        return true
      } catch {
        return false
      }
    },
    // O lixo de sistema não sobe (front #232) e, com --comprimir, os arquivos
    // comprimíveis sobem em gzip (fe#236): scripts/publicar-versao.mjs. Os
    // portões já viram a pasta inteira, como veio no ZIP.
    copiar: (pasta, id, versao) => {
      const destino = `${raiz}/public/games/${id}/${versao}`
      publicarVersao({ pasta, destino, versao, comprimir, rodar })
    },
    recomprimirArquivo: (id, versao, arq) => {
      const destino = `${raiz}/public/games/${id}/${versao}`
      const dir = mkdtempSync(join(tmpdir(), `recomprimir-${id}-`))
      try {
        const cru = join(dir, 'cru')
        rodar('gcloud', ['storage', 'cp', `${destino}/${arq.rel}`, cru])
        const bruto = readFileSync(cru)
        const md5 = createHash('md5').update(bruto).digest('base64')
        if (bruto.length !== arq.tamanho || (arq.md5 && md5 !== arq.md5)) {
          throw new Error(`${arq.rel}: o que baixou não bate com o bucket`)
        }
        const gz = gzipDeterministico(bruto)
        const local = join(dir, 'gz')
        writeFileSync(local, gz)
        rodar(
          'gcloud',
          argsDoComprimido(local, destino, arq.rel, { md5: md5Hex(bruto), tamanho: bruto.length }),
          {
            stdio: 'inherit',
          }
        )
        return { antes: bruto.length, depois: gz.length }
      } finally {
        rmSync(dir, { recursive: true, force: true })
      }
    },
    limpar: pasta => rmSync(join(pasta, '..'), { recursive: true, force: true }),
  }
}

function idsDoBucket(bucket) {
  return rodar('gcloud', ['storage', 'ls', `gs://${bucket}/public/games/`])
    .split('\n')
    .map(l => l.trim().match(/\/public\/games\/([^/]+)\/$/)?.[1])
    .filter(Boolean)
    .sort()
}

async function principal(argv) {
  const valor = nome => {
    const i = argv.indexOf(nome)
    return i > -1 ? (argv[i + 1] ?? '') : ''
  }
  const bucket = valor('--bucket')
  const site = valor('--site')
  const aplicar = argv.includes('--aplicar')
  const comprimir = argv.includes('--comprimir')
  const recomprimir = argv.includes('--recomprimir')
  const doApelido = argv.includes('--do-apelido')
  const jogo = valor('--jogo')
  if (!bucket || bucket.startsWith('-') || bucket.includes('/')) {
    console.error(
      'uso: node scripts/copiar-versoes-ativas.mjs --bucket <bucket> [--aplicar] [--comprimir|--recomprimir --site https://…]'
    )
    return 2
  }
  if (argv.includes('--jogo') && !ID.test(jogo)) {
    console.error('::error::--jogo pede um id de jogo (letras e números).')
    return 2
  }
  // O apelido como versão é só para a homologação, que não tem os ZIPs: na
  // produção a versão sai sempre do ZIP publicado.
  if (doApelido && (bucket.includes('adapt2learn-api') || recomprimir)) {
    console.error('::error::--do-apelido é só da homologação, e não vale com --recomprimir.')
    return 2
  }
  // Objeto em gzip só depois de a serveGame do site saber servi-lo (fe#236): a
  // de antes mandaria o descomprimido com o tamanho do comprimido.
  if ((comprimir || recomprimir) && aplicar && !(await serveGameServeGzip(site))) {
    console.error(
      '::error::A serveGame do site não serve gzip gravado (falta o Run do deploy_servegame, ou --site). Nada foi escrito.'
    )
    return 1
  }
  const mundo = mundoReal(bucket, aplicar, { comprimir, doApelido })
  const resultados = []
  const ids = idsDoBucket(bucket).filter(id => !jogo || id === jogo)
  if (jogo && !ids.length) {
    console.error(`::error::O jogo ${jogo} não está no bucket.`)
    return 1
  }
  for (const id of ids) {
    let r
    try {
      r = recomprimir ? recomprimirJogo(id, mundo) : processarJogo(id, mundo)
    } catch (err) {
      r = {
        id,
        situacao: 'erro',
        detalhe: String(err?.message ?? err)
          .split('\n')[0]
          .slice(0, 200),
      }
    }
    console.log(`${r.id}: ${ROTULO[r.situacao] ?? r.situacao}${r.versao ? ` (${r.versao})` : ''}`)
    resultados.push(r)
  }
  const texto = resumo(resultados, { aplicar, comprimir, recomprimir })
  console.log(`\n${texto}`)
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${texto}\n`)
  return resultados.some(r => r.situacao === 'erro') ? 1 : 0
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  principal(process.argv).then(
    c => {
      process.exitCode = c
    },
    err => {
      console.error(`::error::${String(err?.message ?? err).split('\n')[0]}`)
      process.exitCode = 1
    }
  )
}
