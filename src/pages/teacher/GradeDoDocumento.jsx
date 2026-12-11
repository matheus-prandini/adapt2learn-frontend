import React, { useState, useSyncExternalStore } from 'react'
import { LuCircleDashed, LuTriangleAlert } from 'react-icons/lu'
import {
  ROTULO_DA_DIFICULDADE,
  acertoDaTurma,
  anoEComponente,
  rotuloDaCelula,
  textoDoBuraco,
} from '../../utils/exploracaoDoDocumento'
import { Badge } from '../../components/ui'

/**
 * A grade habilidade BNCC × dificuldade do documento (front #215,
 * adapt2learn#546). Só desenho: as regras estão em
 * utils/exploracaoDoDocumento.js, testadas sem DOM.
 *
 * Pontos de extensão para a mesa por IA (combinados com aquela thread):
 * - `acoesDaCelulaVazia(habilidade, dificuldade)`: o que vai dentro da célula
 *   vazia, além do texto do buraco (ex.: "gerar questões"). Sem a prop, só o
 *   buraco.
 * - `painelLateral`: fica na tela que usa a grade (ExplorarDocumento), numa
 *   coluna à direita que vira bloco abaixo no celular.
 *
 * @param {{
 *   exploracao: ReturnType<typeof import('../../api/questoesDoDocumentoApi').normalizarExploracao>,
 *   linhas: ReturnType<typeof import('../../api/questoesDoDocumentoApi').normalizarExploracao>['habilidades'],
 *   selecionada: { codigo: string, dificuldade: string } | null,
 *   onSelecionar: (sel: { codigo: string, dificuldade: string }) => void,
 *   acoesDaCelulaVazia?: (habilidade: any, dificuldade: string) => import('react').ReactNode,
 * }} props
 */
