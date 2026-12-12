// Paridade das variables homologação × produção deste repositório
// (adapt2learn#586). Só lê e avisa.
//
// Nasceu do Gael quebrado em produção em 12/12/2026: a URL assinada dos
// arquivos grandes (#191) estava ligada só na homologação
// (STAGING_SERVEGAME_URL_ASSINADA=on, SERVEGAME_URL_ASSINADA sem valor).
//
// Roda antes de todo disparo de produção (job `paridade` do sync_deploy e
// deploy_servegame), lendo VARS_JSON (`${{ toJSON(vars) }}`). Com --estrito
// (adapt2learn#589), falta na produção sai 1 e o disparo para, salvo
// SEGUIR_SEM_PARIDADE=true (o input `seguir_sem_paridade`), que vira aviso.
// Toda vars.STAGING_* citada num workflow tem de estar em PARES ou em
// SO_HOMOLOGACAO com o motivo: scripts/paridade-de-ambientes.test.mjs reprova a
// que não estiver. O GCP (CORS, tokenCreator, env da serveGame) é conferido no
// mesmo job pelo scripts/paridade_de_ambientes.py do backend.
import { appendFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

// homologação → [produção, tipo]. 'flag' compara o valor (on/off precisa
// bater); 'presenca' só exige que a produção tenha alguma coisa.
export const PARES = {
  STAGING_WIF_PROVIDER: ['GCP_WIF_PROVIDER', 'presenca'],
  STAGING_DEPLOY_SA: ['GCP_DEPLOY_SA', 'presenca'],
  STAGING_SERVEGAME_URL_ASSINADA: ['SERVEGAME_URL_ASSINADA', 'flag'],
  // fe#236: gravar os jogos em gzip. Liga primeiro na homologação; a produção
  // segue depois de conferida (o aviso diz que falta).
  STAGING_JOGOS_COMPRIMIDOS: ['JOGOS_COMPRIMIDOS', 'flag'],
}

export const SO_HOMOLOGACAO = {
  STAGING_GCP_PROJECT: 'produção é fixa em adapt2learn-api nos workflows',
  STAGING_STORAGE_BUCKET: 'produção é fixa em adapt2learn-api.firebasestorage.app',
  STAGING_API_BASE_URL: 'produção usa /api pelo rewrite do Hosting',
  STAGING_FIREBASE_API_KEY: 'produção usa a config de src/firebaseConfig.js',
  STAGING_FIREBASE_AUTH_DOMAIN: 'produção usa a config de src/firebaseConfig.js',
  STAGING_FIREBASE_PROJECT_ID: 'produção usa a config de src/firebaseConfig.js',
  STAGING_FIREBASE_STORAGE_BUCKET: 'produção usa a config de src/firebaseConfig.js',
  STAGING_E2E: 'o E2E com contas sintéticas é só da homologação',
  STAGING_E2E_URL: 'o E2E com contas sintéticas é só da homologação',
  STAGING_E2E_JOGO_ID: 'o E2E com contas sintéticas é só da homologação',
}

const tem = v => typeof v === 'string' && v.trim() !== ''

/** O que a homologação tem ligado e a produção não. Só nomes e on/off. */
export function compararVariaveis(variaveis, pares = PARES) {
  const achados = []
  for (const homolog of Object.keys(pares).sort()) {
    const [prod, tipo] = pares[homolog]
    const h = variaveis?.[homolog]
    const p = variaveis?.[prod]
    if (!tem(h)) continue
    if (!tem(p)) achados.push({ peca: prod, texto: `\`${homolog}\` existe e \`${prod}\` não` })
    else if (tipo === 'flag' && h.trim() !== p.trim())
      achados.push({ peca: prod, texto: `\`${homolog}\`=${h.trim()} e \`${prod}\`=${p.trim()}` })
  }
  return achados
}

export function lerVariaveis(texto) {
  try {
    const v = JSON.parse(texto || '{}')
    return v && typeof v === 'object' && !Array.isArray(v) ? v : {}
  } catch {
    return {}
  }
}

export function resumo(achados) {
  const linhas = ['### Paridade das variables (homologação × produção)', '']
  if (achados.length === 0) linhas.push('- nenhuma variable ligada só na homologação')
  for (const a of achados) linhas.push(`- ⚠️ falta na produção: ${a.texto}`)
  return linhas.join('\n') + '\n'
}

/** Código de saída e linhas finais do resumo (o mesmo critério do backend). */
export function decidirSaida(achados, { estrito, seguir, quem = 'quem disparou' }) {
  if (achados.length === 0 || !estrito) return { codigo: 0, fim: '' }
  if (seguir)
    return {
      codigo: 0,
      fim: `\n**Seguiu mesmo assim:** \`seguir_sem_paridade\` marcado por ${quem}.\n`,
    }
  return {
    codigo: 1,
    fim:
      '\n**Disparo parado:** falta na produção o que a homologação tem.\n' +
      'Para publicar mesmo assim: Run workflow de novo com `seguir_sem_paridade` marcado. ' +
      'Diferença de propósito entra em `SO_HOMOLOGACAO` (scripts/paridade-de-ambientes.mjs), com o motivo.\n',
  }
}

function main() {
  const achados = compararVariaveis(lerVariaveis(process.env.VARS_JSON))
  for (const a of achados)
    console.log(`::warning title=paridade homologação × produção::${a.peca}: ${a.texto}`)
  const { codigo, fim } = decidirSaida(achados, {
    estrito: process.argv.includes('--estrito'),
    seguir: (process.env.SEGUIR_SEM_PARIDADE ?? '').trim().toLowerCase() === 'true',
    quem: process.env.GITHUB_ACTOR || undefined,
  })
  const texto = resumo(achados) + fim
  console.log(texto)
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, texto)
  process.exitCode = codigo
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main()
