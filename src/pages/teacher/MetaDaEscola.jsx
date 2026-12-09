import React, { useEffect, useState } from 'react'
import { LuTarget } from 'react-icons/lu'
import { gravarMetaDaEscola, lerMetaDaEscola } from '../../api/metaDaEscolaApi'
import { lerCampoDeMinutos } from '../../utils/metaDaEscola'
import { Alert, Button, Card, CardHeader, Field } from '../../components/ui'

/**
 * Meta semanal da escola (#151), gravada pela coordenação. Saiu de Minha
 * turma para Minha escola (front #145): a meta é da escola, não de uma turma.
 */
export default function MetaDaEscola({ aoGravar = () => {} }) {
  const [atual, setAtual] = useState(undefined)
  const [campo, setCampo] = useState('')
  const [erro, setErro] = useState(null)
  const [aviso, setAviso] = useState(null)
  const [gravando, setGravando] = useState(false)

  useEffect(() => {
    let vivo = true
    lerMetaDaEscola()
      .then(m => {
        if (!vivo) return
        setAtual(m)
        setCampo(m === null ? '' : String(m))
      })
      .catch(err => {
        if (vivo) setErro(err?.message || 'Não foi possível ler a meta.')
      })
    return () => {
      vivo = false
    }
  }, [])

  const gravar = async e => {
    e.preventDefault()
    setAviso(null)
    const lido = lerCampoDeMinutos(campo)
    if (!lido.ok) {
      setErro(lido.erro)
      return
    }
    setErro(null)
    setGravando(true)
    try {
      const m = await gravarMetaDaEscola(lido.minutos)
      setAtual(m)
      setCampo(m === null ? '' : String(m))
      setAviso(m === null ? 'Meta desligada.' : `Meta gravada: ${m} minutos por semana.`)
      aoGravar()
    } catch (err) {
      setErro(err?.message || 'Não foi possível gravar a meta.')
    } finally {
      setGravando(false)
    }
  }

  return (
    <Card style={{ marginBottom: 20 }}>
      <CardHeader
        icon={<LuTarget size={18} />}
        title="Meta semanal da escola"
        subtitle={
          atual === undefined
            ? 'Carregando…'
            : atual === null
              ? 'Desligada. Os alunos não veem meta nenhuma.'
              : `Ligada: ${atual} minutos de prática por aluno, por semana.`
        }
      />
      <form
        onSubmit={gravar}
        style={{ display: 'flex', gap: 12, alignItems: 'flex-end', flexWrap: 'wrap' }}
      >
        <Field
          label="Minutos por semana"
          hint="Deixe vazio para desligar. Cada aluno vê só o próprio progresso, sem ranking."
          error={erro}
          style={{ maxWidth: 280 }}
        >
          <input
            type="text"
            inputMode="numeric"
            value={campo}
            onChange={e => setCampo(e.target.value)}
            disabled={atual === undefined || gravando}
          />
        </Field>
        <Button type="submit" variant="primary" disabled={atual === undefined || gravando}>
          {gravando ? 'Gravando…' : 'Gravar'}
        </Button>
      </form>
      {aviso && (
        <Alert tone="success" style={{ marginTop: 12 }}>
          {aviso}
        </Alert>
      )}
    </Card>
  )
}
