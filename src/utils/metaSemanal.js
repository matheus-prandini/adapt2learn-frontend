// Meta semanal de prática (front #53, adapt2learn#151), fora do JSX para ser
// testada sem DOM. Quem decide se a meta está ligada é o backend: desligada,
// ou em escola com estudo (onde só o platform_admin liga), a API devolve
// `meta_minutos: null` e nada aparece. O front não decide sozinho.
//
// Sem ranking: o aluno vê só o próprio progresso, e nada aqui compara alunos.
// Este módulo entra no bundle do aluno (Dashboard é eager); o que é só da
// equipe fica em metaDaEscola.js, que só a tela lazy da turma importa.

const inteiroOuNulo = v => (Number.isInteger(v) && v >= 0 ? v : null)

/**
 * Progresso de um aluno, seja o `MeuProgresso` do aluno, seja o
 * `ProgressoDaMeta` de uma linha do painel. Meta desligada ou resposta torta
 * vira null: na dúvida, nada aparece.
 * @param {unknown} bruto
 * @returns {{ metaMinutos: number, minutosPraticados: number, atingiu: boolean, tentativasSemTempo: number } | null}
 */
export function normalizarProgresso(bruto) {
  const p = /** @type {Record<string, any>} */ (bruto ?? {})
  const meta = inteiroOuNulo(p.meta_minutos)
  if (!meta) return null
  const praticados = inteiroOuNulo(p.minutos_praticados) ?? 0
  return {
    metaMinutos: meta,
    minutosPraticados: praticados,
    // O backend diz se atingiu; sem o campo, a conta é a mesma régua.
    atingiu: typeof p.atingiu === 'boolean' ? p.atingiu : praticados >= meta,
    tentativasSemTempo: inteiroOuNulo(p.tentativas_sem_tempo) ?? 0,
  }
}

/**
 * O que a barra do aluno precisa. O valor para na meta (a barra não passa de
 * cheia), e o texto é curto: o aluno lê pouco, e o leitor de tela lê a frase.
 * @param {ReturnType<typeof normalizarProgresso>} progresso
 */
export function barraDaMeta(progresso) {
  if (!progresso) return null
  const { metaMinutos: max, minutosPraticados, atingiu } = progresso
  const valor = Math.min(minutosPraticados, max)
  return {
    valor,
    max,
    percentual: Math.round((valor / max) * 100),
    rotulo: `${minutosPraticados} de ${max} min`,
    textoParaLeitor: atingiu
      ? `Meta da semana cumprida: ${minutosPraticados} de ${max} minutos`
      : `Meta da semana: ${minutosPraticados} de ${max} minutos`,
    atingiu,
  }
}
