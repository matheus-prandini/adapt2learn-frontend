/**
 * Catálogo de disciplinas/subáreas a partir de documentos e word-challenges.
 */

const semAcento = v => v.normalize('NFD').replace(/\p{Diacritic}/gu, '')

/**
 * Chave de comparação de disciplina, subárea e escola: ignora caixa, acento,
 * espaço nas pontas e espaço repetido ("Matematica", "MATEMÁTICA" e
 * "Matemática" são a mesma disciplina). É só chave: a grafia mostrada ao
 * aluno sai de `preferirGrafia`.
 *
 * O backend compara do mesmo jeito (adapt2learn#163) e busca as variantes
 * do valor pedido: ele mesmo, sem acento, com iniciais maiúsculas e só com
 * a primeira maiúscula.
 * @param {string} [value]
 */
export function normalizeContentKey(value) {
  if (!value || typeof value !== 'string') return ''
  return semAcento(value.trim().replace(/\s+/g, ' ')).normalize('NFC').toLocaleLowerCase('pt-BR')
}

/**
 * Quanto uma grafia serve para mostrar e mandar ao backend: acento vale
 * mais (o aluno lê "Matemática"), e caixa de título vale também, porque é a
 * forma que o backend acha a partir de qualquer outra. Toda maiúscula ou
 * toda minúscula não conta como caixa boa.
 * @param {string} v
 */
function qualidadeDaGrafia(v) {
  const temAcento = semAcento(v) !== v.normalize('NFD')
  const temLetra = /\p{L}/u.test(v)
  const caixaBoa =
    temLetra &&
    v !== v.toLocaleUpperCase('pt-BR') &&
    v !== v.toLocaleLowerCase('pt-BR') &&
    v.charAt(0) === v.charAt(0).toLocaleUpperCase('pt-BR')
  return (temAcento ? 2 : 0) + (caixaBoa ? 1 : 0)
}

/**
 * Entre duas grafias da mesma chave, qual mostrar: a de maior qualidade
 * (acento primeiro, depois caixa de título); no empate, a que já estava.
 * @param {string} atual
 * @param {string} nova
 */
export function preferirGrafia(atual, nova) {
  return qualidadeDaGrafia(nova) > qualidadeDaGrafia(atual) ? nova : atual
}

/**
 * Restrição TEMPORÁRIA por escola (estudo em andamento): enquanto a escola
 * estiver listada aqui, os alunos só conseguem selecionar as subáreas
 * permitidas. Vazio = nenhuma escola restrita. Para travar de novo, adicione
 * a entrada (ex.: `'messias pedreiro': ['Geometria Plana']`).
 * Chaves e valores são comparados via normalizeContentKey (caixa e acento não importam).
 */
const SCHOOL_SUBAREA_ALLOWLIST = {}

/**
 * @param {string} [schoolId]
 */
export function hasSubareaRestriction(schoolId) {
  return Boolean(SCHOOL_SUBAREA_ALLOWLIST[normalizeContentKey(schoolId)])
}

/**
 * Filtra as subáreas pela allowlist da escola; escolas sem restrição
 * recebem a lista intacta.
 * @param {string} [schoolId]
 * @param {string[]} subareas
 */
export function filterAllowedSubareas(schoolId, subareas) {
  const allow = SCHOOL_SUBAREA_ALLOWLIST[normalizeContentKey(schoolId)]
  if (!allow || !Array.isArray(subareas)) return subareas
  const allowedKeys = new Set(allow.map(normalizeContentKey))
  return subareas.filter(s => allowedKeys.has(normalizeContentKey(s)))
}

/**
 * @param {Array<{ discipline?: string, subarea?: string }>} docs
 * @param {Array<{ discipline?: string, subarea?: string }>} wordChallengeItems
 */
export function buildContentCatalog(docs = [], wordChallengeItems = []) {
  /** @type {Map<string, { discipline: string, subareas: Map<string, string> }>} */
  const byDisciplineKey = new Map()

  const ingest = (discipline, subarea) => {
    const d = discipline?.trim()
    if (!d) return

    const disciplineKey = normalizeContentKey(d)
    if (!byDisciplineKey.has(disciplineKey)) {
      byDisciplineKey.set(disciplineKey, { discipline: d, subareas: new Map() })
    } else {
      const atual = byDisciplineKey.get(disciplineKey)
      atual.discipline = preferirGrafia(atual.discipline, d)
    }

    const s = subarea?.trim()
    if (!s) return

    const entry = byDisciplineKey.get(disciplineKey)
    const subareaKey = normalizeContentKey(s)
    entry.subareas.set(subareaKey, preferirGrafia(entry.subareas.get(subareaKey) ?? s, s))
  }

  for (const doc of docs) ingest(doc.discipline, doc.subarea)
  for (const item of wordChallengeItems) ingest(item.discipline, item.subarea)

  const disciplines = Array.from(byDisciplineKey.values())
    .map(entry => entry.discipline)
    .sort((a, b) => a.localeCompare(b, 'pt-BR'))

  return {
    disciplines,
    /**
     * @param {string} discipline
     */
    getSubareas(discipline) {
      const key = normalizeContentKey(discipline)
      const entry = byDisciplineKey.get(key)
      if (!entry) return []
      return Array.from(entry.subareas.values()).sort((a, b) => a.localeCompare(b, 'pt-BR'))
    },
  }
}

/**
 * Grafia de uma disciplina ou subárea digitada pelo professor (texto livre,
 * "+ Nova disciplina…"): tira o espaço das pontas e o repetido e, se a chave
 * já existe no catálogo ("matematica" com "Matemática" na lista), devolve a
 * grafia do catálogo, para não nascer uma segunda disciplina igual. Vazio
 * devolve ''.
 * @param {string} [digitada]
 * @param {string[]} [opcoes]
 */
export function grafiaDoCatalogo(digitada, opcoes = []) {
  if (!digitada || typeof digitada !== 'string') return ''
  const limpa = digitada.trim().replace(/\s+/g, ' ')
  if (!limpa) return ''
  const chave = normalizeContentKey(limpa)
  const existente = opcoes.find(o => normalizeContentKey(o) === chave)
  return existente ?? limpa
}

/**
 * Se o campo de disciplina abre direto como texto: catálogo vazio (escola
 * nova, sem documento nem desafio) ou o professor pediu "+ Nova disciplina…".
 * Enquanto as opções carregam, fica no select (desabilitado).
 * @param {{ opcoes?: string[], carregando?: boolean, pediuNova?: boolean }} estado
 */
export function disciplinaEmTextoLivre({ opcoes = [], carregando = false, pediuNova = false }) {
  if (carregando) return false
  return pediuNova || opcoes.length === 0
}

/**
 * @param {Array<{ discipline?: string, subarea?: string }>} docs
 * @param {Array<{ discipline?: string, subarea?: string }>} wordChallengeItems
 */
export function buildDisciplineOptions(docs, wordChallengeItems) {
  return buildContentCatalog(docs, wordChallengeItems).disciplines
}

/**
 * @param {string} discipline
 * @param {Array<{ discipline?: string, subarea?: string }>} docs
 * @param {Array<{ discipline?: string, subarea?: string }>} wordChallengeItems
 */
export function buildSubareaOptions(discipline, docs, wordChallengeItems) {
  if (!discipline?.trim()) return []
  return buildContentCatalog(docs, wordChallengeItems).getSubareas(discipline)
}

/**
 * @param {{ id?: string, game_id?: string }} game
 */
export function getGameId(game) {
  return game?.id || game?.game_id || ''
}
