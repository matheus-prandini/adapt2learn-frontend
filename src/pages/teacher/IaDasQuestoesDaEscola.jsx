import React, { useEffect, useRef, useState } from 'react'
import { LuBrainCircuit } from 'react-icons/lu'
import { gravarIaDaEscola, lerIaDaEscola } from '../../api/iaDasQuestoesApi'
import {
  AUTO,
  ETAPAS,
  avisoDaEtapa,
  corpoDaEscola,
  custoDoMes,
  custoEmPalavras,
  dolares,
  escolhasDe,
  etapasComEscolha,
  mensagemDaRecusa,
  problemasDaRecusa,
  textoDoAuto,
} from '../../utils/iaDasQuestoes'
import { Alert, Badge, Button, Card, CardHeader, ConfirmDialog } from '../../components/ui'

/**
 * "IA que cria as questões" em Minha escola (adapt2learn#849): a coordenação
 * deixa no automático ou escolhe, por etapa, entre as IAs que a plataforma
 * aprovou. Escola com estudo tem IA fixa, e em produção isto ainda está
 * desligado: nos dois casos o cartão não aparece. Por isso ele é dono do Card.
 */
export default function IaDasQuestoesDaEscola({ style }) {
  const [resposta, setResposta] = useState(null)
  const [escolhas, setEscolhas] = useState({})
  const [problemas, setProblemas] = useState({})
  const [erroDaLeitura, setErroDaLeitura] = useState(null)
  const [erro, setErro] = useState(null)
  const [gravado, setGravado] = useState(false)
  const [gravando, setGravando] = useState(false)
  const [confirmarCusto, setConfirmarCusto] = useState(false)
  const vivo = useRef(true)

  const aplicar = r => {
    setResposta(r)
    setEscolhas(escolhasDe(r))
    setProblemas({})
  }

  useEffect(() => {
    vivo.current = true
    lerIaDaEscola()
      .then(r => vivo.current && aplicar(r))
      .catch(e => {
        // 404: o backend deste ambiente ainda não tem a rota.
        if (vivo.current && e?.status !== 404) {
          setErroDaLeitura('Não foi possível ler a IA que cria as questões.')
        }
      })
    return () => {
      vivo.current = false
    }
  }, [])

  const etapas = etapasComEscolha(resposta)
  if (!erroDaLeitura && (!etapas.length || !resposta.pode_escolher)) return null

  const custo = custoDoMes(resposta, escolhas)

  const enviar = async () => {
    setConfirmarCusto(false)
    setGravando(true)
    setErro(null)
    setGravado(false)
    setProblemas({})
    try {
      const r = await gravarIaDaEscola(corpoDaEscola(escolhas))
      if (!vivo.current) return
      aplicar(r)
      setGravado(true)
    } catch (err) {
      if (!vivo.current) return
      setProblemas(problemasDaRecusa(err))
      setErro(mensagemDaRecusa(err, 'Não foi possível gravar. Tente de novo.'))
    } finally {
      if (vivo.current) setGravando(false)
    }
  }

  const gravar = e => {
    e.preventDefault()
    if (custo?.acima) setConfirmarCusto(true)
    else enviar()
  }

  const escolher = (etapa, modelo) => {
    setGravado(false)
    setEscolhas(antes => ({ ...antes, [etapa]: modelo }))
  }

  return (
    <Card style={style}>
      <CardHeader
        icon={<LuBrainCircuit size={18} />}
        title="IA que cria as questões"
        subtitle="No automático, a plataforma escolhe a IA de cada etapa. A escola também pode escolher outra da lista aprovada."
      />
      {erroDaLeitura ? (
        <Alert tone="error">{erroDaLeitura}</Alert>
      ) : (
        <form onSubmit={gravar} noValidate>
          <div className="a2l-stack" style={{ gap: 24 }}>
            {etapas.map(e => (
              <Etapa
                key={e.etapa}
                etapa={e}
                escolhida={escolhas[e.etapa] || ''}
                problema={problemas[e.etapa]}
                onEscolher={modelo => escolher(e.etapa, modelo)}
              />
            ))}
          </div>
          <p style={{ margin: '20px 0 0' }}>
            {custo ? (
              <>
                Gasto estimado com IA no mês: <strong>{dolares(custo.total)}</strong>
                {custo.orcamento !== null && ` de ${dolares(custo.orcamento)} do orçamento`}. A
                conta usa os últimos 30 dias da escola.
              </>
            ) : (
              'A estimativa de gasto aparece depois que a escola criar as primeiras questões.'
            )}
          </p>
          {custo?.acima && (
            <Alert tone="warning" style={{ marginTop: 12 }}>
              Com estas escolhas, o gasto estimado passa do orçamento da escola.
            </Alert>
          )}
          {erro && (
            <Alert tone="error" style={{ marginTop: 12 }}>
              {erro}
            </Alert>
          )}
          {gravado && (
            <Alert tone="success" style={{ marginTop: 12 }}>
              Escolha gravada. Vale para as próximas questões criadas.
            </Alert>
          )}
          <div style={{ marginTop: 18 }}>
            <Button type="submit" loading={gravando} disabled={gravando}>
              Gravar escolha
            </Button>
          </div>
        </form>
      )}
      <ConfirmDialog
        open={confirmarCusto}
        title="Gravar acima do orçamento?"
        message={
          custo
            ? `O gasto estimado é ${dolares(custo.total)} por mês, e o orçamento da escola é ${dolares(custo.orcamento)}.`
            : ''
        }
        confirmLabel="Gravar assim mesmo"
        busy={gravando}
        onConfirm={enviar}
        onCancel={() => setConfirmarCusto(false)}
      />
    </Card>
  )
}

