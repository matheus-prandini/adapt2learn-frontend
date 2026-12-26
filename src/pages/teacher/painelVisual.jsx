import React from 'react'
import { LuTrendingUp, LuTrendingDown, LuMinus } from 'react-icons/lu'
import { rotuloDaHabilidade } from '../../utils/painelDaTurma'
import { faixaDoAcerto, inicioDaSemana, rotuloDaSemana } from '../../utils/evolucaoDoAluno'
import { percentual } from '../../utils/painelDaTurma'
import { soLeitor } from './soLeitor'

/**
 * Peças visuais do painel da turma e da ficha do aluno (front #211). Lazy:
 * só as telas da equipe importam. As regras estão em utils/evolucaoDoAluno.js
 * e utils/painelDaTurma.js, testadas sem DOM; aqui é só desenho.
 */

/**
 * Nome da habilidade (front #137): a descrição em até duas linhas, com o
 * código BNCC menor ao lado; sem descrição, só o código. O texto inteiro fica
 * no `title` e no DOM (o leitor de tela lê tudo; o corte é só visual).
 */
export function NomeDaHabilidade({ h }) {
  const r = rotuloDaHabilidade(h)
  if (!r.codigo) return <span>{r.principal}</span>
  return (
    <span title={r.completo}>
      <span
        style={{
          display: '-webkit-inline-box',
          WebkitLineClamp: 2,
          WebkitBoxOrient: 'vertical',
          overflow: 'hidden',
          verticalAlign: 'bottom',
        }}
      >
        {r.principal}
      </span>{' '}
      <span
        style={{
          fontSize: 'var(--a2l-text-sm)',
          color: 'var(--a2l-ink-500)',
          whiteSpace: 'nowrap',
        }}
      >
        · {r.codigo}
      </span>
    </span>
  )
}

