import React, { useEffect, useRef, useState } from 'react'
import { gravarContagem, palavrasDaContagem } from '../../api/contagemDeSilabasApi'
import { alternarPalavra, leituraDaRecusa, resumoDaGravacao } from '../../utils/contagemDeSilabas'
import { Alert, Button, Card, Loader } from '../../components/ui'

// Contagem de sílabas (front #250, adapt2learn#640/#648). O professor marca
// palavras da tabela e grava itens "Quantas sílabas tem SAPATO?" no banco do
// documento. As alternativas são números e o gabarito vem da tabela, nunca da
// IA. Recurso desligado ou escola com estudo: `onOcultar` e o painel some.
export default function ContagemDeSilabas({ docId, onGravado, onOcultar, onFechar }) {
  const [lista, setLista] = useState(null) // { palavras, teto }
  const [marcadas, setMarcadas] = useState([])
  const [gravando, setGravando] = useState(false)
  const [erro, setErro] = useState('')
  const [recusadas, setRecusadas] = useState([])
  const [resumo, setResumo] = useState('')
  const vivo = useRef(true)

  useEffect(() => {
    vivo.current = true
    palavrasDaContagem()
      .then(r => {
        if (vivo.current) setLista(r)
      })
      .catch(e => {
        if (!vivo.current) return
        const leitura = leituraDaRecusa(e)
        if (leitura.tipo === 'esconder' || e?.status === 404) onOcultar()
        else setErro('Não foi possível carregar as palavras. Tente de novo.')
      })
    return () => {
      vivo.current = false
    }
  }, [onOcultar])

  async function gravar() {
    if (!marcadas.length || gravando) return
    setGravando(true)
    setErro('')
    setRecusadas([])
    setResumo('')
    try {
      const r = await gravarContagem(docId, marcadas)
      if (!vivo.current) return
      setResumo(resumoDaGravacao(r))
      setMarcadas([])
      onGravado()
    } catch (e) {
      if (!vivo.current) return
      const leitura = leituraDaRecusa(e)
      if (leitura.tipo === 'esconder') {
        onOcultar()
        return
      }
      setErro(leitura.mensagem)
      setRecusadas(leitura.recusadas)
    } finally {
      if (vivo.current) setGravando(false)
    }
  }

  return (
    <Card quiet style={{ marginBottom: 14 }}>
      <div className="a2l-stack" style={{ gap: 12 }}>
        <div>
          <div className="a2l-eyebrow-sm">Contagem de sílabas</div>
          <p className="a2l-hint" style={{ marginTop: 4 }}>
            Marque as palavras. Cada uma vira o item “Quantas sílabas tem …?”, com alternativas em
            número e a resposta tirada da tabela de sílabas.
          </p>
        </div>

        {!lista && !erro && <Loader label="Carregando palavras…" />}

        {lista && (
          <fieldset style={{ border: 'none', margin: 0, padding: 0 }}>
            <legend className="a2l-label">
              Palavras ({marcadas.length} de até {lista.teto})
            </legend>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 6 }}>
              {lista.palavras.map(p => {
                const marcada = marcadas.includes(p)
                return (
                  <label key={p} className="a2l-option">
                    <input
                      className="a2l-check"
                      type="checkbox"
                      checked={marcada}
                      disabled={!marcada && marcadas.length >= lista.teto}
                      onChange={() => setMarcadas(m => alternarPalavra(m, p, lista.teto))}
                    />
                    {p}
                  </label>
                )
              })}
            </div>
          </fieldset>
        )}

        {!!erro && (
          <Alert tone="error">
            {erro}
            {recusadas.length > 0 && (
              <>
                {' '}
                Recusadas: <strong>{recusadas.join(', ')}</strong>.
              </>
            )}
          </Alert>
        )}
        {!!resumo && <Alert tone="success">{resumo}</Alert>}

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <Button
            variant="soft"
            size="sm"
            onClick={gravar}
            disabled={!lista || !marcadas.length || gravando}
          >
            {gravando ? 'Gravando…' : 'Gravar no banco do documento'}
          </Button>
          <Button variant="ghost" size="sm" onClick={onFechar}>
            Fechar
          </Button>
        </div>
      </div>
    </Card>
  )
}
