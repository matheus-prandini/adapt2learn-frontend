import React, { useEffect, useRef, useState } from 'react'
import { LuBot } from 'react-icons/lu'
import { gravarAjusteDaEscola, lerAjusteDaEscola } from '../../api/iaDosJogosApi'
import { lerJogosDaEscola } from '../../api/versaoDosJogosApi'
import {
  CAMPOS_DA_ESCOLA,
  ajusteDoFormulario,
  dicaDoCampo,
  formularioDe,
  mensagemDoErro,
} from '../../utils/iaDosJogos'
import { Alert, Button, CardHeader, Field, Loader } from '../../components/ui'

/**
 * "IA dos jogos" em Minha escola (front #188; ADR 0015 §8, adapt2learn#445):
 * a coordenação vê o que vale para a escola inteira ou para um jogo e só pode
 * apertar. Acima do teto o backend responde 422 com a lista, e a tela mostra.
 * Só aparece com o recurso `ia_nos_jogos` ligado (quem decide é MinhaEscola).
 */
export default function IaDosJogosDaEscola() {
  const [jogos, setJogos] = useState([])
  const [nivel, setNivel] = useState('')
  const [resposta, setResposta] = useState(null)
  const [form, setForm] = useState({})
  const [errosDosCampos, setErrosDosCampos] = useState({})
  const [erroDaLeitura, setErroDaLeitura] = useState(null)
  const [erro, setErro] = useState(null)
  const [aviso, setAviso] = useState(null)
  const [gravando, setGravando] = useState(false)
  const vivo = useRef(true)

  useEffect(() => {
    vivo.current = true
    return () => {
      vivo.current = false
    }
  }, [])

  // Os jogos da escola, para o ajuste por jogo. Sem eles, só a escola inteira.
  useEffect(() => {
    lerJogosDaEscola()
      .then(d => vivo.current && setJogos(d.jogos))
      .catch(() => {})
  }, [])

  const aplicar = r => {
    setResposta(r)
    setForm(formularioDe(r?.ajuste, CAMPOS_DA_ESCOLA))
    setErrosDosCampos({})
  }

  useEffect(() => {
    let atual = true
    setResposta(null)
    setErroDaLeitura(null)
    setErro(null)
    setAviso(null)
    lerAjusteDaEscola(nivel || null)
      .then(r => atual && aplicar(r))
      .catch(e => atual && setErroDaLeitura(e?.message || 'Não foi possível ler a IA dos jogos.'))
    return () => {
      atual = false
    }
  }, [nivel])

  const enviar = async ajuste => {
    setGravando(true)
    setErro(null)
    setAviso(null)
    try {
      const r = await gravarAjusteDaEscola(ajuste, nivel || null)
      if (!vivo.current) return
      aplicar(r)
      setAviso(
        Object.keys(ajuste).length
          ? 'Ajuste gravado. Vale na próxima fala.'
          : 'Ajuste apagado: vale o de cima.'
      )
    } catch (err) {
      if (vivo.current) setErro(mensagemDoErro(err, 'Não foi possível gravar.'))
    } finally {
      if (vivo.current) setGravando(false)
    }
  }

  const gravar = e => {
    e.preventDefault()
    const montado = ajusteDoFormulario(resposta?.ajuste, form)
    if (!montado.ok) {
      setErrosDosCampos(montado.erros)
      return
    }
    setErrosDosCampos({})
    enviar(montado.ajuste)
  }

  return (
    <>
      <CardHeader
        icon={<LuBot size={18} />}
        title="IA dos jogos"
        subtitle="Aperte os limites e o filtro da conversa com o personagem de IA. Acima do que a plataforma permite não grava."
      />
      <div style={{ maxWidth: 340, marginBottom: 16 }}>
        <Field label="Vale para">
          <select value={nivel} onChange={e => setNivel(e.target.value)}>
            <option value="">Toda a escola</option>
            {jogos.map(j => (
              <option key={j.gameId} value={j.gameId}>
                Só o jogo {j.nome}
              </option>
            ))}
          </select>
        </Field>
      </div>
      {erroDaLeitura ? (
        <Alert tone="error">{erroDaLeitura}</Alert>
      ) : !resposta ? (
        <Loader label="Carregando a IA dos jogos…" />
      ) : (
        <form onSubmit={gravar} noValidate>
          <div
            style={{
              display: 'grid',
              gap: 16,
              gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
            }}
          >
            {CAMPOS_DA_ESCOLA.map(c => (
              <Field
                key={c.caminho}
                label={c.rotulo}
                optional
                hint={dicaDoCampo(resposta, c.caminho)}
                error={errosDosCampos[c.caminho]}
                anunciarErro
              >
                <input
                  type="text"
                  inputMode={c.decimal ? 'decimal' : 'numeric'}
                  value={form[c.caminho] ?? ''}
                  onChange={ev => setForm(f => ({ ...f, [c.caminho]: ev.target.value }))}
                />
              </Field>
            ))}
          </div>
          {erro && (
            <Alert tone="error" style={{ marginTop: 16 }}>
              {erro}
            </Alert>
          )}
          {aviso && (
            <Alert tone="success" style={{ marginTop: 16 }}>
              {aviso}
            </Alert>
          )}
          <div style={{ display: 'flex', gap: 10, marginTop: 18, flexWrap: 'wrap' }}>
            <Button type="submit" loading={gravando} disabled={gravando}>
              Gravar ajuste
            </Button>
            <Button
              type="button"
              variant="secondary"
              disabled={gravando || Object.keys(resposta.ajuste ?? {}).length === 0}
              onClick={() => enviar({})}
            >
              Voltar ao padrão
            </Button>
          </div>
        </form>
      )}
    </>
  )
}