function Etapa({ etapa, escolhida, problema, onEscolher }) {
  const sobre = ETAPAS.find(e => e.id === etapa.etapa)
  const aviso = avisoDaEtapa(etapa)
  const opcoes = [
    {
      modelo: '',
      rotulo: AUTO,
      texto: textoDoAuto(etapa),
      estimativa: etapa.auto_estimativa_usd_mes,
    },
    ...etapa.opcoes.map(o => ({
      ...o,
      estimativa: o.estimativa_usd_mes,
      detalhe: [`Qualidade nos testes: ${Math.round(o.nota)} de 100`, custoEmPalavras(o.custo)]
        .filter(Boolean)
        .join(' · '),
    })),
  ]
  return (
    <fieldset style={{ border: 0, margin: 0, padding: 0, minWidth: 0 }}>
      <legend style={{ fontWeight: 700, color: 'var(--a2l-ink-900)', padding: 0 }}>
        {sobre?.nome ?? etapa.etapa}
      </legend>
      <p className="a2l-hint" style={{ margin: '2px 0 10px' }}>
        {sobre?.explicacao}
        {!etapa.em_uso && ' Esta etapa ainda não está funcionando: a escolha fica guardada.'}
      </p>
      {aviso && (
        <Alert tone="warning" style={{ marginBottom: 10 }}>
          {aviso}
        </Alert>
      )}
      <div className="a2l-stack" style={{ gap: 8 }}>
        {opcoes.map(o => (
          <label
            key={o.modelo || 'auto'}
            className="a2l-option"
            style={{ alignItems: 'flex-start' }}
          >
            <input
              type="radio"
              className="a2l-check"
              style={{ marginTop: 2 }}
              name={`ia-${etapa.etapa}`}
              value={o.modelo}
              checked={escolhida === o.modelo}
              onChange={() => onEscolher(o.modelo)}
            />
            <span style={{ flex: 1, minWidth: 0 }}>
              <strong>{o.rotulo}</strong> {!o.modelo && <Badge tone="brand">Recomendado</Badge>}
              {o.texto && <span style={{ display: 'block' }}>{o.texto}</span>}
              {o.detalhe && (
                <span className="a2l-hint" style={{ display: 'block' }}>
                  {o.detalhe}
                </span>
              )}
            </span>
            {dolares(o.estimativa) && (
              <span className="a2l-hint" style={{ whiteSpace: 'nowrap' }}>
                {dolares(o.estimativa)}/mês
              </span>
            )}
          </label>
        ))}
      </div>
      {problema && (
        <span className="a2l-hint a2l-hint--error" role="alert">
          {problema}
        </span>
      )}
    </fieldset>
  )
}
