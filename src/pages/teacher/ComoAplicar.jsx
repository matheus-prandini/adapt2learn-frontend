import React, { useEffect, useRef, useState } from 'react'
import { LuClipboardList, LuRefreshCw } from 'react-icons/lu'
import { comoAplicar } from '../../api/iaDoProfessorApi'
import { mensagemDaIa, recursoDesligado } from '../../utils/iaDoProfessor'
import { Alert, Badge, Button, Card, CardHeader } from '../../components/ui'

// Roteiro de "como aplicar" uma habilidade com a turma (front #217, backend
// #549): o professor escolhe a habilidade e a IA monta um roteiro de aula com
// o foco que os números da turma pedem. Escola com estudo recebe 409, e a
// mensagem do backend aparece.
export default function ComoAplicar({ turmaId, habilidades }) {
  const [habilidade, setHabilidade] = useState(habilidades[0] ?? '')
  const [roteiro, setRoteiro] = useState(null)
  const [erro, setErro] = useState('')
  const [carregando, setCarregando] = useState(false)
  const [oculto, setOculto] = useState(false)
  const vivo = useRef(true)

  useEffect(() => {
    vivo.current = true
    return () => {
      vivo.current = false
    }
  }, [])

  async function pedir(outrasIdeias) {
    if (!habilidade) return
    setCarregando(true)
    setErro('')
    try {
      const r = await comoAplicar(turmaId, habilidade, { outrasIdeias })
      if (vivo.current) setRoteiro(r)
    } catch (e) {
      if (!vivo.current) return
      if (recursoDesligado(e)) setOculto(true)
      else setErro(mensagemDaIa(e, 'Não foi possível montar o roteiro.'))
    } finally {
      if (vivo.current) setCarregando(false)
    }
  }

  if (oculto || habilidades.length === 0) return null

  return (
    <Card style={{ marginBottom: 20 }}>
      <CardHeader
        icon={<LuClipboardList size={18} />}
        title="Como aplicar com a turma"
        subtitle="Um roteiro de aula por IA para a habilidade escolhida, com o foco que a turma pede."
      />
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
        <select
          aria-label="Habilidade do roteiro"
          value={habilidade}
          onChange={e => {
            setHabilidade(e.target.value)
            setRoteiro(null)
          }}
          disabled={carregando}
        >
          {habilidades.map(h => (
            <option key={h} value={h}>
              {h}
            </option>
          ))}
        </select>
        <Button size="sm" variant="soft" loading={carregando} onClick={() => pedir(false)}>
          {carregando ? 'Montando roteiro…' : 'Montar roteiro'}
        </Button>
      </div>

      {erro && (
        <Alert tone="error" style={{ marginTop: 12 }}>
          {erro}
        </Alert>
      )}

      {roteiro && (
        <div style={{ marginTop: 12 }} aria-live="polite">
          <p style={{ margin: '0 0 8px' }}>
            <Badge tone="sun">{roteiro.rotulo}</Badge>
          </p>
          {roteiro.foco && (
            <p style={{ margin: '0 0 8px' }}>
              <strong>Foco:</strong> {roteiro.foco}
            </p>
          )}
          <ol style={{ margin: 0, paddingLeft: 20, display: 'grid', gap: 12 }}>
            {roteiro.blocos.map((b, i) => (
              <li key={`${i}-${b.titulo}`}>
                <strong>{b.titulo}</strong>
                {b.minutos !== null && <span> ({b.minutos} min)</span>}
                {b.passos.length > 0 && (
                  <ol type="a" style={{ margin: '4px 0 0', paddingLeft: 20 }}>
                    {b.passos.map((p, j) => (
                      <li key={j}>{p}</li>
                    ))}
                  </ol>
                )}
              </li>
            ))}
          </ol>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 12 }}>
            {roteiro.outrasIdeiasRestantes > 0 && (
              <Button
                size="sm"
                variant="ghost"
                icon={<LuRefreshCw size={16} />}
                loading={carregando}
                onClick={() => pedir(true)}
              >
                Outras ideias
              </Button>
            )}
            {roteiro.restantesHoje !== null && (
              <span style={{ color: 'var(--a2l-ink-500)', fontSize: 'var(--a2l-text-sm)' }}>
                {roteiro.restantesHoje} pedidos de IA restantes hoje
              </span>
            )}
          </div>
        </div>
      )}
    </Card>
  )
}