export function Tabela({ cabecalho, linhas, legenda }) {
  return (
    <div className="a2l-table-wrap" style={{ position: 'relative' }}>
      <table className="a2l-table">
        {legenda && <caption style={soLeitor}>{legenda}</caption>}
        <thead>
          <tr>
            {cabecalho.map(c => (
              <th key={c} scope="col">
                {c}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {linhas.map(l => (
            <tr key={l.chave}>
              {l.celulas.map((c, i) => (
                <td key={i}>{c}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

const COR_DA_TENDENCIA = {
  subiu: 'var(--a2l-success)',
  caiu: 'var(--a2l-danger)',
  estavel: 'var(--a2l-ink-500)',
}

/**
 * Seta subiu/caiu/estável. A cor nunca é a única pista: há ícone, sinal e
 * número, e o leitor de tela ouve a frase inteira ("subiu 12 pontos desde a
 * semana anterior"). `sem-base` aparece só com `mostrarSemBase`, discreto.
 * @param {{ t: import('../../utils/evolucaoDoAluno').Tendencia | null, mostrarSemBase?: boolean }} props
 */
export function SetaDaTendencia({ t, mostrarSemBase = false }) {
  if (!t) return null
  if (t.direcao === 'sem-base') {
    if (!mostrarSemBase) return null
    return (
      <span style={{ fontSize: 'var(--a2l-text-xs)', color: 'var(--a2l-ink-500)' }}>{t.texto}</span>
    )
  }
  const Icone =
    t.direcao === 'subiu' ? LuTrendingUp : t.direcao === 'caiu' ? LuTrendingDown : LuMinus
  const curto =
    t.direcao === 'estavel' ? 'estável' : `${t.pontos > 0 ? '+' : '−'}${Math.abs(t.pontos)} pts`
  return (
    <span
      title={t.texto}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 4,
        fontSize: 'var(--a2l-text-sm)',
        fontWeight: 700,
        color: COR_DA_TENDENCIA[t.direcao],
        whiteSpace: 'nowrap',
      }}
    >
      <Icone size={16} aria-hidden="true" />
      <span aria-hidden="true">{curto}</span>
      <span style={soLeitor}>{t.texto}</span>
    </span>
  )
}

const COR_DA_FAIXA = {
  alto: 'var(--a2l-mint-600)',
  medio: 'var(--a2l-brand-500)',
  baixo: 'var(--a2l-sun-600)',
}

/**
 * Gráfico de colunas do acerto por semana (a mais antiga à esquerda). Cada
 * coluna tem o número escrito em cima; semana sem jogo aparece tracejada com
 * "sem jogo". Para o leitor de tela, a mesma informação vai numa tabela
 * escondida, que é a forma que ele navega bem.
 * @param {{ semanas: { desde: string | null, ate: string | null, acertos: number, tentativas: number }[] }} props
 */
export function GraficoSemanal({ semanas }) {
  const ALTURA = 140
  return (
    <figure style={{ margin: 0 }}>
      <div
        aria-hidden="true"
        style={{
          display: 'grid',
          gridTemplateColumns: `repeat(${semanas.length}, minmax(0, 1fr))`,
          gap: 8,
          alignItems: 'end',
        }}
      >
        {semanas.map((s, i) => {
          const p = percentual(s.acertos, s.tentativas)
          const faixa = faixaDoAcerto(p)
          const ultima = i === semanas.length - 1
          return (
            <div key={s.desde || i} style={{ display: 'grid', gap: 6, justifyItems: 'center' }}>
              <span
                style={{
                  fontSize: 'var(--a2l-text-sm)',
                  fontWeight: 700,
                  color: p === null ? 'var(--a2l-ink-400)' : 'var(--a2l-ink-800)',
                }}
              >
                {p === null ? '—' : `${p}%`}
              </span>
              <div
                style={{
                  width: '100%',
                  maxWidth: 44,
                  height: ALTURA,
                  display: 'flex',
                  alignItems: 'flex-end',
                  borderRadius: 'var(--a2l-radius-sm)',
                  background: 'var(--a2l-surface-2)',
                  outline: ultima ? '2px solid var(--a2l-brand-300)' : 'none',
                  outlineOffset: 2,
                }}
              >
                {p === null ? (
                  <div
                    style={{
                      width: '100%',
                      height: '100%',
                      border: '1.5px dashed var(--a2l-line)',
                      borderRadius: 'var(--a2l-radius-sm)',
                    }}
                  />
                ) : (
                  <div
                    style={{
                      width: '100%',
                      height: `${Math.max(p, 3)}%`,
                      background: COR_DA_FAIXA[faixa],
                      borderRadius: 'var(--a2l-radius-sm)',
                      transition: 'height var(--a2l-normal) var(--a2l-ease)',
                    }}
                  />
                )}
              </div>
              <span
                style={{
                  fontSize: 'var(--a2l-text-xs)',
                  color: ultima ? 'var(--a2l-ink-800)' : 'var(--a2l-ink-500)',
                  fontWeight: ultima ? 700 : 500,
                  textAlign: 'center',
                  lineHeight: 1.3,
                }}
              >
                {ultima ? 'esta semana' : inicioDaSemana(s.desde)}
                <br />
                <span style={{ color: 'var(--a2l-ink-500)', fontWeight: 500 }}>
                  {s.tentativas ? `${s.tentativas} tent.` : 'sem jogo'}
                </span>
              </span>
            </div>
          )
        })}
      </div>
      {/* O estilo vai na div: tabela ignora width e alargava a página no celular. */}
      <div style={soLeitor}>
        <table>
          <caption>Acerto por semana, da mais antiga para a mais recente</caption>
          <thead>
            <tr>
              <th scope="col">Semana</th>
              <th scope="col">Acertos</th>
            </tr>
          </thead>
          <tbody>
            {semanas.map((s, i) => (
              <tr key={s.desde || i}>
                <td>{rotuloDaSemana(s.desde, s.ate)}</td>
                <td>
                  {s.tentativas
                    ? `${s.acertos} de ${s.tentativas} (${percentual(s.acertos, s.tentativas)}%)`
                    : 'sem jogo'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <figcaption
        style={{
          display: 'flex',
          gap: 14,
          flexWrap: 'wrap',
          marginTop: 14,
          fontSize: 'var(--a2l-text-xs)',
          color: 'var(--a2l-ink-500)',
        }}
      >
        <Legenda cor={COR_DA_FAIXA.alto}>75% ou mais</Legenda>
        <Legenda cor={COR_DA_FAIXA.medio}>50% a 74%</Legenda>
        <Legenda cor={COR_DA_FAIXA.baixo}>abaixo de 50%</Legenda>
        <Legenda tracejada>sem jogo</Legenda>
      </figcaption>
    </figure>
  )
}

function Legenda({ cor, tracejada, children }) {
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
      <span
        aria-hidden="true"
        style={{
          width: 12,
          height: 12,
          borderRadius: 3,
          background: tracejada ? 'transparent' : cor,
          border: tracejada ? '1.5px dashed var(--a2l-line)' : 'none',
        }}
      />
      {children}
    </span>
  )
}

/**
 * Mini-barras de uma habilidade nas semanas da ficha. Decorativas para o
 * leitor de tela: o resumo em texto vai no `aria-label`.
 * @param {{ serie: ReturnType<typeof import('../../utils/evolucaoDoAluno').serieDaHabilidade> }} props
 */
export function MiniBarras({ serie }) {
  const comJogo = serie.filter(s => s.percentual !== null)
  const resumo = comJogo.length
    ? `Acerto por semana: ${serie
        .map(s => (s.percentual === null ? 'sem jogo' : `${s.percentual}%`))
        .join(', ')}`
    : 'Sem tentativas nestas semanas'
  return (
    <span
      role="img"
      aria-label={resumo}
      style={{ display: 'inline-flex', alignItems: 'flex-end', gap: 3, height: 28 }}
    >
      {serie.map((s, i) => (
        <span
          key={i}
          title={`${s.rotulo}: ${s.percentual === null ? 'sem jogo' : `${s.acertos} de ${s.tentativas} (${s.percentual}%)`}`}
          style={{
            width: 9,
            height: s.percentual === null ? 28 : `${Math.max(s.percentual, 8)}%`,
            borderRadius: 2,
            background: s.percentual === null ? 'transparent' : COR_DA_FAIXA[s.faixa],
            border: s.percentual === null ? '1px dashed var(--a2l-line)' : 'none',
            boxSizing: 'border-box',
          }}
        />
      ))}
    </span>
  )
}
