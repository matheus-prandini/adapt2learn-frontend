import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useParams } from 'react-router'
import { LuCheck, LuChevronLeft, LuChevronRight, LuGitBranch, LuPlus, LuX } from 'react-icons/lu'
import { useProfile } from '../../auth/ProfileContext'
import LinkInterno from '../../components/LinkInterno'
import { recursoLigado } from '../../utils/recursos'
import {
  acrescentarFaltante,
  fecharLoteDeRevisao,
  lerLoteDeRevisao,
  removerFaltante,
  responderPar,
} from '../../api/grafoBnccRevisaoApi'
import {
  DECISOES,
  GRAFO,
  MOTIVO_MAX,
  ROTULO_DA_DECISAO,
  buscarPorAno,
  corpoDaResposta,
  marcarExibicao,
  mensagemDoErroDoFechamento,
  pararNaDecisao,
  decisaoDaTecla,
  filtrarPares,
  TEXTOS_DO_GRAFO,
  desenhoDoGrafo,
  ligacoesAceitas,
  ligacoesQueTocam,
  mensagemDoErroDaResposta,
  mensagemDoErroDeFaltante,
  mensagemDoErroDoLote,
  motivoParaEnviar,
  motivoSugerido,
  progresso,
  proximoDepoisDeResponder,
  proximoSemResposta,
  resumoDaRevisao,
  rotuloCurto,
  teclaVale,
  validarFaltante,
  vizinhoNoFiltro,
} from '../../utils/revisaoDoGrafo'
import {
  Alert,
  AppShell,
  Badge,
  Button,
  Card,
  ConfirmDialog,
  Field,
  Loader,
  PageHead,
  Progress,
  SegmentedControl,
} from '../../components/ui'

/**
 * Revisão do grafo BNCC (front #248; adapt2learn#645). O professor revisor
 * responde, um par por vez, se a habilidade A é pré-requisito direto de B.
 *
 * Cegamento: a tela mostra só o que a rota devolve ao revisor (habilidades,
 * pares na ordem dele, as próprias respostas e as próprias ligações
 * acrescentadas). Nada de quem propôs o par, se é de controle, nem resposta ou
 * contagem de outra pessoa; o grafo desenha só o que ele mesmo aceitou.
 * Lazy, só para a equipe; a API recusa quem não é revisor (403).
 */

const LARGURA_DO_GRAFO = '(min-width: 820px)'

const ITENS_DO_FILTRO = [
  { id: 'todas', label: 'Todas' },
  { id: 'faltam', label: 'Faltam' },
  { id: 'talvez', label: 'Talvez' },
]

function useMidia(consulta) {
  const ler = () =>
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia(consulta).matches
      : true
  const [casa, setCasa] = useState(ler)
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return undefined
    const m = window.matchMedia(consulta)
    const mudou = () => setCasa(m.matches)
    m.addEventListener('change', mudou)
    mudou()
    return () => m.removeEventListener('change', mudou)
  }, [consulta])
  return casa
}

// Só para leitor de tela (o kit não tem classe para isso).
const ESCONDIDO = {
  position: 'absolute',
  width: 1,
  height: 1,
  overflow: 'hidden',
  clip: 'rect(0 0 0 0)',
  whiteSpace: 'nowrap',
}

const anoDe = ano => `${ano}º ano`

