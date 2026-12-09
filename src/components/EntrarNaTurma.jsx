import React, { useEffect, useRef, useState } from 'react'
import { LuKeyRound } from 'react-icons/lu'
import { entrarNaTurma } from '../api/entradaNaTurmaApi'
import { codigoCompleto, limparCodigo, mensagemDaEntrada } from '../utils/entradaNaTurma'
import { Alert, Button, Card } from './ui'

/**
 * Cartão do aluno para entrar na turma com o código que o professor mostra
 * (front #34, adapt2learn#122). Campo numérico (teclado de números no celular)
 * e frases curtas: é a restrição do público do aluno. As regras estão em
 * utils/entradaNaTurma.js.
 *
 * `explicacao` é uma linha abaixo do título (o aluno sem escola em /jogos, #136);
 * `focarAoAbrir` põe o foco no campo quando o cartão aparece.
 *
 * @param {{ aoEntrar?: () => void, explicacao?: string, focarAoAbrir?: boolean }} props
 */
export default function EntrarNaTurma({ aoEntrar, explicacao = '', focarAoAbrir = false }) {
  const campo = useRef(/** @type {HTMLInputElement | null} */ (null))
  useEffect(() => {
    if (focarAoAbrir) campo.current?.focus()
  }, [focarAoAbrir])
  const [codigo, setCodigo] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [erro, setErro] = useState('')
  const [turma, setTurma] = useState(null)

  async function enviar(e) {
    e.preventDefault()
    if (!codigoCompleto(codigo) || enviando) return
    setEnviando(true)
    setErro('')
    try {
      const r = await entrarNaTurma(codigo)
      setTurma(r)
      setCodigo('')
      aoEntrar?.()
    } catch (err) {
      setErro(mensagemDaEntrada(err))
    } finally {
      setEnviando(false)
    }
  }

  return (
    <Card className="a2l-anim-in a2l-delay-2" style={{ marginBottom: 20 }}>
      <form onSubmit={enviar}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 12,
            marginBottom: explicacao ? 6 : 12,
          }}
        >
          <span className="a2l-icon-chip a2l-icon-chip--brand" aria-hidden="true">
            <LuKeyRound size={20} />
          </span>
          <h2 style={{ fontSize: 'var(--a2l-text-lg)' }}>
            <label htmlFor="codigo-da-turma">Código da turma</label>
          </h2>
        </div>
        {explicacao && (
          <p
            id="codigo-da-turma-explicacao"
            style={{
              marginBottom: 12,
              fontSize: 'var(--a2l-text-base)',
              color: 'var(--a2l-ink-700)',
            }}
          >
            {explicacao}
          </p>
        )}
        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'center' }}>
          <input
            ref={campo}
            id="codigo-da-turma"
            className="a2l-input"
            inputMode="numeric"
            pattern="[0-9 ]*"
            autoComplete="off"
            maxLength={9}
            placeholder="000 000"
            aria-describedby={
              [explicacao && 'codigo-da-turma-explicacao', erro && 'codigo-da-turma-erro']
                .filter(Boolean)
                .join(' ') || undefined
            }
            aria-invalid={erro ? true : undefined}
            value={codigo}
            onChange={e => {
              setCodigo(limparCodigo(e.target.value))
              setErro('')
            }}
            style={{
              flex: '1 1 160px',
              maxWidth: 220,
              fontSize: 'var(--a2l-text-xl)',
              fontFamily: 'var(--a2l-font-mono)',
              letterSpacing: '0.2em',
              textAlign: 'center',
            }}
          />
          <Button type="submit" size="lg" loading={enviando} disabled={!codigoCompleto(codigo)}>
            Entrar
          </Button>
        </div>
        {erro && (
          <p
            id="codigo-da-turma-erro"
            role="alert"
            className="a2l-hint a2l-hint--error"
            style={{ marginTop: 10, fontSize: 'var(--a2l-text-base)' }}
          >
            {erro}
          </p>
        )}
        {turma && (
          <Alert tone="success" style={{ marginTop: 12 }}>
            {turma.nome
              ? `Pronto! Você está na turma ${turma.nome}.`
              : 'Pronto! Você entrou na turma.'}
          </Alert>
        )}
      </form>
    </Card>
  )
}