export default function GradeDoDocumento({
  exploracao,
  linhas,
  selecionada,
  onSelecionar,
  acoesDaCelulaVazia,
}) {
  const comTurma = exploracao.turma !== null
  const estreita = useTelaEstreita()
  if (estreita) {
    return (
      <ListaEstreita
        exploracao={exploracao}
        linhas={linhas}
        selecionada={selecionada}
        onSelecionar={onSelecionar}
        acoesDaCelulaVazia={acoesDaCelulaVazia}
      />
    )
  }
  return (
    <div className="a2l-table-wrap">
      <table className="a2l-table" style={{ minWidth: comTurma ? 860 : 680 }}>
        <caption
          style={{
            position: 'absolute',
            width: 1,
            height: 1,
            overflow: 'hidden',
            clip: 'rect(0,0,0,0)',
          }}
        >
          Questões do documento por habilidade da BNCC e dificuldade. Toque numa célula para ver as
          questões.
        </caption>
        <thead>
          <tr>
            <th scope="col" style={{ width: '38%' }}>
              Habilidade
            </th>
            {exploracao.dificuldades.map(d => (
              <th key={d} scope="col" style={{ textAlign: 'center' }}>
                {ROTULO_DA_DIFICULDADE[d]}
              </th>
            ))}
            {comTurma && <th scope="col">Turma {exploracao.turma.nome}</th>}
          </tr>
        </thead>
        <tbody>
          {linhas.map(h => (
            <tr
              key={h.codigo}
              style={h.total === 0 ? { background: 'var(--a2l-sun-50)' } : undefined}
            >
              <th
                scope="row"
                style={{
                  fontFamily: 'inherit',
                  fontSize: 'var(--a2l-text-sm)',
                  fontWeight: 400,
                  letterSpacing: 'normal',
                  textTransform: 'none',
                  whiteSpace: 'normal',
                  color: 'var(--a2l-ink-900)',
                  background: 'transparent',
                  verticalAlign: 'top',
                  minWidth: 240,
                }}
              >
                <Habilidade h={h} />
              </th>
              {exploracao.dificuldades.map(d => (
                <td key={d} style={{ textAlign: 'center', verticalAlign: 'top' }}>
                  <Celula
                    h={h}
                    dificuldade={d}
                    ativa={selecionada?.codigo === h.codigo && selecionada?.dificuldade === d}
                    onSelecionar={() => onSelecionar({ codigo: h.codigo, dificuldade: d })}
                    acoesDaCelulaVazia={acoesDaCelulaVazia}
                  />
                </td>
              ))}
              {comTurma && (
                <td style={{ verticalAlign: 'top' }}>
                  <AcertoDaTurma t={h.turma} />
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

const CONSULTA_ESTREITA = '(max-width: 720px)'

function assinarTela(avisar) {
  if (typeof window === 'undefined' || !window.matchMedia) return () => {}
  const mq = window.matchMedia(CONSULTA_ESTREITA)
  mq.addEventListener('change', avisar)
  return () => mq.removeEventListener('change', avisar)
}

function useTelaEstreita() {
  return useSyncExternalStore(
    assinarTela,
    () =>
      typeof window !== 'undefined' && window.matchMedia
        ? window.matchMedia(CONSULTA_ESTREITA).matches
        : false,
    () => false
  )
}

/**
 * No celular a tabela de 4 ou 5 colunas não cabe: cada habilidade vira um
 * bloco, com as três dificuldades lado a lado e o acerto da turma abaixo.
 * A ordem de leitura fica a mesma da tabela.
 */
function ListaEstreita({ exploracao, linhas, selecionada, onSelecionar, acoesDaCelulaVazia }) {
  const comTurma = exploracao.turma !== null
  return (
    <ul
      aria-label="Questões do documento por habilidade da BNCC e dificuldade"
      style={{ listStyle: 'none', margin: 0, padding: 0 }}
    >
      {linhas.map((h, i) => (
        <li
          key={h.codigo}
          style={{
            padding: 14,
            borderTop: i === 0 ? 0 : '1px solid var(--a2l-line)',
            background: h.total === 0 ? 'var(--a2l-sun-50)' : undefined,
            display: 'grid',
            gap: 12,
          }}
        >
          <Habilidade h={h} />
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: `repeat(${exploracao.dificuldades.length}, minmax(0, 1fr))`,
              gap: 8,
            }}
          >
            {exploracao.dificuldades.map(d => (
              <div key={d} style={{ display: 'grid', gap: 4, textAlign: 'center' }}>
                <span
                  style={{
                    fontSize: 'var(--a2l-text-xs)',
                    fontWeight: 700,
                    color: 'var(--a2l-ink-500)',
                  }}
                >
                  {ROTULO_DA_DIFICULDADE[d]}
                </span>
                <Celula
                  h={h}
                  dificuldade={d}
                  ativa={selecionada?.codigo === h.codigo && selecionada?.dificuldade === d}
                  onSelecionar={() => onSelecionar({ codigo: h.codigo, dificuldade: d })}
                  acoesDaCelulaVazia={acoesDaCelulaVazia}
                />
              </div>
            ))}
          </div>
          {comTurma && (
            <div style={{ display: 'grid', gap: 4 }}>
              <span
                style={{
                  fontSize: 'var(--a2l-text-xs)',
                  fontWeight: 700,
                  color: 'var(--a2l-ink-500)',
                }}
              >
                Turma {exploracao.turma.nome}
              </span>
              <AcertoDaTurma t={h.turma} />
            </div>
          )}
        </li>
      ))}
    </ul>
  )
}

function Habilidade({ h }) {
  const [aberta, setAberta] = useState(false)
  const longa = (h.descricao || '').length > 110
  return (
    <div style={{ display: 'grid', gap: 6 }}>
      <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
        <Badge tone="brand">{h.codigo}</Badge>
        <span style={{ fontSize: 'var(--a2l-text-xs)', color: 'var(--a2l-ink-500)' }}>
          {anoEComponente(h)}
        </span>
      </div>
      {h.descricao && (
        <div style={{ fontSize: 'var(--a2l-text-sm)', color: 'var(--a2l-ink-800)' }}>
          <span
            style={
              aberta || !longa
                ? undefined
                : {
                    display: '-webkit-box',
                    WebkitLineClamp: 2,
                    WebkitBoxOrient: 'vertical',
                    overflow: 'hidden',
                  }
            }
          >
            {h.descricao}
          </span>
          {longa && (
            <button
              type="button"
              className="a2l-linkbtn"
              onClick={() => setAberta(v => !v)}
              aria-expanded={aberta}
              style={{
                background: 'none',
                border: 0,
                padding: 0,
                marginTop: 2,
                color: 'var(--a2l-brand-600)',
                fontWeight: 600,
                cursor: 'pointer',
                fontSize: 'var(--a2l-text-xs)',
              }}
            >
              {aberta ? 'ver menos' : 'ver mais'}
            </button>
          )}
        </div>
      )}
      {h.conceitos.length > 0 && (
        <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
          <span className="a2l-hint" style={{ margin: 0 }}>
            Conceitos:
          </span>
          {h.conceitos.map(c => (
            <Badge key={c} tone="neutral">
              {c}
            </Badge>
          ))}
        </div>
      )}
      {h.total === 0 && (
        <span
          style={{
            display: 'inline-flex',
            gap: 6,
            alignItems: 'center',
            fontSize: 'var(--a2l-text-sm)',
            fontWeight: 600,
            color: 'var(--a2l-sun-700)',
          }}
        >
          <LuTriangleAlert size={14} aria-hidden="true" />O documento trabalha esta habilidade, mas
          ainda não há questão
        </span>
      )}
      {h.ajustadasPeloProfessor > 0 && (
        <span className="a2l-hint" style={{ margin: 0 }}>
          {h.ajustadasPeloProfessor === 1
            ? '1 questão está aqui pela sua classificação'
            : `${h.ajustadasPeloProfessor} questões estão aqui pela sua classificação`}
        </span>
      )}
    </div>
  )
}

function Celula({ h, dificuldade, ativa, onSelecionar, acoesDaCelulaVazia }) {
  const ids = h.celulas[dificuldade]
  if (ids.length === 0) {
    return (
      <div
        style={{
          display: 'grid',
          gap: 6,
          justifyItems: 'center',
          padding: '10px 6px',
          border: '1.5px dashed var(--a2l-line)',
          borderRadius: 'var(--a2l-radius-md)',
          color: 'var(--a2l-ink-500)',
          fontSize: 'var(--a2l-text-xs)',
          minHeight: 56,
        }}
      >
        <LuCircleDashed size={16} aria-hidden="true" />
        <span>{textoDoBuraco(dificuldade)}</span>
        {acoesDaCelulaVazia?.(h, dificuldade)}
      </div>
    )
  }
  return (
    <button
      type="button"
      onClick={onSelecionar}
      aria-pressed={ativa}
      aria-label={`${rotuloDaCelula(ids.length)} de ${h.codigo}, ${ROTULO_DA_DIFICULDADE[dificuldade].toLowerCase()}. Ver as questões`}
      style={{
        width: '100%',
        minHeight: 56,
        display: 'grid',
        justifyItems: 'center',
        alignContent: 'center',
        gap: 2,
        borderRadius: 'var(--a2l-radius-md)',
        border: `1.5px solid ${ativa ? 'var(--a2l-brand-500)' : 'var(--a2l-brand-200)'}`,
        background: ativa ? 'var(--a2l-brand-100)' : 'var(--a2l-brand-50)',
        color: 'var(--a2l-brand-700)',
        cursor: 'pointer',
        font: 'inherit',
      }}
    >
      <strong style={{ fontSize: 'var(--a2l-text-lg)', lineHeight: 1 }}>{ids.length}</strong>
      <span style={{ fontSize: 'var(--a2l-text-xs)' }}>
        {ids.length === 1 ? 'questão' : 'questões'}
      </span>
    </button>
  )
}

const COR = {
  alto: 'var(--a2l-mint-600)',
  medio: 'var(--a2l-brand-500)',
  baixo: 'var(--a2l-sun-600)',
}

function AcertoDaTurma({ t }) {
  const a = acertoDaTurma(t)
  if (a.percentual === null) {
    return (
      <span style={{ fontSize: 'var(--a2l-text-sm)', color: 'var(--a2l-ink-500)' }}>{a.texto}</span>
    )
  }
  return (
    <div style={{ display: 'grid', gap: 6, minWidth: 150 }}>
      <span style={{ fontSize: 'var(--a2l-text-sm)', color: 'var(--a2l-ink-800)' }}>{a.texto}</span>
      <div
        aria-hidden="true"
        style={{
          height: 8,
          borderRadius: 4,
          background: 'var(--a2l-surface-2)',
          overflow: 'hidden',
        }}
      >
        <div style={{ width: `${a.percentual}%`, height: '100%', background: COR[a.faixa] }} />
      </div>
      <span
        style={{ fontSize: 'var(--a2l-text-xs)', fontWeight: 700, color: 'var(--a2l-ink-700)' }}
      >
        {a.rotulo}
      </span>
    </div>
  )
}