export default function RevisaoDoGrafo() {
  const { lote } = useParams()
  const [dados, setDados] = useState(null)
  const [respostas, setRespostas] = useState({})
  const [faltantes, setFaltantes] = useState([])
  const [parAtual, setParAtual] = useState(null)
  const [filtro, setFiltro] = useState('todas')
  const [motivo, setMotivo] = useState('')
  const [gravando, setGravando] = useState(false)
  const [erroGravar, setErroGravar] = useState('')
  const [aviso, setAviso] = useState('')
  const [concluida, setConcluida] = useState(false)
  const [fechadoEm, setFechadoEm] = useState(null)
  const relogio = useRef({})
  const { profile } = useProfile()
  const [erro, setErro] = useState(null)
  const [tentativa, setTentativa] = useState(0)
  const largo = useMidia(LARGURA_DO_GRAFO)

  useEffect(() => {
    let cancelado = false
    setErro(null)
    lerLoteDeRevisao(lote)
      .then(d => {
        if (cancelado) return
        const r = d.respostas || {}
        setDados(d)
        setRespostas(r)
        setFaltantes(d.faltantes || [])
        const k = proximoSemResposta(d.pares, r)
        setParAtual(k === null ? (d.pares[0]?.par_id ?? null) : d.pares[k].par_id)
        setFechadoEm(d.fechado_em ?? null)
        setConcluida(Boolean(d.fechado_em) || (k === null && d.pares.length > 0))
      })
      .catch(e => {
        if (!cancelado) setErro(e)
      })
    return () => {
      cancelado = true
    }
  }, [lote, tentativa])

  const habilidades = useMemo(() => dados?.habilidades ?? [], [dados])
  const pares = useMemo(() => dados?.pares ?? [], [dados])
  const porCodigo = useMemo(
    () => Object.fromEntries(habilidades.map(h => [h.codigo, h])),
    [habilidades]
  )
  const par = pares.find(p => p.par_id === parAtual) ?? null
  const respostaAtual = par ? respostas[par.par_id] : null

  // O relógio do tempo_ms começa na primeira vez que o par aparece.
  useEffect(() => {
    if (parAtual && !concluida && !fechadoEm) {
      relogio.current = marcarExibicao(relogio.current, parAtual, performance.now())
    }
  }, [parAtual, concluida, fechadoEm])

  // O motivo do campo acompanha o par: o que o revisor já gravou, ou vazio.
  useEffect(() => {
    setMotivo(parAtual ? (respostas[parAtual]?.motivo ?? '') : '')
    setErroGravar('')
    // Só ao trocar de par; a resposta gravada não deve apagar o que se digita.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [parAtual])

  const responder = useCallback(
    async decisao => {
      if (!par || gravando || fechadoEm) return
      setGravando(true)
      setErroGravar('')
      const parada = pararNaDecisao(relogio.current, par.par_id, performance.now())
      relogio.current = parada.relogio
      try {
        const r = await responderPar(
          lote,
          par.par_id,
          corpoDaResposta(decisao, motivo, parada.tempoMs)
        )
        const novas = { ...respostas, [par.par_id]: r.resposta }
        setRespostas(novas)
        setAviso(`Resposta gravada: ${ROTULO_DA_DECISAO[decisao]}.`)
        const prox = proximoDepoisDeResponder(pares, novas, filtro, par.par_id)
        if (prox) setParAtual(prox)
        else if (resumoDaRevisao(pares, novas, faltantes).completa) setConcluida(true)
      } catch (e) {
        setErroGravar(mensagemDoErroDaResposta(e))
      } finally {
        setGravando(false)
      }
    },
    [par, gravando, fechadoEm, lote, motivo, respostas, pares, filtro, faltantes]
  )

  // Teclas 1, 2 e 3, fora de campo de texto e sem modificador.
  const responderRef = useRef(responder)
  useEffect(() => {
    responderRef.current = responder
  }, [responder])
  const ativo = Boolean(par) && !concluida && !fechadoEm
  useEffect(() => {
    if (!ativo) return undefined
    function tecla(e) {
      if (e.altKey || e.ctrlKey || e.metaKey || e.repeat) return
      if (!teclaVale(e.target)) return
      const decisao = decisaoDaTecla(e.key)
      if (!decisao) return
      e.preventDefault()
      responderRef.current(decisao)
    }
    window.addEventListener('keydown', tecla)
    return () => window.removeEventListener('keydown', tecla)
  }, [ativo])

  function trocarFiltro(novo) {
    setFiltro(novo)
    const visiveis = filtrarPares(pares, respostas, novo)
    if (visiveis.length && !visiveis.some(p => p.par_id === parAtual)) {
      setParAtual(visiveis[0].par_id)
    }
  }

  function reverTalvez() {
    setConcluida(false)
    trocarFiltro('talvez')
    const primeiro = filtrarPares(pares, respostas, 'talvez')[0]
    if (primeiro) setParAtual(primeiro.par_id)
  }

  if (erro) {
    return (
      <AppShell width="md" back="/">
        <Alert tone={erro.status === 403 ? 'info' : 'error'}>
          {mensagemDoErroDoLote(erro)}{' '}
          {erro.status !== 403 && erro.status !== 404 && (
            <Button variant="ghost" size="sm" onClick={() => setTentativa(n => n + 1)}>
              Tentar de novo
            </Button>
          )}
        </Alert>
      </AppShell>
    )
  }
  if (!dados) return <Loader label="Carregando a revisão…" />

  const prog = progresso(pares, respostas)
  const aceitas = ligacoesAceitas(pares, respostas, faltantes)
  const resumo = resumoDaRevisao(pares, respostas, faltantes)
  const visiveis = filtrarPares(pares, respostas, filtro)
  const anterior = par ? vizinhoNoFiltro(pares, respostas, filtro, par.par_id, -1) : null
  const proxima = par ? vizinhoNoFiltro(pares, respostas, filtro, par.par_id, 1) : null
  const a = par ? porCodigo[par.de] : null
  const b = par ? porCodigo[par.para] : null

  return (
    <AppShell width="xl" back="/">
      <PageHead
        eyebrow={
          <>
            <LuGitBranch size={13} /> Revisão do grafo BNCC
          </>
        }
        title={dados.titulo}
        subtitle={dados.definicao}
      />

      <p style={ESCONDIDO} aria-live="polite">
        {aviso}
      </p>

      {dados.instrucoes?.length > 0 && (
        <details style={{ marginBottom: 16 }}>
          <summary style={{ cursor: 'pointer', fontWeight: 600, minHeight: 44 }}>
            Como responder
          </summary>
          <ul style={{ margin: '8px 0 0', paddingLeft: 20, color: 'var(--a2l-ink-700)' }}>
            {dados.instrucoes.map(t => (
              <li key={t} style={{ marginBottom: 4 }}>
                {t}
              </li>
            ))}
          </ul>
        </details>
      )}

      {concluida ? (
        <Conclusao
          lote={lote}
          resumo={resumo}
          fechadoEm={fechadoEm}
          recorte={dados.recorte_id}
          comGrafoDaEscola={recursoLigado('grafo_bncc_escola', profile)}
          onFechou={setFechadoEm}
          onReverTalvez={reverTalvez}
          onVoltar={() => setConcluida(false)}
        />
      ) : (
        <div
          style={{
            display: 'grid',
            gap: 20,
            gridTemplateColumns: largo ? 'minmax(0, 1fr) minmax(0, 1fr)' : '1fr',
            alignItems: 'start',
          }}
        >
          <div style={{ display: 'grid', gap: 16, minWidth: 0 }}>
            <Card>
              <div
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  gap: 12,
                  alignItems: 'center',
                  justifyContent: 'space-between',
                }}
              >
                <strong>{prog.texto}</strong>
                <SegmentedControl items={ITENS_DO_FILTRO} value={filtro} onChange={trocarFiltro} />
              </div>
              <div style={{ marginTop: 10 }}>
                <Progress
                  value={prog.respondidas}
                  max={prog.total || 1}
                  ariaLabel="Progresso da revisão"
                  valueText={prog.texto}
                />
              </div>
              {(resumo.completa || fechadoEm) && (
                <Button
                  variant="ghost"
                  size="sm"
                  style={{ marginTop: 10 }}
                  onClick={() => setConcluida(true)}
                >
                  Ver o resumo da revisão
                </Button>
              )}
            </Card>

            {visiveis.length === 0 ? (
              <Alert tone="info">
                {filtro === 'talvez'
                  ? 'Você não marcou nenhuma ligação como talvez.'
                  : 'Não falta nenhuma ligação para responder.'}
              </Alert>
            ) : (
              par &&
              a &&
              b && (
                <Card>
                  <h2 style={{ fontSize: 'var(--a2l-text-lg)', margin: '0 0 12px' }}>
                    A é pré-requisito direto de B?
                  </h2>
                  <div
                    style={{
                      display: 'grid',
                      gap: 12,
                      gridTemplateColumns: largo ? '1fr 1fr' : '1fr',
                    }}
                  >
                    <CartaoDaHabilidade letra="A" h={a} />
                    <CartaoDaHabilidade letra="B" h={b} />
                  </div>

                  <div
                    role="group"
                    aria-label="Sua resposta"
                    style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(3, minmax(0, max-content))',
                      gap: 10,
                      marginTop: 16,
                    }}
                  >
                    {DECISOES.map((d, k) => (
                      <BotaoDaDecisao
                        key={d}
                        decisao={d}
                        tecla={k + 1}
                        escolhida={respostaAtual?.decisao === d}
                        desligado={gravando}
                        onClick={() => responder(d)}
                        a={a.codigo}
                        b={b.codigo}
                      />
                    ))}
                  </div>
                  <p
                    style={{
                      margin: '8px 0 0',
                      color: 'var(--a2l-ink-500)',
                      fontSize: 'var(--a2l-text-xs)',
                    }}
                  >
                    Atalhos: 1 Sim, 2 Não, 3 Talvez (fora do campo de motivo).
                  </p>

                  <div style={{ marginTop: 12 }}>
                    <Field
                      label="Motivo"
                      optional
                      hint={
                        motivoSugerido(respostaAtual?.decisao)
                          ? 'Você marcou talvez: se puder, diga o que deixou você em dúvida.'
                          : 'Se quiser, diga por quê. Vai junto com a resposta.'
                      }
                    >
                      <textarea
                        rows={2}
                        maxLength={MOTIVO_MAX}
                        value={motivo}
                        onChange={e => setMotivo(e.target.value)}
                      />
                    </Field>
                  </div>

                  {erroGravar && (
                    <Alert tone="error" style={{ marginTop: 12 }}>
                      {erroGravar}
                    </Alert>
                  )}

                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      gap: 10,
                      marginTop: 16,
                    }}
                  >
                    <Button
                      variant="secondary"
                      icon={<LuChevronLeft size={16} />}
                      disabled={!anterior}
                      onClick={() => setParAtual(anterior)}
                    >
                      Anterior
                    </Button>
                    <Button
                      variant="secondary"
                      iconRight={<LuChevronRight size={16} />}
                      disabled={!proxima}
                      onClick={() => setParAtual(proxima)}
                    >
                      Próxima
                    </Button>
                  </div>
                </Card>
              )
            )}

            {!largo && (
              <Card>
                <ListaDoQueLigou
                  ligacoes={ligacoesQueTocam(aceitas, a?.codigo, b?.codigo)}
                  a={a?.codigo}
                  b={b?.codigo}
                />
              </Card>
            )}

            <Faltou
              lote={lote}
              habilidades={habilidades}
              pares={pares}
              faltantes={faltantes}
              onMudou={setFaltantes}
            />
          </div>

          {largo && (
            <Card style={{ minWidth: 0 }}>
              <Grafo habilidades={habilidades} aceitas={aceitas} a={a?.codigo} b={b?.codigo} />
            </Card>
          )}
        </div>
      )}
    </AppShell>
  )
}

