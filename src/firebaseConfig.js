// Configuração Web do Firebase, por ambiente (issue #80 do backend).
//
// O padrão é PRODUÇÃO (projeto adapt2learn-api): um build sem nenhuma
// variável VITE_FIREBASE_* sai exatamente como antes. A homologação builda o
// mesmo código com as quatro variáveis apontando para o projeto dela.
//
// A chave web do Firebase é pública por construção (ver CLAUDE.md): o que
// protege os dados são as rules, que negam tudo, e o token conferido no backend.
//
// Módulo puro, sem importar o SDK, para ser testado sem DOM e sem rede.

export const PRODUCAO = Object.freeze({
  apiKey: 'AIzaSyACz1s5zACQi0zIiTUoK9JMrLyUvL3EJTg',
  authDomain: 'adapt2learn-api.firebaseapp.com',
  projectId: 'adapt2learn-api',
  storageBucket: 'adapt2learn-api.firebasestorage.app',
})

const VARIAVEIS = {
  apiKey: 'VITE_FIREBASE_API_KEY',
  authDomain: 'VITE_FIREBASE_AUTH_DOMAIN',
  projectId: 'VITE_FIREBASE_PROJECT_ID',
  storageBucket: 'VITE_FIREBASE_STORAGE_BUCKET',
}

/**
 * Resolve a configuração a partir das variáveis de build.
 *
 * Tudo ou nada: se QUALQUER variável estiver preenchida, as quatro precisam
 * estar. Uma mistura (projeto de homologação com bucket de produção, por
 * exemplo) faria a tela da homologação ler e gravar arquivo em produção, e
 * isso tem de falhar alto em vez de funcionar pela metade.
 *
 * @param {Record<string, string | undefined>} env normalmente import.meta.env
 */
export function resolverFirebaseConfig(env = {}) {
  const lidas = Object.fromEntries(
    Object.entries(VARIAVEIS).map(([campo, nome]) => [campo, (env[nome] || '').trim()])
  )
  const preenchidas = Object.values(lidas).filter(Boolean).length
  if (preenchidas === 0) return { ...PRODUCAO }
  const faltando = Object.entries(lidas)
    .filter(([, valor]) => !valor)
    .map(([campo]) => VARIAVEIS[campo])
  if (faltando.length) {
    throw new Error(
      `Configuração do Firebase incompleta: faltam ${faltando.join(', ')}. ` +
        'Defina as quatro VITE_FIREBASE_* ou nenhuma (produção).'
    )
  }
  return lidas
}
