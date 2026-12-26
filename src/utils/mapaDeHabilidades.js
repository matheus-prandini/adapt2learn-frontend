// Mapa de habilidades da ficha do aluno (front #281, adapt2learn#896), fora do
// JSX para ser testado sem DOM. Só a tela lazy do professor importa.
//
// Quem decide a situação de cada habilidade e quais são as duas maiores
// dificuldades é o backend (app/services/habilidades_com_mais_erro.py). Aqui só
// entram a cor de cada quadro da semana, a ordem das linhas e os textos.

import { CODIGO_BNCC } from './painelDaTurma'
import { inicioDaSemana, naSemana, rotuloDaSemana } from './evolucaoDoAluno'

/** Com menos respostas que isso na semana, o quadro não ganha cor de erro. */
export const MINIMO_NA_SEMANA = 5

/**
 * As faixas de erro, da mais clara para a mais escura. As cores valem nos dois
 * temas, cada uma com o próprio texto (contraste AA conferido no teste), para
 * "quanto mais escuro, mais erros" ser verdade também no tema escuro.
 */
export const FAIXAS = [
  { id: 'ate-25', rotulo: 'errou até 25%', fundo: '#FFF3DC', texto: '#4A2C04' },
  { id: 'ate-50', rotulo: '26% a 50%', fundo: '#FFD690', texto: '#4A2C04' },
  { id: 'ate-75', rotulo: '51% a 75%', fundo: '#EE9A2E', texto: '#2B1802' },
  { id: 'mais-de-75', rotulo: 'mais de 75%', fundo: '#8F4306', texto: '#FFFFFF' },
]

/** A faixa de erro, em inteiros: 25%, 50% e 75% exatos ficam na faixa de baixo. */
export function faixaDoErro(erros, respostas) {
  if (erros * 4 <= respostas) return FAIXAS[0]
  if (erros * 2 <= respostas) return FAIXAS[1]
  if (erros * 4 <= respostas * 3) return FAIXAS[2]
  return FAIXAS[3]
}

/**
 * O quadro de uma habilidade numa semana. `leitor` é a frase do leitor de tela.
 * @param {{ acertos: number, tentativas: number }} contagem
 */
export function quadroDaSemana({ acertos, tentativas }) {
  if (!(tentativas > 0)) {
    return { tipo: 'sem-respostas', texto: '–', leitor: 'sem respostas', faixa: null }
  }
  const erros = Math.max(tentativas - acertos, 0)
  const texto = `${erros} de ${tentativas}`
  if (tentativas < MINIMO_NA_SEMANA) {
    return { tipo: 'poucas', texto, leitor: `errou ${texto}, poucas respostas`, faixa: null }
  }
  return {
    tipo: 'com-cor',
    texto,
    leitor: `errou ${texto}`,
    faixa: faixaDoErro(erros, tentativas),
  }
}

/** Os cabeçalhos das semanas: o dia em que cada uma começa, e "esta semana" na última. */
export function semanasDoMapa(semanas) {
  return semanas.map((s, i) => ({
    chave: s.desde || String(i),
    curto: i === semanas.length - 1 ? 'esta semana' : inicioDaSemana(s.desde),
    completo: rotuloDaSemana(s.desde, s.ate),
  }))
}

const SITUACOES = {
  erra_mais_da_metade: { ordem: 1, rotulo: 'Errou mais da metade', tom: 'dificuldade' },
  acompanhar: { ordem: 2, rotulo: 'Acompanhar', tom: 'acompanhar' },
  vai_bem: { ordem: 3, rotulo: 'Vai bem', tom: 'vai-bem' },
  poucas_respostas: { ordem: 4, rotulo: 'Poucas respostas', tom: 'poucas' },
}
const SEM_SITUACAO = { ordem: 5, rotulo: '—', tom: 'poucas' }

/** "Matemática" ou "Leitura", pelos códigos BNCC da habilidade; '' quando não dá para saber. */
export function areaDaHabilidade({ skill, bncc }) {
  const propria = CODIGO_BNCC.test(skill)
  const codigo = propria ? skill : (bncc?.[0] ?? '')
  if (!CODIGO_BNCC.test(codigo)) return ''
  if (codigo.slice(4, 6) === 'MA') return 'Matemática'
  if (codigo.slice(4, 6) === 'LP') return propria ? 'Língua Portuguesa' : 'Leitura'
  return ''
}

/**
 * As linhas do mapa: as maiores dificuldades na ordem do backend e depois as
 * outras, por situação e por proporção de erro.
 * @param {{ mapa: { recentes: any[], maiores: any[], minimoDeRespostas: number }, semanas: any[] }} ficha
 */
export function linhasDoMapa({ mapa, semanas }) {
  const posicao = new Map(mapa.maiores.map((h, i) => [h.skill, i]))
  return mapa.recentes
    .map(h => {
      const lugar = posicao.get(h.skill)
      const s = SITUACOES[h.situacao] ?? SEM_SITUACAO
      const poucas = h.situacao === 'poucas_respostas'
      return {
        ...h,
        area: areaDaHabilidade(h),
        ordem: lugar === undefined ? s.ordem : 0,
        lugar: lugar ?? 0,
        situacaoRotulo: lugar === undefined ? s.rotulo : `${lugar + 1}ª dificuldade`,
        situacaoTom: lugar === undefined ? s.tom : 'dificuldade',
        ultimas: `${h.erros} de ${h.respostas}`,
        detalhe: poucas
          ? `mínimo é ${mapa.minimoDeRespostas}`
          : `${Math.round((h.erros / h.respostas) * 100)}% de erro`,
        quadros: semanas.map(w => quadroDaSemana(naSemana(w, h.skill))),
      }
    })
    .sort(
      (a, b) =>
        a.ordem - b.ordem ||
        a.lugar - b.lugar ||
        b.erros / b.respostas - a.erros / a.respostas ||
        (a.descricao || a.skill).localeCompare(b.descricao || b.skill, 'pt-BR')
    )
}

/**
 * O topo da ficha: o título, os cartões (0 a 2) e o aviso quando não há duas.
 * @param {{ recentes: any[], maiores: any[], minimoDeRespostas: number }} mapa
 */
export function topoDoMapa({ recentes, maiores, minimoDeRespostas: minimo }) {
  const cartoes = maiores.map(h => ({ ...h, area: areaDaHabilidade(h) }))
  if (cartoes.length >= 2) {
    return { titulo: 'As duas maiores dificuldades do aluno', cartoes, aviso: null }
  }
  const titulo = 'As maiores dificuldades do aluno'
  if (cartoes.length === 1) {
    return {
      titulo: 'A maior dificuldade do aluno',
      cartoes,
      aviso: {
        titulo: 'Nenhuma outra por enquanto',
        texto: `Nas outras habilidades, o aluno acerta metade ou mais, ou ainda tem menos de ${minimo} respostas.`,
      },
    }
  }
  if (recentes.every(h => h.situacao === 'poucas_respostas')) {
    return {
      titulo,
      cartoes,
      aviso: {
        titulo: 'Ainda não dá para dizer',
        texto: `O aluno tem menos de ${minimo} respostas em cada habilidade. O mapa mostra o que já existe, sem apontar dificuldade.`,
      },
    }
  }
  return {
    titulo,
    cartoes,
    aviso: {
      titulo: 'Nenhuma dificuldade a destacar',
      texto: `Em todas as habilidades com ${minimo} respostas ou mais, o aluno acerta metade ou mais.`,
    },
  }
}
