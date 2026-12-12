import React, { useEffect, useRef, useState } from 'react'
import { LuMessageCircleQuestion } from 'react-icons/lu'
import { lerCota, perguntarAoDocumento } from '../../api/iaDoProfessorApi'
import {
  mensagemDaIa,
  perguntaValida,
  recursoDesligado,
  textoDoSaldo,
} from '../../utils/iaDoProfessor'
import { Alert, Badge, Button, Card, CardHeader, Field } from '../../components/ui'

// Perguntar ao documento (front #217, backend #547): o professor pergunta e a
// IA responde só com o que está no documento, citando o trecho. A citação
// mostrada é o texto do próprio documento (o backend confere). A pergunta e a
// resposta não vão para console nem para analytics.
export default function PerguntarAoDocumento({ docId }) {
  const [pergunta, setPergunta] = useState('')
  const [resposta, setResposta] = useState(null)
  const [erro, setErro] = useState('')
  const [carregando, setCarregando] = useState(false)
  const [saldo, setSaldo] = useState(null)
  const [oculto, setOculto] = useState(false)
  const vivo = useRef(true)

  useEffect(() => {
    vivo.current = true
    lerCota()
      .then(c => {
        if (vivo.current) setSaldo(c)
      })
      .catch(e => {
        if (vivo.current && recursoDesligado(e)) setOculto(true)
      })
    return () => {
      vivo.current = false
    }
  }, [])

  async function enviar(ev) {
    ev.preventDefault()
    if (!perguntaValida(pergunta) || carregando) return
    setCarregando(true)
    setErro('')
    try {
      const r = await perguntarAoDocumento(docId, pergunta.trim())
      if (!vivo.current) return
      setResposta(r)
      if (r.restantesHoje !== null && r.cotaDiaria !== null) {
        setSaldo({ restantesHoje: r.restantesHoje, cotaDiaria: r.cotaDiaria })
      }
    } catch (e) {
      if (!vivo.current) return
      if (recursoDesligado(e)) setOculto(true)
      else setErro(mensagemDaIa(e, 'Não foi possível perguntar ao documento.'))
    } finally {
      if (vivo.current) setCarregando(false)
    }
  }

  if (oculto) return null
  const saldoTexto = saldo ? textoDoSaldo(saldo.restantesHoje, saldo.cotaDiaria) : ''

  return (
    <Card>
      <CardHeader
        icon={<LuMessageCircleQuestion size={18} />}
        title="Perguntar ao documento"
        subtitle="A resposta usa só o que está no documento e cita o trecho."
      />
      <form onSubmit={enviar} style={{ display: 'grid', gap: 8 }}>
        <Field label="Sua pergunta" hint={saldoTexto || undefined}>
          <textarea
            rows={3}
            maxLength={500}
            value={pergunta}
            onChange={e => setPergunta(e.target.value)}
            placeholder="Ex.: Como o documento explica frações equivalentes?"
          />
        </Field>
        <div>
          <Button type="submit" size="sm" loading={carregando} disabled={!perguntaValida(pergunta)}>
            {carregando ? 'Procurando no documento…' : 'Perguntar'}
          </Button>
        </div>
      </form>

      {erro && (
        <Alert tone="error" style={{ marginTop: 12 }}>
          {erro}
        </Alert>
      )}

      {resposta && (
        <div style={{ marginTop: 12 }} aria-live="polite">
          <p style={{ margin: '0 0 8px' }}>
            <Badge tone="sun">{resposta.rotulo}</Badge>
          </p>
          <p style={{ margin: 0, whiteSpace: 'pre-wrap' }}>{resposta.resposta}</p>
          {resposta.citacoes.length > 0 && (
            <div style={{ marginTop: 12 }}>
              <strong style={{ fontSize: 'var(--a2l-text-sm)' }}>No documento:</strong>
              {resposta.citacoes.map((c, i) => (
                <blockquote
                  key={`${c.inicio}-${i}`}
                  style={{
                    margin: '8px 0 0',
                    padding: '6px 10px',
                    borderLeft: '3px solid var(--a2l-line)',
                    color: 'var(--a2l-ink-700)',
                  }}
                >
                  {c.trecho}
                </blockquote>
              ))}
            </div>
          )}
        </div>
      )}
    </Card>
  )
}
