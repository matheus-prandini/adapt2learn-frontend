// Regras da tela "Explorar o documento" (front #215, adapt2learn#546), fora
// do JSX para serem testadas sem DOM. A grade é habilidade BNCC × dificuldade;
// célula vazia é buraco. Nenhum dado só por cor: cada regra devolve também o
// texto que vai na tela.

import { percentual } from './painelDaTurma'
import { faixaDoAcerto } from './evolucaoDoAluno'

/** As colunas, na ordem do backend, com o rótulo em português. */
export const ROTULO_DA_DIFICULDADE = { easy: 'Fácil', medium: 'Média', hard: 'Difícil' }
const NO_FEMININO = { easy: 'fácil', medium: 'média', hard: 'difícil' }

/** "sem questão difícil": o buraco dito em texto. */
export function textoDoBuraco(dificuldade) {
  return `sem questão ${NO_FEMININO[dificuldade] ?? 'nesta dificuldade'}`
}

/** "1 questão" / "3 questões". */
export function rotuloDaCelula(n) {
  return n === 1 ? '1 questão' : `${n} questões`
}

const COMPONENTE = { MA: 'Matemática', LP: 'Língua Portuguesa' }

/**
 * Ano e componente da habilidade: "6º ano · Matemática", "6º e 7º ano ·
 * Matemática", "Ensino médio". Fora do catálogo, "fora do catálogo da BNCC".
 * @param {{ anos: number[], componente: string | null, etapa: string | null, noCatalogo: boolean }} h
 */
export function anoEComponente(h) {
  if (!h.noCatalogo) return 'fora do catálogo da BNCC'
  const partes = []
  const anos = [...h.anos].sort((a, b) => a - b)
  if (anos.length === 1) partes.push(`${anos[0]}º ano`)
  else if (anos.length > 1) {
    const ult = anos.pop()
    partes.push(`${anos.map(a => `${a}º`).join(', ')} e ${ult}º ano`)
  } else if (h.etapa === 'EM') partes.push('Ensino médio')
  if (h.componente) partes.push(COMPONENTE[h.componente] ?? h.componente)
  return partes.join(' · ')
}

const ROTULO_DA_FAIXA = {
  alto: 'vai bem',
  medio: 'pede atenção',
  baixo: 'com dificuldade',
}

/**
 * Acerto da turma numa habilidade, com o rótulo de texto além da cor.
 * @param {{ acertos: number, tentativas: number } | null} t
 * @returns {{ texto: string, percentual: number | null, faixa: string, rotulo: string }}
 */
export function acertoDaTurma(t) {
  if (!t || !(t.tentativas > 0)) {
    return {
      texto: 'a turma não praticou esta habilidade nos jogos',
      percentual: null,
      faixa: 'vazio',
      rotulo: 'sem prática',
    }
  }
  const p = percentual(t.acertos, t.tentativas)
  const faixa = faixaDoAcerto(p)
  return {
    texto: `acertou ${t.acertos} de ${t.tentativas} (${p}%)`,
    percentual: p,
    faixa,
    rotulo: ROTULO_DA_FAIXA[faixa],
  }
}

/**
 * As questões de uma célula, na ordem dos ids, a partir da lista de exemplos.
 * Id sem exemplo correspondente (apagado entre as duas leituras) é ignorado,
 * e `faltando` diz quantos.
 * @template {{ id: string }} E
 * @param {string[]} ids
 * @param {E[]} exemplos
 */
export function questoesDaCelula(ids, exemplos) {
  const porId = new Map(exemplos.map(e => [e.id, e]))
  const achadas = ids.map(id => porId.get(id)).filter(Boolean)
  return { questoes: achadas, faltando: ids.length - achadas.length }
}

/**
 * Ordem das linhas: habilidade sem questão nenhuma primeiro (é o buraco
 * maior), depois mais buracos, depois o código.
 * @param {{ codigo: string, total: number, buracos: string[] }[]} habilidades
 */
export function ordemDasLinhas(habilidades) {
  return [...habilidades].sort(
    (a, b) =>
      (a.total === 0 ? 0 : 1) - (b.total === 0 ? 0 : 1) ||
      b.buracos.length - a.buracos.length ||
      a.codigo.localeCompare(b.codigo, 'pt-BR')
  )
}

/**
 * O resumo do topo, em frases.
 * @param {{ totalDeQuestoes: number, habilidades: unknown[], totalDeBuracos: number,
 *   semClassificacao: string[], semHabilidade: string[] }} e
 */
export function resumoDaExploracao(e) {
  const avisos = []
  if (e.semClassificacao.length)
    avisos.push(
      `${rotuloDaCelula(e.semClassificacao.length)} sem classificação (vieram do gerador simples) não ${e.semClassificacao.length === 1 ? 'entra' : 'entram'} na grade.`
    )
  if (e.semHabilidade.length)
    avisos.push(
      `${rotuloDaCelula(e.semHabilidade.length)} sem habilidade BNCC não ${e.semHabilidade.length === 1 ? 'entra' : 'entram'} na grade.`
    )
  return {
    questoes: e.totalDeQuestoes,
    habilidades: e.habilidades.length,
    buracos: e.totalDeBuracos,
    avisos,
  }
}

/**
 * Estado da tela.
 * @param {{ carregando?: boolean, erro?: { status?: number, detail?: unknown } | null,
 *   exploracao?: { explicacao: string | null, habilidades: unknown[] } | null }} e
 */
export function estadoDaExploracao({ carregando, erro, exploracao } = {}) {
  if (erro) return erro.status === 404 ? 'nao-encontrado' : 'erro'
  if (carregando || !exploracao) return 'carregando'
  if (exploracao.explicacao) return 'sem-classificacao'
  if (exploracao.habilidades.length === 0) return 'vazio'
  return 'ok'
}

/** O 404 da turma (de outro professor ou inexistente), diferente do documento. */
export function ehTurmaNaoEncontrada(erro) {
  return erro?.status === 404 && erro?.detail === 'Turma não encontrada'
}