function CartaoDaHabilidade({ letra, h }) {
  return (
    <section
      aria-label={`Habilidade ${letra}: ${h.codigo}`}
      style={{
        border: '1px solid var(--a2l-line)',
        borderRadius: 'var(--a2l-radius-md)',
        padding: 14,
        background: 'var(--a2l-surface-2)',
      }}
    >
      <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
        <span
          aria-hidden="true"
          style={{
            display: 'inline-grid',
            placeItems: 'center',
            width: 28,
            height: 28,
            borderRadius: '50%',
            background: 'var(--a2l-brand-600)',
            color: 'var(--a2l-surface)',
            fontWeight: 700,
          }}
        >
          {letra}
        </span>
        <Badge tone="brand">{h.codigo}</Badge>
        <span style={{ color: 'var(--a2l-ink-500)', fontSize: 'var(--a2l-text-sm)' }}>
          {anoDe(h.ano)}
        </span>
      </div>
      <p style={{ margin: '10px 0 0', color: 'var(--a2l-ink-800)', lineHeight: 1.5 }}>{h.texto}</p>
    </section>
  )
}

function BotaoDaDecisao({ decisao, tecla, escolhida, desligado, onClick, a, b }) {
  const rotulo = ROTULO_DA_DECISAO[decisao]
  return (
    <button
      type="button"
      className="a2l-btn a2l-btn--secondary"
      aria-pressed={escolhida}
      aria-label={`${rotulo}${escolhida ? ', sua resposta' : ''}: ${a} é pré-requisito direto de ${b}? Tecla ${tecla}.`}
      disabled={desligado}
      onClick={onClick}
      style={{
        minHeight: 44,
        minWidth: 0,
        fontWeight: escolhida ? 700 : 500,
        borderWidth: escolhida ? 3 : 1,
        borderStyle: 'solid',
        borderColor: escolhida ? 'var(--a2l-brand-600)' : 'var(--a2l-line)',
        background: escolhida ? 'var(--a2l-brand-50)' : undefined,
        color: escolhida ? 'var(--a2l-brand-700)' : undefined,
      }}
    >
      {escolhida && <LuCheck size={16} aria-hidden="true" />}
      {rotulo}
      <span
        aria-hidden="true"
        style={{ marginLeft: 6, color: 'var(--a2l-ink-500)', fontSize: 'var(--a2l-text-xs)' }}
      >
        ({tecla})
      </span>
    </button>
  )
}

