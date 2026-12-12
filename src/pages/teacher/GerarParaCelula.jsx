import React, { useEffect, useRef, useState } from 'react'
import { LuSparkles } from 'react-icons/lu'
import { andamentoDaGeracao, gerarParaCelula } from '../../api/iaDoProfessorApi'
import {
  DIFICULDADES,
  INTERVALO_MS,
  deveParar,
  mensagemDaIa,
  resumoDaGeracao,
} from '../../utils/iaDoProfessor'
import { Button } from '../../components/ui'

// "Gerar questões" numa célula vazia da grade (front #217, backend #548). A
// geração roda no backend; a célula acompanha até o fim, com guarda de
// cancelamento (sair da tela para o setTimeout). Só entra questão da
// habilidade e da dificuldade da célula, com alternativa numérica; o resto o
// backend descarta e conta.
export default function GerarParaCelula({ docId, habilidade, dificuldade, onConcluida }) {
  const [quantidade, setQuantidade] = useState(3)
  const [geracao, setGeracao] = useState(null)
  const [erro, setErro] = useState('')
  const [enviando, setEnviando] = useState(false)
  const vivo = useRef(true)
  const timer = useRef(null)

  useEffect(() => {
    vivo.current = true
    return () => {
      vivo.current = false
      clearTimeout(timer.current)
    }
  }, [])

  function acompanhar(execucaoId, consultas) {
    timer.current = setTimeout(async () => {
      if (!vivo.current) return
      try {
        const g = await andamentoDaGeracao(docId, execucaoId)
        if (!vivo.current) return
        setGeracao(g)
        if (deveParar(g, consultas + 1)) {
          if (g.status === 'concluida' || g.status === 'falhou' || g.status === 'interrompida') {
            onConcluida?.(g, resumoDaGeracao(g))
          }
          return
        }
        acompanhar(execucaoId, consultas + 1)
      } catch (e) {
        if (vivo.current) setErro(mensagemDaIa(e, 'Não foi possível ver o andamento.'))
      }
    }, INTERVALO_MS)
  }

  async function gerar() {
    setEnviando(true)
    setErro('')
    try {
      const g = await gerarParaCelula(docId, { habilidade, dificuldade, quantidade })
      if (!vivo.current) return
      setGeracao(g)
      if (deveParar(g, 0)) onConcluida?.(g, resumoDaGeracao(g))
      else acompanhar(g.execucaoId, 0)
    } catch (e) {
      if (vivo.current) setErro(mensagemDaIa(e, 'Não foi possível pedir as questões.'))
    } finally {
      if (vivo.current) setEnviando(false)
    }
  }

  if (geracao) {
    return (
      <span role="status" style={{ textAlign: 'center' }}>
        {resumoDaGeracao(geracao)}
      </span>
    )
  }

  const rotulo = `Quantas questões gerar para ${habilidade}, ${DIFICULDADES[dificuldade] ?? dificuldade}`
  return (
    <span style={{ display: 'grid', gap: 4, justifyItems: 'center' }}>
      <span style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
        <select
          aria-label={rotulo}
          value={quantidade}
          onChange={e => setQuantidade(Number(e.target.value))}
          disabled={enviando}
        >
          {[1, 2, 3, 4, 5].map(n => (
            <option key={n} value={n}>
              {n}
            </option>
          ))}
        </select>
        <Button
          size="sm"
          variant="soft"
          icon={<LuSparkles size={14} />}
          loading={enviando}
          onClick={gerar}
          aria-label={`Gerar ${quantidade} com IA para ${habilidade}, ${DIFICULDADES[dificuldade] ?? dificuldade}`}
        >
          Gerar
        </Button>
      </span>
      {erro && (
        <span role="alert" style={{ color: 'var(--a2l-danger-600, #b42318)', textAlign: 'center' }}>
          {erro}
        </span>
      )}
    </span>
  )
}
