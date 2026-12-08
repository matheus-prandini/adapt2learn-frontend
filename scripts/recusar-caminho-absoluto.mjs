#!/usr/bin/env node
/**
 * Portão da publicação de jogo (ADR 0009 do backend, §4; #184 passo 3).
 *
 * Mede a versão recém-extraída com o mesmo medidor do passo 1
 * (`medir-caminhos-dos-jogos.mjs`) e recusa a publicação quando o bundle pede
 * arquivo por caminho absoluto: com a versão no caminho
 * (`/games/<id>/<versao>/`), esse jogo quebraria na tela do aluno.
 *
 * Uso: `node scripts/recusar-caminho-absoluto.mjs <pasta-de-um-jogo-extraído>`.
 * Sai 0 se pode publicar, 1 se recusa, 2 se a pasta não existe.
 */
import { appendFileSync, statSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { medirJogo, veredito } from './medir-caminhos-dos-jogos.mjs'

/**
 * @param {{ lidos: number, achados: { tipo: string, trecho: string, arquivo: string }[] }} medida
 * @returns {{ publica: boolean, veredito: string, motivo: string }}
 */
export function decisaoDaPublicacao(medida) {
  const v = veredito(medida)
  if (v === 'quebra') {
    const n = medida.achados.filter(a => a.tipo === 'quebra').length
    return {
      publica: false,
      veredito: v,
      motivo: `o bundle pede ${n} arquivo(s) por caminho absoluto; com a versão no caminho, ele quebraria`,
    }
  }
  if (v === 'sem-texto') {
    return {
      publica: false,
      veredito: v,
      motivo: 'nenhum arquivo de texto foi lido; sem medir, não publica',
    }
  }
  return {
    publica: true,
    veredito: v,
    motivo:
      v === 'conferir'
        ? 'há caminho absoluto a conferir no HTML (não bloqueia)'
        : 'caminhos relativos',
  }
}

function principal(argv) {
  const pasta = argv[2]
  if (!pasta || !statSync(pasta, { throwIfNoEntry: false })?.isDirectory()) {
    console.error('uso: node scripts/recusar-caminho-absoluto.mjs <pasta-de-um-jogo-extraído>')
    return 2
  }
  const medida = medirJogo(pasta)
  const d = decisaoDaPublicacao(medida)
  const linhas = [`Medição da versão: ${d.veredito}. ${d.motivo}.`]
  for (const a of medida.achados.filter(x => x.tipo !== 'neutro')) {
    linhas.push(`- ${a.tipo}: \`${a.trecho}\` em \`${a.arquivo}\``)
  }
  const texto = linhas.join('\n')
  console.log(texto)
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${texto}\n`)
  if (!d.publica) console.error(`::error::Publicação recusada: ${d.motivo}.`)
  return d.publica ? 0 : 1
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  process.exitCode = principal(process.argv)
}