/**
 * Desenha só as ligações aceitas pelo próprio revisor; A e B ficam em
 * destaque, sem linha entre eles (adapt2learn#652). Nenhum texto conta os "sim".
 */
function Grafo({ habilidades, aceitas, a, b }) {
  const { nos, anos, largura, altura, arestas } = useMemo(
    () => desenhoDoGrafo(habilidades, aceitas, a, b),
    [habilidades, aceitas, a, b]
  )
  const pos = useMemo(() => Object.fromEntries(nos.map(n => [n.codigo, n])), [nos])
  const topo = 22
  const caminho = (de, para) => {
    const p = pos[de]
    const q = pos[para]
    if (!p || !q) return null
    if (p.x === q.x) {
      const meio = (p.y + q.y) / 2 + topo
      return `M${p.x} ${p.y + topo} Q${p.x - 40} ${meio} ${q.x} ${q.y + topo}`
    }
    return `M${p.x} ${p.y + topo} L${q.x} ${q.y + topo}`
  }
  return (
    <figure style={{ margin: 0 }}>
      <figcaption style={{ fontWeight: 600, marginBottom: 4 }}>{TEXTOS_DO_GRAFO.titulo}</figcaption>
      <p style={{ margin: '0 0 8px', color: 'var(--a2l-ink-500)', fontSize: 'var(--a2l-text-xs)' }}>
        {TEXTOS_DO_GRAFO.apoio}
      </p>
      <div style={{ overflowX: 'auto' }}>
        <svg
          role="img"
          aria-label={TEXTOS_DO_GRAFO.rotulo}
          viewBox={`0 0 ${largura + 40} ${altura + topo}`}
          width="100%"
          style={{ minWidth: largura * 0.9, display: 'block' }}
        >
          <defs>
            <marker
              id="seta-aceita"
              viewBox="0 0 10 10"
              refX="9"
              refY="5"
              markerWidth="6"
              markerHeight="6"
              orient="auto-start-reverse"
            >
              <path d="M0 0 L10 5 L0 10 z" fill="var(--a2l-mint-600)" />
            </marker>
          </defs>
          {anos.map((ano, k) => (
            <text
              key={ano}
              x={GRAFO.margem + k * GRAFO.coluna + GRAFO.raio}
              y={14}
              textAnchor="middle"
              style={{ fontSize: 12, fill: 'var(--a2l-ink-500)', fontWeight: 600 }}
            >
              {anoDe(ano)}
            </text>
          ))}
          {arestas.map(l => {
            const d = caminho(l.de, l.para)
            return d ? (
              <path
                key={`${l.de}>${l.para}`}
                d={d}
                fill="none"
                stroke="var(--a2l-mint-600)"
                strokeWidth={1.6}
                opacity={0.8}
                markerEnd="url(#seta-aceita)"
              />
            ) : null
          })}
          {nos.map(n => {
            const daVez = Boolean(n.papel)
            return (
              <g key={n.codigo}>
                <circle
                  cx={n.x}
                  cy={n.y + topo}
                  r={daVez ? 9 : 6}
                  fill={daVez ? 'var(--a2l-brand-600)' : 'var(--a2l-surface)'}
                  stroke={daVez ? 'var(--a2l-brand-600)' : 'var(--a2l-ink-400)'}
                  strokeWidth={1.5}
                />
                <text
                  x={n.x + 12}
                  y={n.y + topo + 4}
                  style={{
                    fontSize: 11,
                    fill: daVez ? 'var(--a2l-ink-900)' : 'var(--a2l-ink-600)',
                    fontWeight: daVez ? 700 : 400,
                  }}
                >
                  {rotuloCurto(n.codigo)}
                  {n.papel ? ` (${n.papel})` : ''}
                </text>
              </g>
            )
          })}
        </svg>
      </div>
    </figure>
  )
}

