import { apiJson } from './httpClient'

export function listGames() {
  return apiJson('/games', undefined, 'Falha ao carregar jogos.')
}

/**
 * Jogos com a URL pública do ícone resolvida no Storage. Um ícone ausente ou
 * sem permissão vira string vazia — nunca pode derrubar a lista inteira (antes
 * o GameSelect fazia isso e escondia todos os jogos do aluno).
 */
export async function listGamesWithIcons() {
  // O Storage não está na carga inicial (front #284): baixa junto com a lista,
  // e não depois dela. Se não baixar, os jogos aparecem sem ícone.
  const storage = import('../firebaseStorage').catch(() => null)
  const games = await listGames()
  return Promise.all(
    games.map(async g => {
      let iconUrl = ''
      if (g.icon_url) {
        try {
          iconUrl = await (await storage).urlDoArquivo(g.icon_url)
        } catch {
          /* sem ícone */
        }
      }
      return { ...g, iconUrl }
    })
  )
}
