/**
 * Catálogo de disciplinas/subáreas a partir de documentos e word-challenges.
 */

/**
 * Chave de comparação de disciplina, subárea e escola: ignora caixa, espaço
 * nas pontas e acento ("Matematica", "MATEMÁTICA" e "Matemática" são a mesma
 * disciplina). É só chave: a grafia mostrada ao aluno sai de
 * `preferirGrafia`.
 *
 * O backend compara as grafias do mesmo jeito (grava a canônica e lê as
 * antigas), então o valor escolhido aqui encontra as questões das duas.
 * @param {string} [value]
 */
export function normalizeContentKey(value) {
  if (!value || typeof value !== 'string') return ''
  return value
    .trim()
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .normalize('NFC')
    .toLocaleLowerCase('pt-BR')
}

/**
 * Entre duas grafias da mesma chave, qual mostrar. Fica a primeira que
 * apareceu, a não ser que a nova tenha acento e ela não: entre "Matematica"
 * e "Matemática", o aluno lê "Matemática", qualquer que seja a ordem.
 * @param {string} atual
 * @param {string} nova
 */
export function preferirGrafia(atual, nova) {
  const temAcento = v => v.normalize('NFD') !== v.normalize('NFD').replace(/\p{Diacritic}/gu, '')
  return !temAcento(atual) && temAcento(nova) ? nova : atual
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
