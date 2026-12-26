// Cada tela carrega só os seus ícones (front #284).
//
// O react-icons traz os 1.541 ícones do Lucide num arquivo só. O bundler tira os
// que ninguém importa, mas não divide um módulo entre chunks: basta uma tela do
// aluno importar um ícone para o módulo morar na carga inicial, com os ícones de
// TODAS as telas, inclusive as de admin e professor (medido em 26/12: 64,8 kB
// antes de minificar). No build, este plugin troca
//
//   import { LuMap, LuX } from 'react-icons/lu'
//
// por um módulo virtual por ícone, e aí cada um vai para o chunk de quem o usa.
//
// Só no build: o dev server e o vitest seguem com o pacote como ele é.
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const PACOTE = fileURLToPath(new URL('../node_modules/react-icons/lu/index.mjs', import.meta.url))
const PREFIXO = 'virtual:icone-lu/'
const IMPORTACAO = /import\s*\{([^}]*)\}\s*from\s*(['"])react-icons\/lu\2/g

/**
 * Troca cada `import { A, B as C } from 'react-icons/lu'` por um import por
 * ícone. Devolve null quando não há o que trocar.
 * @param {string} codigo
 */
export function umImportPorIcone(codigo) {
  if (!codigo.includes('react-icons/lu')) return null
  const novo = codigo.replace(IMPORTACAO, (_, nomes) =>
    nomes
      .split(',')
      .map(n => n.trim())
      .filter(Boolean)
      .map(n => `import { ${n} } from '${PREFIXO}${n.split(/\s+as\s+/)[0]}'`)
      .join(';')
  )
  return novo === codigo ? null : novo
}

/** O módulo de um ícone só, recortado do pacote. Erra se o ícone não existe. */
export function moduloDoIcone(nome, pacote) {
  const inicio = pacote.indexOf(`export function ${nome} (props) {`)
  const fim = pacote.indexOf('\n};', inicio)
  if (inicio < 0 || fim < 0) throw new Error(`react-icons/lu não tem o ícone "${nome}"`)
  return `import { GenIcon } from 'react-icons/lib'\n${pacote.slice(inicio, fim)}\n}\n`
}

/** Plugin do Vite: um módulo por ícone do Lucide, só no build. */
export function iconesPorTela() {
  let pacote
  return {
    name: 'icones-por-tela',
    apply: 'build',
    enforce: 'pre',
    transform(codigo, id) {
      if (id.includes('node_modules')) return null
      const novo = umImportPorIcone(codigo)
      return novo === null ? null : { code: novo, map: null }
    },
    resolveId: id => (id.startsWith(PREFIXO) ? { id: `\0${id}`, moduleSideEffects: false } : null),
    load(id) {
      if (!id.startsWith(`\0${PREFIXO}`)) return null
      pacote ??= readFileSync(PACOTE, 'utf8')
      return moduloDoIcone(id.slice(PREFIXO.length + 1), pacote)
    },
  }
}