/** No celular, no lugar do grafo: as ligações aceitas que tocam A ou B. */
function ListaDoQueLigou({ ligacoes, a, b }) {
  return (
    <section aria-label="O que você já ligou a A e a B">
      <h2 style={{ fontSize: 'var(--a2l-text-base)', margin: '0 0 8px' }}>
        O que você já ligou a A e a B
      </h2>
      {ligacoes.length === 0 ? (
        <p style={{ margin: 0, color: 'var(--a2l-ink-500)', fontSize: 'var(--a2l-text-sm)' }}>
          Nenhuma ligação aceita com essas habilidades ainda.
        </p>
      ) : (
        <ul style={{ margin: 0, paddingLeft: 18 }}>
          {ligacoes.map(l => (
            <li key={`${l.de}>${l.para}`} style={{ marginBottom: 4 }}>
              {l.de}
              {l.de === a ? ' (A)' : l.de === b ? ' (B)' : ''} → {l.para}
              {l.para === a ? ' (A)' : l.para === b ? ' (B)' : ''}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

function EscolhaDeHabilidade({ rotulo, habilidades, valor, onEscolher }) {
  const [busca, setBusca] = useState('')
  const grupos = useMemo(() => buscarPorAno(habilidades, busca), [habilidades, busca])
  return (
    <div style={{ minWidth: 0 }}>
      <Field label={rotulo}>
        <input
          type="search"
          value={busca}
          onChange={e => setBusca(e.target.value)}
          placeholder="Código ou palavra"
        />
      </Field>
      <div
        role="group"
        aria-label={`Habilidades para ${rotulo}, por ano`}
        style={{
          maxHeight: 220,
          overflowY: 'auto',
          border: '1px solid var(--a2l-line)',
          borderRadius: 'var(--a2l-radius-sm)',
          marginTop: 6,
        }}
      >
        {grupos.length === 0 && (
          <p style={{ margin: 10, color: 'var(--a2l-ink-500)', fontSize: 'var(--a2l-text-sm)' }}>
            Nenhuma habilidade com esse texto.
          </p>
        )}
        {grupos.map(g => (
          <div key={g.ano}>
            <div
              style={{
                padding: '6px 10px',
                fontSize: 'var(--a2l-text-xs)',
                fontWeight: 700,
                color: 'var(--a2l-ink-600)',
                background: 'var(--a2l-surface-2)',
              }}
            >
              {anoDe(g.ano)}
            </div>
            {g.habilidades.map(h => {
              const escolhida = h.codigo === valor
              return (
                <button
                  key={h.codigo}
                  type="button"
                  aria-pressed={escolhida}
                  onClick={() => onEscolher(h.codigo)}
                  style={{
                    display: 'flex',
                    gap: 8,
                    width: '100%',
                    minHeight: 44,
                    alignItems: 'flex-start',
                    textAlign: 'left',
                    padding: '8px 10px',
                    border: 0,
                    borderLeft: `4px solid ${escolhida ? 'var(--a2l-brand-600)' : 'transparent'}`,
                    background: escolhida ? 'var(--a2l-brand-50)' : 'transparent',
                    color: 'var(--a2l-ink-800)',
                    cursor: 'pointer',
                    fontSize: 'var(--a2l-text-sm)',
                  }}
                >
                  {escolhida ? (
                    <LuCheck size={16} aria-hidden="true" style={{ flex: 'none', marginTop: 2 }} />
                  ) : (
                    <span style={{ width: 16, flex: 'none' }} aria-hidden="true" />
                  )}
                  <span>
                    <strong>{h.codigo}</strong> · {h.texto}
                  </span>
                </button>
              )
            })}
          </div>
        ))}
      </div>
    </div>
  )
}

function Faltou({ lote, habilidades, pares, faltantes, onMudou }) {
  const [de, setDe] = useState('')
  const [para, setPara] = useState('')
  const [motivo, setMotivo] = useState('')
  const [erro, setErro] = useState('')
  const [enviando, setEnviando] = useState(false)

  async function acrescentar() {
    const v = validarFaltante({ de, para }, habilidades, pares, faltantes)
    if (!v.ok) {
      setErro(v.erro)
      return
    }
    setEnviando(true)
    setErro('')
    try {
      const r = await acrescentarFaltante(lote, { de, para, motivo: motivoParaEnviar(motivo) })
      onMudou(r.faltantes)
      setDe('')
      setPara('')
      setMotivo('')
    } catch (e) {
      setErro(mensagemDoErroDeFaltante(e))
    } finally {
      setEnviando(false)
    }
  }

  async function tirar(id) {
    setErro('')
    try {
      const r = await removerFaltante(lote, id)
      onMudou(r.faltantes)
    } catch {
      setErro('Não foi possível tirar a ligação. Tente de novo.')
    }
  }

  return (
    <Card>
      <details>
        <summary style={{ cursor: 'pointer', fontWeight: 600, minHeight: 44 }}>
          Faltou uma ligação?
        </summary>
        <p style={{ color: 'var(--a2l-ink-600)', fontSize: 'var(--a2l-text-sm)' }}>
          Escolha a habilidade que vem antes (A) e a que depende dela (B).
        </p>
        <div
          style={{
            display: 'grid',
            gap: 12,
            gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
          }}
        >
          <EscolhaDeHabilidade
            rotulo="A (vem antes)"
            habilidades={habilidades}
            valor={de}
            onEscolher={setDe}
          />
          <EscolhaDeHabilidade
            rotulo="B (depende de A)"
            habilidades={habilidades}
            valor={para}
            onEscolher={setPara}
          />
        </div>
        <div style={{ marginTop: 12 }}>
          <Field label="Motivo" optional>
            <input
              type="text"
              maxLength={MOTIVO_MAX}
              value={motivo}
              onChange={e => setMotivo(e.target.value)}
            />
          </Field>
        </div>
        {erro && (
          <Alert tone="error" style={{ marginTop: 12 }}>
            {erro}
          </Alert>
        )}
        <Button
          style={{ marginTop: 12 }}
          icon={<LuPlus size={16} />}
          loading={enviando}
          onClick={acrescentar}
        >
          Acrescentar {de && para ? `${de} → ${para}` : 'a ligação'}
        </Button>
      </details>

      {faltantes.length > 0 && (
        <div style={{ marginTop: 12 }}>
          <h3 style={{ fontSize: 'var(--a2l-text-base)', margin: '0 0 6px' }}>
            Ligações que você acrescentou
          </h3>
          <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 6 }}>
            {faltantes.map(f => (
              <li key={f.id} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span style={{ flex: 1 }}>
                  {f.de} → {f.para}
                  {f.motivo ? ` · ${f.motivo}` : ''}
                </span>
                <Button
                  variant="ghost"
                  size="sm"
                  icon={<LuX size={14} />}
                  aria-label={`Tirar a ligação ${f.de} → ${f.para}`}
                  onClick={() => tirar(f.id)}
                  style={{ minHeight: 44, minWidth: 44 }}
                />
              </li>
            ))}
          </ul>
        </div>
      )}
    </Card>
  )
}

/**
 * Só o que o revisor fez: nunca acerto nem concordância. Com tudo respondido,
 * "Concluir revisão" fecha o lote (adapt2learn#652); depois disso, os ajustes
 * são no grafo da escola.
 */
function Conclusao({
  lote,
  resumo,
  fechadoEm,
  recorte,
  comGrafoDaEscola,
  onFechou,
  onReverTalvez,
  onVoltar,
}) {
  const [confirmando, setConfirmando] = useState(false)
  const [fechando, setFechando] = useState(false)
  const [erro, setErro] = useState('')

  async function fechar() {
    setFechando(true)
    setErro('')
    try {
      const r = await fecharLoteDeRevisao(lote)
      onFechou(r.fechado_em ?? new Date().toISOString())
      setConfirmando(false)
    } catch (e) {
      setErro(mensagemDoErroDoFechamento(e))
      setConfirmando(false)
    } finally {
      setFechando(false)
    }
  }

  return (
    <Card>
      <h2 style={{ fontSize: 'var(--a2l-text-lg)', margin: '0 0 12px' }}>
        <LuCheck aria-hidden="true" />{' '}
        {fechadoEm ? 'Revisão concluída' : 'Você respondeu todas as ligações'}
      </h2>
      <ul style={{ margin: '0 0 16px', paddingLeft: 20, lineHeight: 1.8 }}>
        <li>
          <strong>
            {resumo.respondidas} de {resumo.total}
          </strong>{' '}
          ligações respondidas
        </li>
        <li>
          <strong>{resumo.talvez}</strong> marcada{resumo.talvez === 1 ? '' : 's'} como talvez
        </li>
        <li>
          <strong>{resumo.acrescentadas}</strong> ligaç{resumo.acrescentadas === 1 ? 'ão' : 'ões'}{' '}
          acrescentada{resumo.acrescentadas === 1 ? '' : 's'}
        </li>
      </ul>
      {fechadoEm ? (
        <p style={{ margin: '0 0 16px', color: 'var(--a2l-ink-600)' }}>
          Obrigado. As respostas ficaram gravadas como estão, e os ajustes a partir de agora são
          feitos no grafo da escola.
        </p>
      ) : (
        <p style={{ margin: '0 0 16px', color: 'var(--a2l-ink-600)' }}>
          As respostas já estão gravadas. Você pode voltar e mudar qualquer uma antes de concluir.
        </p>
      )}
      {erro && (
        <Alert tone="error" style={{ marginBottom: 12 }}>
          {erro}
        </Alert>
      )}
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
        {fechadoEm ? (
          comGrafoDaEscola &&
          recorte && (
            <LinkInterno
              to={`/grafo-bncc/escola/${encodeURIComponent(recorte)}`}
              className="a2l-btn a2l-btn--primary"
            >
              Abrir o grafo da escola
            </LinkInterno>
          )
        ) : (
          <>
            <Button onClick={() => setConfirmando(true)} disabled={!resumo.completa}>
              Concluir revisão
            </Button>
            <Button variant="secondary" disabled={resumo.talvez === 0} onClick={onReverTalvez}>
              Rever as talvez
            </Button>
            <Button variant="ghost" onClick={onVoltar}>
              Voltar à revisão
            </Button>
          </>
        )}
      </div>
      <ConfirmDialog
        open={confirmando}
        title="Concluir a revisão?"
        message="Depois disso, as respostas não mudam mais aqui: os ajustes são feitos no grafo da escola."
        confirmLabel="Concluir"
        busy={fechando}
        onConfirm={fechar}
        onCancel={() => setConfirmando(false)}
      />
    </Card>
  )
}
