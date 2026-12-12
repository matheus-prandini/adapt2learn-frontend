import React, { useEffect, useRef, useState } from 'react'
import { LuSparkles } from 'react-icons/lu'
import { gravarCotaDaEscola, lerCotaDaEscola } from '../../api/cotaDaIaDoProfessorApi'
import {
  ajusteDaEscola,
  campoDe,
  mensagemDaCota,
  pedidos,
  resumoDaEscola,
} from '../../utils/cotaDaIaDoProfessor'
import { Alert, Button, CardHeader, Field, Loader } from '../../components/ui'

/**
 * "IA do professor" em Minha escola (front #221; adapt2learn#554): a
 * coordenação vê o teto da plataforma e aperta a cota diária dos professores
 * da escola. Acima do teto o backend responde 422, e a tela mostra o motivo.
 * Só aparece com o recurso `ia_do_professor` ligado (quem decide é MinhaEscola).
 */
export default function CotaDaIaDoProfessor() {
  const [resposta, setResposta] = useState(null)
  const [texto, setTexto] = useState('')
  const [erroDoCampo, setErroDoCampo] = useState(null)
  const [erroDaLeitura, setErroDaLeitura] = useState(null)
  const [erro, setErro] = useState(null)
  const [aviso, setAviso] = useState(null)
  const [gravando, setGravando] = useState(false)
  const vivo = useRef(true)

  const aplicar = r => {
    setResposta(r)
    setTexto(campoDe(r?.ajuste?.cota_diaria))
    setErroDoCampo(null)
  }

  useEffect(() => {
    vivo.current = true
    lerCotaDaEscola()
      .then(r => vivo.current && aplicar(r))
      .catch(
        e =>
          vivo.current &&
          setErroDaLeitura(mensagemDaCota(e, 'Não foi possível ler a cota de IA da escola.'))
      )
    return () => {
      vivo.current = false
    }
  }, [])

  const enviar = async ajuste => {
    setGravando(true)
    setErro(null)
    setAviso(null)
    try {
      const r = await gravarCotaDaEscola(ajuste)
      if (!vivo.current) return
      aplicar(r)
      setAviso(
        Number.isInteger(ajuste.cota_diaria)
          ? `Cota gravada: até ${pedidos(ajuste.cota_diaria)} por professor por dia.`
          : 'Ajuste apagado: vale a cota da plataforma.'
      )
    } catch (err) {
      if (vivo.current) setErro(mensagemDaCota(err, 'Não foi possível gravar.'))
    } finally {
      if (vivo.current) setGravando(false)
    }
  }

  const gravar = e => {
    e.preventDefault()
    const montado = ajusteDaEscola(texto, resposta?.teto?.cota_diaria)
    if (!montado.ok) {
      setErroDoCampo(montado.erro)
      return
    }
    setErroDoCampo(null)
    enviar(montado.ajuste)
  }

  const temAjuste = Number.isInteger(resposta?.ajuste?.cota_diaria)

  return (
    <>
      <CardHeader
        icon={<LuSparkles size={18} />}
        title="IA do professor"
        subtitle="Quantos pedidos de IA cada professor da escola faz por dia. A escola só pode apertar o que a plataforma permite."
      />
      {erroDaLeitura ? (
        <Alert tone="error">{erroDaLeitura}</Alert>
      ) : !resposta ? (
        <Loader label="Carregando a cota de IA…" />
      ) : (
        <form onSubmit={gravar} noValidate>
          <p style={{ margin: '0 0 14px' }}>{resumoDaEscola(resposta)}</p>
          <div style={{ maxWidth: 320 }}>
            <Field
              label="Pedidos de IA por professor por dia"
              optional
              hint={`De 0 até ${pedidos(resposta.teto.cota_diaria)}. Vazio: vale a cota da plataforma. Em 0, a IA fica desligada para os professores.`}
              error={erroDoCampo}
              anunciarErro
            >
              <input
                type="text"
                inputMode="numeric"
                value={texto}
                onChange={ev => setTexto(ev.target.value)}
              />
            </Field>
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
              Gravar cota
            </Button>
            <Button
              type="button"
              variant="secondary"
              disabled={gravando || !temAjuste}
              onClick={() => enviar({})}
            >
              Voltar à da plataforma
            </Button>
          </div>
        </form>
      )}
    </>
  )
}
