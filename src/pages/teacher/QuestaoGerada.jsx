import React, { useEffect, useId, useRef, useState } from 'react'
import { LuPencil, LuTrash2, LuTags, LuLock, LuCircleCheck, LuInfo } from 'react-icons/lu'
import { toast } from 'react-toastify'
import {
  corrigirQuestao,
  ajustarClassificacao,
  DIFICULDADES,
  NIVEIS_DE_BLOOM,
  rotuloDaDificuldade,
  rotuloDoBloom,
} from '../../api/questoesDoDocumentoApi'
import {
  corpoDaCorrecao,
  formulaLegivel,
  mensagemDoErro,
  mudou,
  primeiroCampoComErro,
  rascunhoDoExemplo,
  validarRascunho,
} from '../../utils/correcaoDaQuestao'
import { Alert, Badge, Button, Field } from '../../components/ui'
import { ehItemDaContagem } from '../../utils/contagemDeSilabas'

/**
 * Uma questão gerada do documento do professor, com "Corrigir" (front #212,
 * adapt2learn#537) e a classificação visível e ajustável (adapt2learn#539).
 * As regras (validação numérica, mensagens, fórmula legível) estão em
 * utils/correcaoDaQuestao.js, testadas sem DOM. Quem manda é o backend: o
 * 422 e o 409 aparecem no editor, sem perder o que o professor digitou.
 *
 * `comEstudo`: true quando a escola participa de um estudo. Aí a correção e o
 * ajuste ficam desligados com a explicação (o conteúdo que um braço vê não
 * muda). null = não se sabe; o botão fica ligado e o 409 explica.
 */
export default function QuestaoGerada({ docId, exemplo, comEstudo, onAtualizada, onExcluir }) {
  const [editando, setEditando] = useState(false)
  const [classificando, setClassificando] = useState(false)
  const formula = formulaLegivel(exemplo.math_formula)
  const correta = rascunhoDoExemplo(exemplo).correta

  return (
    <details className="a2l-details">
      <summary>
        <span style={{ display: 'inline-flex', gap: 8, alignItems: 'baseline', flexWrap: 'wrap' }}>
          <span>{exemplo.question}</span>
          {exemplo.editado && (
            <Badge tone="mint" icon={<LuCircleCheck size={12} aria-hidden="true" />}>
              Corrigida por você
            </Badge>
          )}
          {ehItemDaContagem(exemplo) && <Badge tone="sun">Contagem de sílabas</Badge>}
        </span>
      </summary>
      <div className="a2l-details__body">
        <Classificacao
          classificacao={exemplo.classificacao}
          comEstudo={comEstudo}
          onAjustar={() => setClassificando(true)}
        />

        {exemplo.math_reasoning && (
          <>
            <div className="a2l-eyebrow-sm">Raciocínio</div>
            <pre className="a2l-pre">{exemplo.math_reasoning}</pre>
          </>
        )}

        {formula && (
          <>
            <div className="a2l-eyebrow-sm">Fórmula</div>
            <pre className="a2l-pre">{formula}</pre>
          </>
        )}

        <div className="a2l-eyebrow-sm">Alternativas</div>
        <ul
          aria-label="Alternativas"
          style={{
            display: 'flex',
            gap: 6,
            flexWrap: 'wrap',
            margin: '8px 0 0',
            padding: 0,
            listStyle: 'none',
          }}
        >
          {exemplo.alternatives.map((alt, idx) => (
            <li key={idx}>
              <Badge
                tone={idx === correta ? 'success' : 'neutral'}
                icon={idx === correta ? <LuCircleCheck size={12} aria-hidden="true" /> : null}
              >
                {alt}
                {idx === correta && <span style={{ fontWeight: 500 }}> · correta</span>}
              </Badge>
            </li>
          ))}
        </ul>

        {comEstudo && (
          <p
            className="a2l-hint"
            style={{ marginTop: 14, display: 'flex', gap: 6, alignItems: 'center' }}
          >
            <LuLock size={14} aria-hidden="true" />
            Esta escola participa de um estudo: as questões não podem ser corrigidas agora.
          </p>
        )}

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 16 }}>
          <Button
            variant="soft"
            size="sm"
            icon={<LuPencil size={14} />}
            onClick={() => setEditando(true)}
            disabled={comEstudo === true}
          >
            Corrigir questão
          </Button>
          {onExcluir && (
            <Button
              variant="ghost"
              size="sm"
              icon={<LuTrash2 size={14} />}
              onClick={onExcluir}
              style={{ color: 'var(--a2l-danger)' }}
            >
              Excluir exemplo
            </Button>
          )}
        </div>
      </div>

      {editando && (
        <EditorDaQuestao
          docId={docId}
          exemplo={exemplo}
          onFechar={() => setEditando(false)}
          onSalva={atualizado => {
            setEditando(false)
            onAtualizada({ ...exemplo, ...atualizado, classificacao: exemplo.classificacao })
            toast.success('Questão corrigida.')
          }}
        />
      )}
      {classificando && exemplo.classificacao && (
        <EditorDaClassificacao
          docId={docId}
          questionId={exemplo.id}
          classificacao={exemplo.classificacao}
          onFechar={() => setClassificando(false)}
          onSalva={classificacao => {
            setClassificando(false)
            onAtualizada({ ...exemplo, classificacao })
            toast.success('Classificação ajustada.')
          }}
        />
      )}
    </details>
  )
}

