// Regras da tela "Minha turma" (adapt2learn#150, front #52), fora do JSX para
// serem testadas sem DOM. O limite de destaque (erros seguidos) vem do backend
// (`erros_seguidos_para_destaque`): o número fica num lugar só, lá.

/**
 * @typedef {{ skill: string, descricao?: string | null, acertos: number, tentativas: number }} Habilidade
 * @typedef {{ alunoId: string, nome: string, jogou: boolean, tempoRespondendoMs: number,
 *   tentativas: number, habilidades: Habilidade[],
 *   travadoEm: { skill: string, descricao?: string | null, errosSeguidos: number }[] }} Aluno
 */

/** Percentual inteiro de acerto, ou null sem tentativa. */
export function percentual(acertos, tentativas) {
  if (!(tentativas > 0)) return null
  return Math.round((Math.min(acertos, tentativas) / tentativas) * 100)
}

/** "7 de 10 (70%)", ou "—" sem tentativa. */
export function rotuloDeAcerto({ acertos, tentativas }) {
  const p = percentual(acertos, tentativas)
  return p === null ? '—' : `${acertos} de ${tentativas} (${p}%)`
}

/**
 * Tempo respondendo, legível. Não é "tempo de jogo": é a soma do tempo de
 * resposta das tentativas (o backend explica por quê).
 */
export function tempoLegivel(ms) {
  if (!(ms > 0)) return '—'
  const minutos = Math.round(ms / 60000)
  if (minutos < 1) return 'menos de 1 min'
  if (minutos < 60) return `${minutos} min`
  const h = Math.floor(minutos / 60)
  const m = minutos % 60
  return m ? `${h} h ${m} min` : `${h} h`
}

/** Nome para mostrar. O identificador do aluno nunca aparece na tela. */
export function nomeDoAluno(aluno) {
  return aluno?.nome?.trim() || 'Aluno sem nome cadastrado'
}

/**
 * Quem terminou a janela errando a mesma habilidade seguidamente, a partir do
 * limite do backend. Mais erros primeiro.
 * @param {{ alunos: Aluno[], errosParaDestaque: number }} painel
 */
export function destaques({ alunos, errosParaDestaque }) {
  const limite = errosParaDestaque > 0 ? errosParaDestaque : 3
  const saida = []
  for (const a of alunos) {
    for (const t of a.travadoEm) {
      if (t.errosSeguidos >= limite) {
        saida.push({
          alunoId: a.alunoId,
          nome: nomeDoAluno(a),
          skill: t.skill,
          descricao: t.descricao ?? null,
          errosSeguidos: t.errosSeguidos,
        })
      }
    }
  }
  return saida.sort(
    (x, y) => y.errosSeguidos - x.errosSeguidos || x.nome.localeCompare(y.nome, 'pt-BR')
  )
}

/**
 * Ordem da lista: quem está travado primeiro, depois quem não jogou, depois o
 * resto; em cada grupo, por nome.
 * @param {Aluno[]} alunos
 * @param {number} errosParaDestaque
 */
export function ordemDosAlunos(alunos, errosParaDestaque) {
  const limite = errosParaDestaque > 0 ? errosParaDestaque : 3
  const grupo = a => (a.travadoEm.some(t => t.errosSeguidos >= limite) ? 0 : a.jogou ? 2 : 1)
  return [...alunos].sort(
    (x, y) => grupo(x) - grupo(y) || nomeDoAluno(x).localeCompare(nomeDoAluno(y), 'pt-BR')
  )
}

/**
 * Estado da tela.
 * @param {{ carregando?: boolean, erro?: string | null, painel?: { alunos: Aluno[], jogaram: number } | null }} e
 * @returns {'carregando' | 'erro' | 'sem-alunos' | 'ninguem-jogou' | 'ok'}
 */
export function estadoDoPainel({ carregando, erro, painel } = {}) {
  if (erro) return 'erro'
  if (carregando || !painel) return 'carregando'
  if (painel.alunos.length === 0) return 'sem-alunos'
  if (painel.jogaram === 0) return 'ninguem-jogou'
  return 'ok'
}

/** "EF06MA07", "EM13MAT101", "EF15LP01". */
export const CODIGO_BNCC = /^E[FM]\d{2}[A-Z]{2,3}\d{2,3}$/

/**
 * Como a habilidade aparece (front #137, adapt2learn#355): com descrição, ela
 * é o texto principal e o código BNCC vai menor ao lado (o código interno de
 * uma habilidade de jogo, "adicao", não aparece: #281); sem descrição (null
 * ou backend antigo), só o código, como antes. `completo` é o texto inteiro,
 * para o `title`, porque a tela corta a descrição em duas linhas.
 * @param {{ skill?: unknown, descricao?: unknown } | null | undefined} h
 * @returns {{ principal: string, codigo: string, completo: string }}
 */
export function rotuloDaHabilidade(h) {
  const skill = typeof h?.skill === 'string' ? h.skill.trim() : ''
  const desc = typeof h?.descricao === 'string' ? h.descricao.trim() : ''
  if (desc && !CODIGO_BNCC.test(skill)) return { principal: desc, codigo: '', completo: desc }
  if (!desc || desc === skill) return { principal: skill, codigo: '', completo: skill }
  return {
    principal: desc,
    codigo: skill,
    completo: skill ? `${desc} · ${skill}` : desc,
  }
}
