/**
 * Prova permanente de que `npm run typecheck` recusa chamada fora do contrato.
 *
 * Este arquivo não é importado por ninguém (não entra no bundle) e nunca roda:
 * ele só existe para o `tsc -p tsconfig.api.json`. Cada linha marcada com
 * `@ts-expect-error` TEM de dar erro. Se um dia `CaminhoDaApi`, `CorpoDe` ou a
 * tipagem de `apiFetch`/`apiJson` afrouxarem e a linha passar a compilar, o
 * próprio `@ts-expect-error` vira erro ("unused directive") e o CI fica vermelho.
 *
 * As linhas sem a marca são o outro lado: formas que o código usa hoje e que
 * precisam continuar aceitas (template com parâmetro, query string, método).
 *
 * Os caminhos usados aqui existem no contrato de hoje. Se o backend remover um
 * deles, o erro aparece aqui — e a correção é trocar por outra rota, não apagar
 * o caso.
 */
import { apiFetch, apiJson } from './httpClient'

// eslint-disable-next-line no-unused-vars
function casosQueTemDeCompilar(id) {
  apiJson('/me')
  apiJson(`/games/${id}/deploys`)
  apiJson(`/study/audit?limit=${10}`)
  apiFetch(`/word-challenges/list?school_id=${id}`)
  apiFetch('/word-challenges/responses', { method: 'POST' })
  apiFetch(`/study/participants/${id}`, { method: 'PUT' })
  apiFetch(`/games/${id}`, { method: 'DELETE' })

  // LACUNA CONHECIDA, fixada de propósito: `{parametro}` vira `${string}`, que
  // casa qualquer texto, inclusive com `/`. Então isto compila, embora não
  // exista `DELETE /games/{game_id}/deploys` — casa com `DELETE /games/{game_id}`.
  // Fechar exige gerar os caminhos com parâmetro sem barra, e o TypeScript não
  // expressa "texto sem /" num template literal. Ver CLAUDE.md.
  apiFetch(`/games/${id}/deploys`, { method: 'DELETE' })
}

// eslint-disable-next-line no-unused-vars
function casosQueTemDeFalhar(id) {
  // rota que não existe
  // @ts-expect-error
  apiJson('/rota-que-nao-existe')

  // prefixo /api duplicado: o API_BASE_URL já termina em /api
  // @ts-expect-error
  apiJson('/api/me')

  // rota existe, mas não aceita o método
  // @ts-expect-error
  apiFetch('/study/participants', { method: 'POST' })

  // rota existe só como POST, chamada como GET (método padrão)
  // @ts-expect-error
  apiFetch('/word-challenges/responses')

  // método que nenhuma rota usa
  // @ts-expect-error
  apiFetch(`/games/${id}`, { method: 'TRACE' })
}

/**
 * Corpo e query com campo errado, onde a função usa `CorpoDe`/`QueryDe`.
 * @param {import('../types/contrato').CorpoDe<'/api/study/word-bank/{challenge_id}/probe', 'PUT'>} corpo
 * @param {import('../types/contrato').QueryDe<'/api/study/word-bank'>} query
 */
// eslint-disable-next-line no-unused-vars
function camposDoContrato(corpo, query) {
  /** @type {typeof corpo} */
  const certo = { probe: true }
  /** @type {typeof corpo} */
  // @ts-expect-error campo que o contrato não tem
  const errado = { sondagem: true }
  // @ts-expect-error parâmetro de query que a rota não aceita
  const q = query.escola
  return [certo, errado, q]
}

/**
 * Papel concedido é enum no contrato (backend #85): nem `teacher_pending` nem
 * uma marca como `platform_admin` passam pela tipagem do corpo.
 * @param {import('../types/contrato').CorpoDe<'/api/papeis/{uid}', 'POST'>} corpo
 */
// eslint-disable-next-line no-unused-vars
function papelDoContrato(corpo) {
  /** @type {typeof corpo} */
  const certo = { papel: 'teacher', motivo: 'confirmado' }
  /** @type {typeof corpo} */
  // @ts-expect-error papel fora do enum
  const pendente = { papel: 'teacher_pending', motivo: 'x' }
  /** @type {typeof corpo} */
  // @ts-expect-error papel fora do enum
  const marca = { papel: 'platform_admin', motivo: 'x' }
  return [certo, pendente, marca]
}