/** Classificação em português; "a IA tinha dito" quando o professor ajustou. */
function Classificacao({ classificacao: c, comEstudo, onAjustar }) {
  if (c === undefined) return null
  if (!c) {
    return (
      <p className="a2l-hint" style={{ margin: '0 0 12px' }}>
        Sem classificação: esta questão veio do gerador simples.
      </p>
    )
  }
  const itens = [
    [
      'Habilidade',
      c.habilidade ? rotuloHabilidade(c.habilidade) : null,
      c.original.habilidade ? rotuloHabilidade(c.original.habilidade) : null,
    ],
    ['Conceito', c.conceito, c.original.conceito],
    [
      'Dificuldade',
      rotuloDaDificuldade(c.dificuldade),
      rotuloDaDificuldade(c.original.dificuldade),
    ],
    ['Nível de Bloom', rotuloDoBloom(c.bloom), rotuloDoBloom(c.original.bloom)],
  ]
  return (
    <div
      style={{
        border: '1px solid var(--a2l-line-soft)',
        background: 'var(--a2l-surface-2)',
        borderRadius: 'var(--a2l-radius-md)',
        padding: '12px 14px',
        margin: '0 0 14px',
      }}
    >
      <div
        style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 8 }}
      >
        <LuTags size={15} aria-hidden="true" style={{ color: 'var(--a2l-brand-600)' }} />
        <strong style={{ fontSize: 'var(--a2l-text-sm)' }}>Classificação</strong>
        {c.ajustadaPeloProfessor ? (
          <Badge tone="mint">Ajustada por você</Badge>
        ) : (
          <Badge tone="neutral">Feita pela IA</Badge>
        )}
        <span style={{ flex: 1 }} />
        <Button
          variant="ghost"
          size="sm"
          icon={comEstudo ? <LuLock size={14} /> : <LuPencil size={14} />}
          onClick={onAjustar}
          disabled={comEstudo === true}
          title={comEstudo ? 'Escola com estudo: a classificação só pode ser vista.' : undefined}
        >
          Ajustar
        </Button>
      </div>
      <dl
        style={{
          display: 'grid',
          gridTemplateColumns: 'max-content 1fr',
          gap: '6px 14px',
          margin: 0,
          fontSize: 'var(--a2l-text-sm)',
        }}
      >
        {itens.map(([rotulo, valor, original]) => (
          <React.Fragment key={rotulo}>
            <dt style={{ color: 'var(--a2l-ink-500)' }}>{rotulo}</dt>
            <dd style={{ margin: 0, color: 'var(--a2l-ink-800)' }}>
              {valor || <span style={{ color: 'var(--a2l-ink-400)' }}>não informado</span>}
              {c.ajustadaPeloProfessor && original !== valor && (
                <span style={{ color: 'var(--a2l-ink-500)' }}>
                  {' '}
                  (a IA tinha dito: {original || 'não informado'})
                </span>
              )}
            </dd>
          </React.Fragment>
        ))}
      </dl>
    </div>
  )
}

