// Regras da tela de custo de IA (front #124), fora do componente para serem
// testadas sem DOM. Só agregado por escola: nada de aluno passa por aqui.

/**
 * Só a marca platform_admin (do /me) vê a aba. Esconder não protege nada: a
 * API recusa os demais com 403.
 */
export function veCustoDeIa(perfil) {
  return perfil?.platform_admin === true
}

/** Id que o backend usa para chamada sem escola (adapt2learn#290). */
export const SEM_ESCOLA = 'sem_escola'

/** AAAA-MM do mês corrente, no relógio de quem usa (a plataforma opera em BRT). */
export function mesCorrente(agora = new Date()) {
  return `${agora.getFullYear()}-${String(agora.getMonth() + 1).padStart(2, '0')}`
}

/** `true` para AAAA-MM com mês de 01 a 12. */
export function mesValido(mes) {
  const m = /^(\d{4})-(\d{2})$/.exec(mes ?? '')
  return !!m && Number(m[2]) >= 1 && Number(m[2]) <= 12
}

const NOMES_DOS_MESES = [
  'janeiro',
  'fevereiro',
  'março',
  'abril',
  'maio',
  'junho',
  'julho',
  'agosto',
  'setembro',
  'outubro',
  'novembro',
  'dezembro',
]

/** `2026-12` → `dezembro de 2026`. */
export function nomeDoMes(mes) {
  if (!mesValido(mes)) return mes ?? ''
  const [a, m] = mes.split('-')
  return `${NOMES_DOS_MESES[Number(m) - 1]} de ${a}`
}

/** US$ em pt-BR. Valor pequeno ganha mais casas, para não virar "US$ 0,00". */
export function dolares(valor) {
  if (typeof valor !== 'number' || !Number.isFinite(valor)) return '—'
  const casas = valor !== 0 && Math.abs(valor) < 1 ? 4 : 2
  return valor.toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
    maximumFractionDigits: casas,
  })
}

/** Custo por aluno ativo: nulo (escola sem aluno ativo) vira "—", nunca 0 nem NaN. */
export function porAlunoAtivo(valor) {
  return typeof valor === 'number' && Number.isFinite(valor) ? dolares(valor) : '—'
}

/**
 * Variação do custo contra o mês anterior, em texto (não só cor).
 * @param {number} atual
 * @param {number | null} anterior `null` quando a escola não aparece no mês anterior
 * @returns {{ direcao: 'sobe' | 'desce' | 'igual' | 'novo', texto: string }}
 */
export function variacao(atual, anterior) {
  if (anterior === null || anterior === 0) {
    return atual > 0
      ? { direcao: 'novo', texto: 'sem gasto no mês anterior' }
      : { direcao: 'igual', texto: 'sem gasto nos dois meses' }
  }
  const diferenca = atual - anterior
  if (Math.abs(diferenca) < 1e-9) return { direcao: 'igual', texto: '= igual ao mês anterior' }
  const pct = Math.round((Math.abs(diferenca) / anterior) * 100)
  return diferenca > 0
    ? { direcao: 'sobe', texto: `▲ subiu ${pct}% (+${dolares(diferenca)})` }
    : { direcao: 'desce', texto: `▼ caiu ${pct}% (−${dolares(-diferenca)})` }
}

/**
 * Linhas da tabela: uma por escola que gastou no mês pedido ou no anterior,
 * com o nome, a comparação e os avisos. Ordem: maior custo no mês primeiro;
 * empate pelo nome.
 *
 * @param {{ meses: string[], escolas: import('../api/custoDeIaApi').CustoDaEscola[] }} resposta
 * @param {string} mes o mês pedido
 * @param {Map<string, string> | Record<string, string>} [nomes] id → nome da escola
 */
export function linhasDoCusto(resposta, mes, nomes = {}) {
  const nomeDe = id =>
    id === SEM_ESCOLA ? 'Sem escola' : (nomes instanceof Map ? nomes.get(id) : nomes[id]) || id
  const anteriorMes = resposta.meses?.[1] ?? null
  const doMes = new Map()
  const doAnterior = new Map()
  for (const c of resposta.escolas ?? []) {
    if (c.mes === mes) doMes.set(c.schoolId, c)
    else if (c.mes === anteriorMes) doAnterior.set(c.schoolId, c)
  }
  const ids = new Set([...doMes.keys(), ...doAnterior.keys()])
  const linhas = [...ids].map(id => {
    const atual = doMes.get(id)
    const antes = doAnterior.get(id)
    const custo = atual?.custoUsd ?? 0
    return {
      schoolId: id,
      nome: nomeDe(id),
      semEscola: id === SEM_ESCOLA,
      custoUsd: custo,
      chamadas: atual?.chamadas ?? 0,
      alunosAtivos: atual?.alunosAtivos ?? 0,
      custoPorAlunoAtivo: atual ? atual.custoPorAlunoAtivo : null,
      tarefaQueMaisGasta: atual?.tarefaQueMaisGasta ?? null,
      custoSubestimado: (atual?.chamadasSemCusto ?? 0) > 0,
      chamadasSemCusto: atual?.chamadasSemCusto ?? 0,
      custoAnterior: antes ? antes.custoUsd : null,
      variacao: variacao(custo, antes ? antes.custoUsd : null),
    }
  })
  return linhas.sort(
    (a, b) =>
      b.custoUsd - a.custoUsd || a.nome.localeCompare(b.nome, 'pt-BR', { sensitivity: 'base' })
  )
}

/** Total do mês, somando as linhas. */
export function totalDoMes(linhas) {
  return (linhas ?? []).reduce((s, l) => s + l.custoUsd, 0)
}
