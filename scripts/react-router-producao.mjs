// O react-router 7 no bundle do aluno, enxuto (front #118).
//
// Medido em 09/12 (main 94ca8fb, 452,1 kB de carga inicial): a troca do
// react-router-dom 6 pelo react-router 7 (#94) somou 17,3 kB. Duas causas:
//
// 1. O package.json do react-router 7 só aponta para dist/development (os
//    exports não têm condição "production"), e esse build entra inteiro no
//    bundle. O pacote traz o de produção ao lado: no build, um apelido troca um
//    pelo outro.
// 2. O build dele termina com `Link.displayName = "Link"` (e outros 15) e chama
//    `React.forwardRef(...)` sem marca de função pura. Para o bundler, as duas
//    coisas têm efeito colateral, e por isso Link, NavLink, Form,
//    ScrollRestoration e o HistoryRouter entram mesmo sem ninguém importá-los.
//    No build, tiramos as linhas de displayName (só servem ao React DevTools)
//    e marcamos forwardRef, memo e createContext como puras.
//
// Só no build: o dev server e o vitest seguem com o pacote como ele é.
import { fileURLToPath } from 'node:url'

/** Build de produção do react-router 7, ao lado do de desenvolvimento. */
export const REACT_ROUTER_PRODUCAO = fileURLToPath(
  new URL('../node_modules/react-router/dist/production/index.mjs', import.meta.url)
)

const DISPLAY_NAME = /^[\w$]+\.displayName = "[^"\n]*";$/gm
const CHAMADA_PURA = /= (React\d*\.(?:forwardRef|memo|createContext)\()/g

/** `true` para os arquivos do build de produção do react-router. */
export function ehDoReactRouter(id) {
  return id.replaceAll('\\', '/').includes('/react-router/dist/production/')
}

/**
 * Tira as atribuições de displayName de nível de módulo e marca como puras as
 * chamadas de forwardRef, memo e createContext. Não mexe em mais nada.
 * @param {string} codigo
 */
export function semSobras(codigo) {
  return codigo.replace(DISPLAY_NAME, '').replace(CHAMADA_PURA, '= /* @__PURE__ */ $1')
}

/** Plugin do Vite: apelido para o build de produção e a limpeza acima. */
export function reactRouterDeProducao() {
  return {
    name: 'react-router-de-producao',
    apply: 'build',
    config: () => ({
      resolve: { alias: [{ find: /^react-router$/, replacement: REACT_ROUTER_PRODUCAO }] },
    }),
    transform(codigo, id) {
      return ehDoReactRouter(id) ? { code: semSobras(codigo), map: null } : null
    },
  }
}