const rotuloHabilidade = h => (h.descricao ? `${h.codigo} · ${h.descricao}` : h.codigo)

/**
 * Diálogo modal grande: Esc e clique fora fecham só sem mudança pendente
 * (fechar sem querer não joga fora o que o professor digitou).
 */
function Dialogo({ titulo, descricao, children, onFechar, podeFecharSolto }) {
  const tituloId = useId()
  const descId = useId()
  useEffect(() => {
    const onKey = e => {
      if (e.key === 'Escape' && podeFecharSolto) onFechar()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [onFechar, podeFecharSolto])
  return (
    <div
      className="a2l-overlay"
      role="presentation"
      style={{ overflowY: 'auto', alignItems: 'start' }}
      onMouseDown={e => {
        if (e.target === e.currentTarget && podeFecharSolto) onFechar()
      }}
    >
      <div
        className="a2l-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby={tituloId}
        aria-describedby={descricao ? descId : undefined}
        style={{ maxWidth: 620, margin: '4vh auto' }}
      >
        <h2 id={tituloId} style={{ fontSize: 'var(--a2l-text-lg)' }}>
          {titulo}
        </h2>
        {descricao && (
          <p id={descId} style={{ color: 'var(--a2l-ink-500)', marginTop: 6, lineHeight: 1.55 }}>
            {descricao}
          </p>
        )}
        {children}
      </div>
    </div>
  )
}

const LETRAS = 'ABCDEFGH'

function EditorDaQuestao({ docId, exemplo, onFechar, onSalva }) {
  const [original] = useState(() => rascunhoDoExemplo(exemplo))
  const [r, setR] = useState(original)
  const [tentou, setTentou] = useState(false)
  const [salvando, setSalvando] = useState(false)
  const [erroApi, setErroApi] = useState('')
  const formRef = useRef(null)
  const grupoId = useId()
  const { ok, erros } = validarRascunho(r)
  const sujo = mudou(original, r)
  const mostrar = tentou ? erros : { alternativas: r.alternativas.map(() => null) }

  const salvar = async e => {
    e.preventDefault()
    setTentou(true)
    setErroApi('')
    if (!ok) {
      const campo = primeiroCampoComErro(erros)
      if (campo) formRef.current?.querySelector(`[data-campo="${campo}"]`)?.focus()
      return
    }
    setSalvando(true)
    try {
      const atualizado = await corrigirQuestao(docId, exemplo.id, corpoDaCorrecao(r))
      onSalva(atualizado)
    } catch (err) {
      setErroApi(mensagemDoErro(err))
    } finally {
      setSalvando(false)
    }
  }

  return (
    <Dialogo
      titulo="Corrigir questão"
      descricao="Ajuste o enunciado, as alternativas ou qual é a correta antes de a questão chegar aos alunos. A versão original fica guardada."
      onFechar={onFechar}
      podeFecharSolto={!sujo && !salvando}
    >
      <form
        ref={formRef}
        onSubmit={salvar}
        noValidate
        style={{ marginTop: 18, display: 'grid', gap: 16 }}
      >
        <Field label="Enunciado" required error={mostrar.enunciado} anunciarErro>
          <textarea
            data-campo="enunciado"
            rows={4}
            value={r.enunciado}
            onChange={e => setR({ ...r, enunciado: e.target.value })}
            autoFocus
          />
        </Field>

        <fieldset style={{ border: 0, padding: 0, margin: 0 }} aria-describedby={`${grupoId}-dica`}>
          <legend className="a2l-label" style={{ marginBottom: 4 }}>
            Alternativas{' '}
            <span className="a2l-label__req" aria-hidden="true">
              *
            </span>
          </legend>
          <p
            id={`${grupoId}-dica`}
            className="a2l-hint"
            style={{ margin: '0 0 10px', display: 'flex', gap: 6 }}
          >
            <LuInfo size={14} aria-hidden="true" style={{ flexShrink: 0, marginTop: 2 }} />
            Só números (ex.: 12, -3 ou 3,5): os jogos de hoje não mostram texto. Marque a correta à
            esquerda. O número de alternativas é o que o jogo desenha, por isso não muda.
          </p>
          <div style={{ display: 'grid', gap: 10 }}>
            {r.alternativas.map((alt, i) => {
              const erro = mostrar.alternativas[i]
              const ehCorreta = r.correta === i
              return (
                <div
                  key={i}
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'auto 1fr',
                    gap: 10,
                    alignItems: 'start',
                    padding: '8px 10px',
                    borderRadius: 'var(--a2l-radius-md)',
                    border: `1.5px solid ${ehCorreta ? 'var(--a2l-success-br)' : 'var(--a2l-line-soft)'}`,
                    background: ehCorreta ? 'var(--a2l-success-bg)' : 'transparent',
                  }}
                >
                  <label
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 8,
                      minHeight: 40,
                      cursor: 'pointer',
                      fontWeight: 700,
                    }}
                  >
                    <input
                      type="radio"
                      name={`${grupoId}-correta`}
                      data-campo={`correta-${i}`}
                      checked={ehCorreta}
                      onChange={() => setR({ ...r, correta: i })}
                      style={{ width: 18, height: 18 }}
                    />
                    <span aria-hidden="true">{LETRAS[i]}</span>
                    <span
                      style={{
                        position: 'absolute',
                        width: 1,
                        height: 1,
                        overflow: 'hidden',
                        clip: 'rect(0,0,0,0)',
                      }}
                    >
                      Alternativa {i + 1} é a correta
                    </span>
                  </label>
                  <div>
                    <input
                      data-campo={`alternativa-${i}`}
                      className={`a2l-input${erro ? ' a2l-input--invalid' : ''}`}
                      inputMode="decimal"
                      autoComplete="off"
                      aria-label={`Alternativa ${i + 1}`}
                      aria-invalid={erro ? true : undefined}
                      aria-describedby={erro ? `${grupoId}-erro-${i}` : undefined}
                      value={alt}
                      onChange={e => {
                        const alternativas = [...r.alternativas]
                        alternativas[i] = e.target.value
                        setR({ ...r, alternativas })
                      }}
                    />
                    {erro && (
                      <span
                        id={`${grupoId}-erro-${i}`}
                        className="a2l-field__error"
                        style={{
                          display: 'block',
                          marginTop: 4,
                          color: 'var(--a2l-danger)',
                          fontSize: 'var(--a2l-text-sm)',
                        }}
                      >
                        {erro}
                      </span>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
          {tentou && (erros.correta || erros.geral) && (
            <p
              role="alert"
              style={{
                color: 'var(--a2l-danger)',
                fontSize: 'var(--a2l-text-sm)',
                margin: '8px 0 0',
              }}
            >
              {erros.geral || erros.correta}
            </p>
          )}
        </fieldset>

        <Field
          label="Raciocínio"
          optional
          hint="A explicação da resposta, como a IA escreveu. Ajuste se a correta mudou."
        >
          <textarea
            rows={3}
            value={r.explicacao}
            onChange={e => setR({ ...r, explicacao: e.target.value })}
          />
        </Field>

        {erroApi && (
          <Alert tone="error" role="alert">
            {erroApi}
          </Alert>
        )}

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, flexWrap: 'wrap' }}>
          <Button variant="secondary" type="button" onClick={onFechar} disabled={salvando}>
            {sujo ? 'Descartar' : 'Cancelar'}
          </Button>
          <Button type="submit" loading={salvando} disabled={!sujo}>
            Salvar correção
          </Button>
        </div>
      </form>
    </Dialogo>
  )
}

function EditorDaClassificacao({ docId, questionId, classificacao: c, onFechar, onSalva }) {
  const [inicial] = useState(() => ({
    habilidade: c.habilidade?.codigo ?? '',
    conceito: c.conceito ?? '',
    dificuldade: c.dificuldade ?? '',
    bloom: c.bloom ?? '',
  }))
  const [v, setV] = useState(inicial)
  const [salvando, setSalvando] = useState(false)
  const [erroApi, setErroApi] = useState('')
  const sujo = JSON.stringify(v) !== JSON.stringify(inicial)
  const conceitoLongo = v.conceito.trim().length > 120

  const salvar = async e => {
    e.preventDefault()
    if (conceitoLongo) return
    setSalvando(true)
    setErroApi('')
    try {
      onSalva(
        await ajustarClassificacao(docId, questionId, {
          habilidade: v.habilidade || null,
          conceito: v.conceito || null,
          dificuldade: v.dificuldade || null,
          bloom: v.bloom || null,
        })
      )
    } catch (err) {
      setErroApi(
        err?.status === 409
          ? typeof err.detail === 'string' && /estudo/i.test(err.detail)
            ? 'Esta escola participa de um estudo: a classificação só pode ser vista.'
            : 'Esta questão não tem classificação da IA para ajustar.'
          : err?.status === 422 && typeof err.detail === 'string'
            ? err.detail
            : mensagemDoErro(err)
      )
    } finally {
      setSalvando(false)
    }
  }

  return (
    <Dialogo
      titulo="Ajustar classificação"
      descricao="O seu ajuste fica guardado ao lado do que a IA classificou, que não se perde. Por enquanto ele serve para você organizar o material: a escolha das questões para o aluno não muda."
      onFechar={onFechar}
      podeFecharSolto={!sujo && !salvando}
    >
      <form onSubmit={salvar} noValidate style={{ marginTop: 18, display: 'grid', gap: 16 }}>
        <Field
          label="Habilidade BNCC"
          optional
          hint="O código, como EF06MA07. Só vale código do catálogo da BNCC."
        >
          <input
            value={v.habilidade}
            onChange={e => setV({ ...v, habilidade: e.target.value.toUpperCase() })}
            autoComplete="off"
            autoFocus
            style={{ textTransform: 'uppercase' }}
          />
        </Field>
        <Field
          label="Conceito"
          optional
          error={conceitoLongo ? 'No máximo 120 caracteres.' : undefined}
          hint={`${v.conceito.trim().length}/120`}
        >
          <input
            value={v.conceito}
            onChange={e => setV({ ...v, conceito: e.target.value })}
            autoComplete="off"
          />
        </Field>
        <div
          style={{
            display: 'grid',
            gap: 16,
            gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
          }}
        >
          <Field label="Dificuldade" optional>
            <select
              value={v.dificuldade}
              onChange={e => setV({ ...v, dificuldade: e.target.value })}
            >
              <option value="">Não informada</option>
              {DIFICULDADES.map(([valor, rotulo]) => (
                <option key={valor} value={valor}>
                  {rotulo}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Nível de Bloom" optional>
            <select value={v.bloom} onChange={e => setV({ ...v, bloom: e.target.value })}>
              <option value="">Não informado</option>
              {NIVEIS_DE_BLOOM.map(([valor, rotulo]) => (
                <option key={valor} value={valor}>
                  {rotulo}
                </option>
              ))}
            </select>
          </Field>
        </div>
        {erroApi && <Alert tone="error">{erroApi}</Alert>}
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, flexWrap: 'wrap' }}>
          <Button variant="secondary" type="button" onClick={onFechar} disabled={salvando}>
            {sujo ? 'Descartar' : 'Cancelar'}
          </Button>
          <Button type="submit" loading={salvando} disabled={!sujo || conceitoLongo}>
            Salvar classificação
          </Button>
        </div>
      </form>
    </Dialogo>
  )
}
