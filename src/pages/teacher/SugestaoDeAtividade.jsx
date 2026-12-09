import React, { useEffect, useRef, useState } from 'react'
import { LuSparkles, LuRefreshCw, LuCheck } from 'react-icons/lu'
import { pedirSugestao } from '../../api/sugestaoDeAtividadeApi'
import {
  limiteAcabou,
  mensagemDaSugestao,
  podePedirOutras,
  textoDoLimite,
  textoParaCopiar,
} from '../../utils/sugestaoDeAtividade'
import { Alert, Badge, Button } from '../../components/ui'

// Sugestão de atividade por IA para uma habilidade em que alunos travaram
// (front #128, adapt2learn#349). O painel não diz se a escola tem estudo: o
// botão aparece sempre e o 409 do backend vira a mensagem. O painel monta um
// por turma e habilidade (key), então trocar de turma começa do zero.
export default function SugestaoDeAtividade({ turmaId, skill, alunos }) {
  const [sugestao, setSugestao] = useState(null)
  const [carregando, setCarregando] = useState(false)
  const [erro, setErro] = useState('')
  const [semMaisOutras, setSemMaisOutras] = useState(false)
  const [copiado, setCopiado] = useState(false)
  const vivo = useRef(true)

  useEffect(() => {
    vivo.current = true
    return () => {
      vivo.current = false
    }
  }, [])

  async function pedir(outrasIdeias) {
    setCarregando(true)
    setErro('')
    setCopiado(false)
    try {
      const nova = await pedirSugestao(turmaId, skill, { outrasIdeias })
      if (!vivo.current) return
      setSugestao(nova)
    } catch (e) {
      if (!vivo.current) return
      setErro(mensagemDaSugestao(e))
      if (limiteAcabou(e)) setSemMaisOutras(true)
    } finally {
      if (vivo.current) setCarregando(false)
    }
  }

  async function copiar() {
    try {
      await navigator.clipboard.writeText(textoParaCopiar(sugestao))
      if (vivo.current) setCopiado(true)
    } catch {
      if (vivo.current) setErro('Não foi possível copiar. Selecione o texto e copie à mão.')
    }
  }

  const titulo = `${skill} · ${alunos} ${alunos === 1 ? 'aluno travou' : 'alunos travaram'}`

  return (
    <section
      aria-label={`Sugestão de atividade para ${skill}`}
      style={{ borderTop: '1px solid var(--a2l-line-soft)', paddingTop: 12, marginTop: 12 }}
    >
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 12 }}>
        <strong>{titulo}</strong>
        {!sugestao && (
          <Button
            variant="soft"
            size="sm"
            icon={<LuSparkles size={16} />}
            loading={carregando}
            onClick={() => pedir(false)}
          >
            {carregando ? 'Gerando sugestão…' : 'Sugerir atividade'}
          </Button>
        )}
      </div>

      {erro && (
        <Alert tone="error" style={{ marginTop: 12 }}>
          {erro}
        </Alert>
      )}

      {sugestao && (
        <div style={{ marginTop: 12 }} aria-live="polite">
          <p style={{ margin: '0 0 8px' }}>
            <Badge tone="sun">{sugestao.rotulo}</Badge>
          </p>
          <ol style={{ margin: 0, paddingLeft: 20, display: 'grid', gap: 12 }}>
            {sugestao.ideias.map((ideia, i) => (
              <li key={`${i}-${ideia.titulo}`}>
                <strong>{ideia.titulo}</strong>
                {ideia.passos.length > 0 && (
                  <ol type="a" style={{ margin: '4px 0 0', paddingLeft: 20 }}>
                    {ideia.passos.map((p, j) => (
                      <li key={j}>{p}</li>
                    ))}
                  </ol>
                )}
                {ideia.material && (
                  <p style={{ margin: '4px 0 0' }}>
                    <em>Material:</em> {ideia.material}
                  </p>
                )}
              </li>
            ))}
          </ol>
          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              gap: 8,
              marginTop: 12,
            }}
          >
            <Button
              variant="secondary"
              size="sm"
              icon={copiado ? <LuCheck size={16} /> : null}
              onClick={copiar}
            >
              {copiado ? 'Copiado' : 'Copiar'}
            </Button>
            {podePedirOutras(sugestao) && !semMaisOutras && (
              <Button
                variant="ghost"
                size="sm"
                icon={<LuRefreshCw size={16} />}
                loading={carregando}
                onClick={() => pedir(true)}
              >
                {carregando ? 'Gerando sugestão…' : 'Outras ideias'}
              </Button>
            )}
          </div>
          <p
            style={{
              margin: '8px 0 0',
              fontSize: 'var(--a2l-text-sm)',
              color: 'var(--a2l-ink-600)',
            }}
          >
            {semMaisOutras ? textoDoLimite({ outrasIdeiasRestantes: 0 }) : textoDoLimite(sugestao)}
          </p>
        </div>
      )}
    </section>
  )
}
