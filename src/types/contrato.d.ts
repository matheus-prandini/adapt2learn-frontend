/**
 * Tipos derivados do contrato do backend (`contrato/openapi.json`).
 *
 * `api.d.ts` é gerado (`npm run contrato:tipos`) e não se edita à mão. Este
 * arquivo é a ponte entre ele e `src/api/`: transforma as rotas do contrato no
 * formato em que o frontend as chama — sem o prefixo `/api` (que vem de
 * `API_BASE_URL`), com `{parametro}` virando qualquer texto e com query string
 * opcional no fim.
 *
 * O que isto confere: caminho que não existe no contrato, ou que existe mas
 * não aceita o método usado, é erro de `npm run typecheck`.
 */
import type { paths } from './api'

/** Métodos HTTP como aparecem em `RequestInit.method`. */
export type MetodoHttp = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'

type SemPrefixo<P> = P extends `/api${infer R}` ? R : never

/** `/games/{game_id}/deploys` → `/games/${string}/deploys` */
type PreencheParametros<S> = S extends `${infer A}{${string}}${infer B}`
  ? `${A}${string}${PreencheParametros<B>}`
  : S

/** Rotas do contrato (com `/api`) que aceitam o método `M`. */
export type RotaDoContrato<M extends MetodoHttp = MetodoHttp> = {
  [P in keyof paths]: paths[P] extends { [K in Lowercase<M>]: unknown } ? P : never
}[keyof paths]

type CaminhoSemQuery<M extends MetodoHttp> = PreencheParametros<SemPrefixo<RotaDoContrato<M>>>

/** Caminho que `apiFetch`/`apiJson` aceitam para o método `M`. */
export type CaminhoDaApi<M extends MetodoHttp = 'GET'> =
  CaminhoSemQuery<M> | `${CaminhoSemQuery<M>}?${string}`

type Operacao<P extends keyof paths, M extends MetodoHttp> = NonNullable<
  paths[P][Lowercase<M> & keyof paths[P]]
>

/** Corpo JSON que a rota `P` (com `/api`) espera no método `M`. */
export type CorpoDe<P extends keyof paths, M extends MetodoHttp = 'POST'> =
  Operacao<P, M> extends { requestBody?: { content: { 'application/json': infer C } } } ? C : never

/** Resposta 200/201 da rota `P` no método `M`. */
export type RespostaDe<P extends keyof paths, M extends MetodoHttp = 'GET'> =
  Operacao<P, M> extends { responses: infer R }
    ? R extends { 200: { content: { 'application/json': infer C } } }
      ? C
      : R extends { 201: { content: { 'application/json': infer C } } }
        ? C
        : unknown
    : unknown

/** Parâmetros de query da rota `P` no método `M`. */
export type QueryDe<P extends keyof paths, M extends MetodoHttp = 'GET'> =
  Operacao<P, M> extends { parameters: { query?: infer Q } } ? NonNullable<Q> : never
