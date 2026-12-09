// Regras da sugestão de atividade no painel da turma (front #128,
// adapt2learn#349), fora do componente para serem testadas sem DOM.
import { mapApiError } from '../api/httpClient'

/** O backend só aceita código de habilidade (como os dos jogos): sem acento nem espaço. */
const CODIGO = /^[A-Za-z0-9._-]{1,40}$/

/** `true` quando o botão "Sugerir atividade" pode aparecer para a habilidade. */
export function podeSugerir(skill) {
  return typeof skill === 'string' && CODIGO.test(skill)
}

/**
 * As habilidades em que algum aluno travou, sem repetir, com quantos alunos
 * travaram em cada uma. Mais alunos primeiro. Só as que o backend aceita.
 * @param {{ alunoId: string, skill: string }[]} travados saída de `destaques`
 * @returns {{ skill: string, alunos: number }[]}
 */
export function habilidadesParaSugerir(travados) {
  const alunos = new Map()
  for (const t of travados ?? []) {
    if (!podeSugerir(t.skill)) continue
    if (!alunos.has(t.skill)) alunos.set(t.skill, new Set())
    alunos.get(t.skill).add(t.alunoId)
  }
  return [...alunos]
    .map(([skill, ids]) => ({ skill, alunos: ids.size }))
    .sort((a, b) => b.alunos - a.alunos || a.skill.localeCompare(b.skill, 'pt-BR'))
}

/** "Outras ideias" só aparece enquanto o limite semanal não acabou. */
export function podePedirOutras(sugestao) {
  return (sugestao?.outrasIdeiasRestantes ?? 0) > 0
}

/** O texto que explica o limite, com ou sem pedidos restantes. */
export function textoDoLimite(sugestao) {
  const n = sugestao?.outrasIdeiasRestantes ?? 0
  if (n <= 0)
    return 'Você já pediu outras ideias 2 vezes nesta semana. Novas ideias na semana que vem.'
  return n === 1
    ? 'Ainda dá para pedir outras ideias 1 vez nesta semana.'
    : `Ainda dá para pedir outras ideias ${n} vezes nesta semana.`
}

/**
 * Texto simples para colar num plano de aula. Leva o aviso de IA junto.
 * @param {import('../api/sugestaoDeAtividadeApi').Sugestao} sugestao
 */
export function textoParaCopiar(sugestao) {
  const blocos = sugestao.ideias.map((ideia, n) => {
    const linhas = [`${n + 1}. ${ideia.titulo}`]
    ideia.passos.forEach((p, i) => linhas.push(`   ${i + 1}) ${p}`))
    if (ideia.material) linhas.push(`   Material: ${ideia.material}`)
    return linhas.join('\n')
  })
  return [
    `Ideias de atividade: ${sugestao.habilidade}`,
    '',
    ...blocos.flatMap((b, i) => (i ? ['', b] : [b])),
    '',
    `(${sugestao.rotulo})`,
  ].join('\n')
}

/**
 * Mensagem de erro em português. Nos casos em que o backend explica o que
 * houve para o professor (409 de escola com estudo ou pedido simultâneo, 429
 * do limite, 422 de habilidade sem resposta), mostra o texto dele. Nos demais
 * (403, 502, 5xx), a tradução comum do `mapApiError`, sem detalhe técnico.
 * @param {{ status?: number, detail?: unknown, message?: string }} erro
 */
export function mensagemDaSugestao(erro) {
  const status = erro?.status
  const detalhe = typeof erro?.detail === 'string' ? erro.detail.trim() : ''
  if ((status === 409 || status === 429) && detalhe) return detalhe
  if (status === 422) {
    return detalhe && !detalhe.startsWith('[')
      ? detalhe
      : 'Não há respostas desta habilidade na turma nesta semana para sugerir atividade.'
  }
  if (status === 502) return mapApiError(502)
  if (status === 403) return mapApiError(403)
  if (typeof status === 'number' && status >= 500) {
    return mapApiError(
      status,
      'Não foi possível gerar a sugestão agora. Tente de novo em instantes.'
    )
  }
  return erro?.message || 'Não foi possível gerar a sugestão.'
}

/** O 429 quer dizer que o limite acabou: "Outras ideias" some. */
export function limiteAcabou(erro) {
  return erro?.status === 429
}
