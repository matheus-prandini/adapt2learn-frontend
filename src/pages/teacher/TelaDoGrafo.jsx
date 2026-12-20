import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import { useParams } from 'react-router'
import { useProfile } from '../../auth/ProfileContext'
import { LuArrowLeft, LuGitBranch, LuPlus } from 'react-icons/lu'
import {
  AVISO_DA_REVISAO_CEGA,
  AVISO_DE_ESTUDO,
  MOTIVO_MAX,
  ROTULO_DA_ACAO,
  acoesDaAresta,
  arestaAtiva,
  legendaDaCamada,
  rotuloDoEstado,
  destaqueDoFoco,
  ehRevisaoCegaAberta,
  estadoDaAresta,
  focoDoPercurso,
  irPara,
  layoutDoGrafo,
  mensagemDoErroDoAjuste,
  mensagemDoErroDoGrafo,
  motivoValido,
  mudancasDesfeitas,
  nosVisiveis,
  textoDaMudanca,
  validarAcrescimo,
  versoesAnteriores,
  vizinhoPorSeta,
  vizinhos,
  voltarNoPercurso,
} from '../../utils/grafoDaEscola'
import { GRAFO, rotuloCurto } from '../../utils/revisaoDoGrafo'
import EscolhaDeHabilidade from './EscolhaDeHabilidade'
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
} from '../../components/ui'

/**
 * A tela do grafo BNCC inteiro de um recorte (colunas por ano): percorre de
 * uma habilidade para as que a preparam e as que ela prepara, e muda as
 * ligações de UMA camada, sempre com motivo, que vai para a trilha.
 *
 * Duas telas usam esta, cada uma com o seu `modo` (ver `GrafoDaEscola.jsx` e
 * `admin/GrafoDaPlataforma.jsx`):
 * - "Grafo da escola" (front #251; adapt2learn#653): a camada da escola, com
 *   a correção da plataforma por baixo (adapt2learn#726); a coordenação pode
 *   voltar um ano a uma versão anterior.
 * - "Grafo da plataforma" (adapt2learn#726): a correção da marca
 *   `platform_admin`, que vale para todas as escolas.
 *
 * Lazy; a API decide quem vê e quem muda.
 */

/**
 * @typedef {object} ModoDoGrafo
 * @property {'escola' | 'plataforma'} camada a camada que a tela edita
 * @property {string} titulo o rótulo do topo ("Grafo da escola")
 * @property {string} voltarPara a rota do botão de voltar do AppShell
 * @property {string} aviso o aviso do topo
 * @property {string} dicaDoMotivo a dica do campo de motivo
 * @property {string} trilhaVazia o texto da trilha sem mudança
 * @property {string} rotuloDoMotivo como o motivo da camada aparece na ligação
 * @property {(recorte: string, o?: { encerrarMedida?: boolean }) => Promise<any>} ler
 * @property {(recorte: string, corpo: object) => Promise<any>} ajustar
 * @property {(recorte: string) => Promise<any>} lerTrilha
 * @property {((recorte: string, corpo: object) => Promise<any>) | null} voltarVersao
 * @property {(profile: object) => boolean} podeVoltarVersao
 */
const ContextoDoModo = createContext(/** @type {ModoDoGrafo | null} */ (null))
const useModo = () => useContext(ContextoDoModo)

const LARGURA_DO_GRAFO = '(min-width: 820px)'
const anoDe = ano => `${ano}º ano`
const dataCurta = iso => {
  const d = iso ? new Date(iso) : null
  return d && !Number.isNaN(d.getTime()) ? d.toLocaleDateString('pt-BR') : ''
}

const ESCONDIDO = {
  position: 'absolute',
  width: 1,
  height: 1,
  overflow: 'hidden',
  clip: 'rect(0 0 0 0)',
  whiteSpace: 'nowrap',
}

const ESTILO_DA_ARESTA = {
  sugerida: { stroke: 'var(--a2l-ink-400)', dash: '5 4', largura: 1.4 },
  revisada: { stroke: 'var(--a2l-ink-600)', dash: undefined, largura: 1.6 },
  acrescentada: { stroke: 'var(--a2l-mint-600)', dash: undefined, largura: 2.2 },
  desligada: { stroke: 'var(--a2l-danger)', dash: '2 4', largura: 1.4 },
}

const ESTILO_DA_PLATAFORMA = {
  da_plataforma: { stroke: 'var(--a2l-brand-600)', dash: undefined, largura: 2 },
  fora_pela_plataforma: { stroke: 'var(--a2l-ink-500)', dash: '1 5', largura: 1.4 },
  conflito: { stroke: 'var(--a2l-danger)', dash: '9 5', largura: 1.6 },
}
Object.assign(ESTILO_DA_ARESTA, ESTILO_DA_PLATAFORMA)

const TOM_DO_ESTADO = {
  sugerida: 'neutral',
  revisada: 'brand',
  acrescentada: 'mint',
  desligada: 'danger',
  da_plataforma: 'brand',
  fora_pela_plataforma: 'neutral',
  conflito: 'danger',
}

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

/** @param {{ modo: ModoDoGrafo }} props */
export default function TelaDoGrafo({ modo }) {
  return (
    <ContextoDoModo.Provider value={modo}>
      <Tela />
    </ContextoDoModo.Provider>
  )
}

function Tela() {
  const modo = useModo()
  const { recorte } = useParams()
  const { profile } = useProfile()
  const largo = useMidia(LARGURA_DO_GRAFO)
  const [grafo, setGrafo] = useState(null)
  const [erro, setErro] = useState(null)
  const [lotesCegos, setLotesCegos] = useState(null)
  const [encerrar, setEncerrar] = useState(false)
  const [tentativa, setTentativa] = useState(0)
  const [trilha, setTrilha] = useState([])
  const [percurso, setPercurso] = useState([])
  const [anos, setAnos] = useState([])
  const [soPercurso, setSoPercurso] = useState(false)
  const [aviso, setAviso] = useState('')

  useEffect(() => {
    let cancelado = false
    setErro(null)
    modo
      .ler(recorte, { encerrarMedida: encerrar })
      .then(g => {
        if (cancelado) return
        setGrafo(g)
        setLotesCegos(null)
      })
      .catch(e => {
        if (cancelado) return
        if (ehRevisaoCegaAberta(e)) setLotesCegos(e.detail?.lotes ?? [])
        else setErro(e)
      })
    return () => {
      cancelado = true
    }
  }, [modo, recorte, encerrar, tentativa])

  const carregarTrilha = useCallback(() => {
    modo
      .lerTrilha(recorte)
      .then(t => setTrilha(Array.isArray(t?.mudancas) ? t.mudancas : []))
      .catch(() => setTrilha([]))
  }, [modo, recorte])

  useEffect(() => {
    if (grafo) carregarTrilha()
  }, [grafo, carregarTrilha])

  const recarregar = useCallback(
    textoDoAviso => {
      setAviso(textoDoAviso)
      setTentativa(n => n + 1)
    },
    [setAviso]
  )

  if (lotesCegos) {
    return (
      <AppShell width="md" back={modo.voltarPara}>
        <Card>
          <h1 style={{ fontSize: 'var(--a2l-text-lg)', margin: '0 0 8px' }}>
            Antes de abrir o grafo
          </h1>
          <p style={{ margin: '0 0 8px' }}>{AVISO_DA_REVISAO_CEGA}</p>
          <p style={{ margin: '0 0 16px', color: 'var(--a2l-ink-600)' }}>
            Você tem uma revisão cega deste recorte ainda aberta. Se concluir a revisão antes, sua
            participação vale inteira, e depois o grafo abre sem aviso.
          </p>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <Button variant="secondary" onClick={() => setEncerrar(true)}>
              Abrir o grafo e encerrar minha revisão cega
            </Button>
            {lotesCegos.map(l => {
              const id = typeof l === 'string' ? l : l?.lote
              return id ? (
                <a
                  key={id}
                  className="a2l-btn a2l-btn--primary"
                  href={`/grafo-bncc/revisao/${encodeURIComponent(id)}`}
                >
                  Voltar à revisão cega
                </a>
              ) : null
            })}
          </div>
        </Card>
      </AppShell>
    )
  }
  if (erro) {
    return (
      <AppShell width="md" back={modo.voltarPara}>
        <Alert tone={erro.status === 404 || erro.status === 403 ? 'info' : 'error'}>
          {mensagemDoErroDoGrafo(erro)}{' '}
          {!(erro.status === 404 || erro.status === 403) && (
            <Button variant="ghost" size="sm" onClick={() => setTentativa(n => n + 1)}>
              Tentar de novo
            </Button>
          )}
        </Alert>
      </AppShell>
    )
  }
  if (!grafo) return <Loader label="Carregando o grafo…" />

  const foco = focoDoPercurso(percurso)
  const ultima = trilha[0]
  const versoes = Object.entries(grafo.ementa_versao ?? {})
    .sort(([a], [b]) => Number(a) - Number(b))
    .map(([ano, v]) => `${anoDe(ano)} v${v}`)
    .join(' · ')
  const versaoDaPlataforma = Number(grafo.plataforma_versao ?? 0)

  return (
    <AppShell width="xl" back={modo.voltarPara}>
      <PageHead
        eyebrow={
          <>
            <LuGitBranch size={13} /> {modo.titulo}
          </>
        }
        title={grafo.titulo}
        subtitle={
          [
            versoes && `Versões da escola: ${versoes}`,
            versaoDaPlataforma > 0 && `Correções da plataforma: versão ${versaoDaPlataforma}`,
            ultima &&
              `Última mudança por ${ultima.alterado_por_nome || 'alguém da equipe'} em ${dataCurta(ultima.alterado_em)}`,
          ]
            .filter(Boolean)
            .join('. ') || undefined
        }
      />
      <p style={ESCONDIDO} aria-live="polite">
        {aviso}
      </p>

      <Alert tone="info" style={{ marginBottom: 12 }}>
        {modo.aviso}
      </Alert>
      {grafo.escola_com_estudo && (
        <Alert tone="warning" style={{ marginBottom: 12 }}>
          {AVISO_DE_ESTUDO}
        </Alert>
      )}

      <div
        style={{
          display: 'grid',
          gap: 20,
          gridTemplateColumns: largo ? 'minmax(0, 3fr) minmax(0, 2fr)' : '1fr',
          alignItems: 'start',
        }}
      >
        {largo && (
          <Card style={{ minWidth: 0 }}>
            <GrafoInteiro
              grafo={grafo}
              foco={foco}
              anos={anos}
              setAnos={setAnos}
              soPercurso={soPercurso}
              setSoPercurso={setSoPercurso}
              onFocar={c => setPercurso(p => irPara(p, c))}
            />
          </Card>
        )}
        <div style={{ display: 'grid', gap: 16, minWidth: 0 }}>
          <PainelDoFoco
            recorte={recorte}
            grafo={grafo}
            foco={foco}
            podeVoltar={percurso.length > 1}
            onVoltar={() => setPercurso(voltarNoPercurso)}
            onFocar={c => setPercurso(p => irPara(p, c))}
            onMudou={recarregar}
          />
          {Array.isArray(grafo.correcoes) && <Correcoes correcoes={grafo.correcoes} />}
          <Trilha
            recorte={recorte}
            grafo={grafo}
            mudancas={trilha}
            podeVoltarVersao={Boolean(modo.voltarVersao) && modo.podeVoltarVersao(profile)}
            onMudou={recarregar}
          />
        </div>
      </div>
    </AppShell>
  )
}

function GrafoInteiro({ grafo, foco, anos, setAnos, soPercurso, setSoPercurso, onFocar }) {
  const modo = useModo()
  const svgRef = useRef(null)
  const layout = useMemo(() => layoutDoGrafo(grafo.nos), [grafo.nos])
  const destaque = useMemo(() => destaqueDoFoco(grafo.arestas, foco), [grafo.arestas, foco])
  const visiveis = useMemo(
    () => new Set(nosVisiveis(grafo.nos, { anos, soPercurso, destaque }).map(n => n.codigo)),
    [grafo.nos, anos, soPercurso, destaque]
  )
  const pos = useMemo(() => Object.fromEntries(layout.nos.map(n => [n.codigo, n])), [layout.nos])
  const topo = 22
  const caminho = (de, para) => {
    const p = pos[de]
    const q = pos[para]
    if (!p || !q) return null
    if (p.x === q.x) {
      return `M${p.x} ${p.y + topo} Q${p.x - 40} ${(p.y + q.y) / 2 + topo} ${q.x} ${q.y + topo}`
    }
    return `M${p.x} ${p.y + topo} L${q.x} ${q.y + topo}`
  }
  const opacidade = (temFoco, emDestaque) => (!temFoco ? 0.55 : emDestaque ? 1 : 0.18)

  function tecla(e, codigo) {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      onFocar(codigo)
      return
    }
    if (!e.key.startsWith('Arrow')) return
    e.preventDefault()
    const proximo = vizinhoPorSeta(
      layout.nos.filter(n => visiveis.has(n.codigo)),
      codigo,
      e.key
    )
    svgRef.current?.querySelector(`[data-codigo="${proximo}"]`)?.focus()
  }

  function alternarAno(ano) {
    setAnos(lista => (lista.includes(ano) ? lista.filter(a => a !== ano) : [...lista, ano]))
  }

  return (
    <figure style={{ margin: 0 }}>
      <figcaption style={{ fontWeight: 600 }}>O grafo inteiro</figcaption>
      <p
        style={{
          margin: '4px 0 10px',
          color: 'var(--a2l-ink-500)',
          fontSize: 'var(--a2l-text-sm)',
        }}
      >
        {foco
          ? 'Em destaque, o que prepara e o que é preparado pela habilidade em foco.'
          : 'Escolha uma habilidade para percorrer (clique, ou Tab e Enter; setas andam entre elas).'}
      </p>
      <div
        role="group"
        aria-label="Filtro"
        style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', marginBottom: 8 }}
      >
        {layout.anos.map(ano => (
          <button
            key={ano}
            type="button"
            className="a2l-btn a2l-btn--secondary a2l-btn--sm"
            aria-pressed={anos.includes(ano)}
            onClick={() => alternarAno(ano)}
            style={{
              minHeight: 44,
              fontWeight: anos.includes(ano) ? 700 : 500,
              borderColor: anos.includes(ano) ? 'var(--a2l-brand-600)' : undefined,
              borderWidth: anos.includes(ano) ? 2 : 1,
            }}
          >
            {anoDe(ano)}
          </button>
        ))}
        <label style={{ display: 'inline-flex', gap: 8, alignItems: 'center', minHeight: 44 }}>
          <input
            type="checkbox"
            checked={soPercurso}
            onChange={e => setSoPercurso(e.target.checked)}
          />
          Só o percurso do foco
        </label>
      </div>
      <div style={{ overflowX: 'auto' }}>
        <svg
          ref={svgRef}
          role="group"
          aria-label="Grafo das habilidades em colunas por ano"
          viewBox={`0 0 ${layout.largura + 40} ${layout.altura + topo}`}
          width="100%"
          style={{ minWidth: layout.largura * 0.9, display: 'block' }}
        >
          {layout.anos.map((ano, k) => (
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
          {grafo.arestas.map(a => {
            if (!visiveis.has(a.de) || !visiveis.has(a.para)) return null
            const d = caminho(a.de, a.para)
            if (!d) return null
            const estado = estadoDaAresta(a, modo.camada)
            const est = ESTILO_DA_ARESTA[estado]
            const chave = `${a.de}>${a.para}`
            const emDestaque = destaque.ligacoes.has(chave)
            return (
              <path
                key={chave}
                d={d}
                fill="none"
                stroke={emDestaque ? 'var(--a2l-brand-600)' : est.stroke}
                strokeWidth={emDestaque ? 2.6 : est.largura}
                strokeDasharray={est.dash}
                opacity={
                  arestaAtiva(a)
                    ? opacidade(foco, emDestaque)
                    : Math.min(0.6, opacidade(foco, emDestaque))
                }
              />
            )
          })}
          {layout.nos.map(n => {
            if (!visiveis.has(n.codigo)) return null
            const ehFoco = n.codigo === foco
            const emDestaque = destaque.nos.has(n.codigo)
            return (
              <g
                key={n.codigo}
                data-codigo={n.codigo}
                tabIndex={0}
                role="button"
                aria-pressed={ehFoco}
                aria-label={`${n.codigo}, ${anoDe(n.ano)}`}
                onClick={() => onFocar(n.codigo)}
                onKeyDown={e => tecla(e, n.codigo)}
                style={{ cursor: 'pointer', outlineOffset: 2 }}
              >
                <rect x={n.x - 14} y={n.y + topo - 14} width={64} height={28} fill="transparent" />
                <circle
                  cx={n.x}
                  cy={n.y + topo}
                  r={ehFoco ? 9 : 6}
                  fill={ehFoco ? 'var(--a2l-brand-600)' : 'var(--a2l-surface)'}
                  stroke={emDestaque && foco ? 'var(--a2l-brand-600)' : 'var(--a2l-ink-400)'}
                  strokeWidth={1.5}
                  strokeOpacity={opacidade(foco, emDestaque)}
                />
                <text
                  x={n.x + 12}
                  y={n.y + topo + 4}
                  style={{
                    fontSize: 11,
                    fill: ehFoco ? 'var(--a2l-ink-900)' : 'var(--a2l-ink-600)',
                    fontWeight: ehFoco ? 700 : 400,
                    // O esmaecido vai só no preenchimento: o halo fica opaco.
                    fillOpacity: opacidade(foco, emDestaque),
                    // Halo da cor do fundo: a ligação na mesma linha não risca o rótulo.
                    paintOrder: 'stroke',
                    stroke: 'var(--a2l-surface)',
                    strokeWidth: 4,
                    strokeLinejoin: 'round',
                  }}
                >
                  {rotuloCurto(n.codigo)}
                </text>
              </g>
            )
          })}
        </svg>
      </div>
      <Legenda />
    </figure>
  )
}

function Legenda() {
  const modo = useModo()
  return (
    <ul
      aria-label="Legenda"
      style={{
        listStyle: 'none',
        padding: 0,
        margin: '10px 0 0',
        display: 'flex',
        flexWrap: 'wrap',
        gap: 16,
        fontSize: 'var(--a2l-text-sm)',
        color: 'var(--a2l-ink-700)',
      }}
    >
      {legendaDaCamada(modo.camada).map(l => {
        const est = ESTILO_DA_ARESTA[l.estado]
        return (
          <li key={l.estado} style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <svg width="34" height="10" aria-hidden="true">
              <line
                x1="2"
                y1="5"
                x2="32"
                y2="5"
                stroke={est.stroke}
                strokeWidth={est.largura + 0.4}
                strokeDasharray={est.dash}
              />
              {l.estado === 'acrescentada' && <circle cx="17" cy="5" r="3" fill={est.stroke} />}
              {l.estado === 'desligada' && (
                <line x1="12" y1="1" x2="22" y2="9" stroke={est.stroke} strokeWidth="1.4" />
              )}
              {l.estado === 'da_plataforma' && (
                <rect x="14" y="2" width="6" height="6" fill={est.stroke} />
              )}
            </svg>
            {l.rotulo}
          </li>
        )
      })}
    </ul>
  )
}

function SeloDoEstado({ estado }) {
  const modo = useModo()
  return <Badge tone={TOM_DO_ESTADO[estado]}>{rotuloDoEstado(estado, modo.camada)}</Badge>
}

function PainelDoFoco({ recorte, grafo, foco, podeVoltar, onVoltar, onFocar, onMudou }) {
  const modo = useModo()
  const porCodigo = useMemo(
    () => Object.fromEntries(grafo.nos.map(n => [n.codigo, n])),
    [grafo.nos]
  )
  const no = foco ? porCodigo[foco] : null
  const { antes, depois } = useMemo(
    () => vizinhos(grafo.arestas, foco, modo.camada),
    [grafo.arestas, foco, modo.camada]
  )

  return (
    <Card>
      {!no ? (
        <>
          <h2 style={{ fontSize: 'var(--a2l-text-lg)', margin: '0 0 8px' }}>
            Escolha uma habilidade
          </h2>
          <p style={{ margin: '0 0 12px', color: 'var(--a2l-ink-600)' }}>
            Busque pelo código ou por uma palavra. Depois, siga para as que ela prepara e para as
            que a preparam.
          </p>
          <EscolhaDeHabilidade
            rotulo="Buscar habilidade"
            habilidades={grafo.nos}
            valor=""
            onEscolher={onFocar}
          />
        </>
      ) : (
        <>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            {podeVoltar && (
              <Button
                variant="secondary"
                size="sm"
                icon={<LuArrowLeft size={14} />}
                onClick={onVoltar}
              >
                Voltar
              </Button>
            )}
            <Badge tone="brand">{no.codigo}</Badge>
            <span style={{ color: 'var(--a2l-ink-500)' }}>{anoDe(no.ano)}</span>
          </div>
          <p style={{ margin: '10px 0 16px', lineHeight: 1.5, color: 'var(--a2l-ink-800)' }}>
            {no.texto}
          </p>
          <ListaDeVizinhos
            titulo="Antes: o que prepara esta habilidade"
            itens={antes}
            porCodigo={porCodigo}
            recorte={recorte}
            onFocar={onFocar}
            onMudou={onMudou}
          />
          <ListaDeVizinhos
            titulo="Depois: o que esta habilidade prepara"
            itens={depois}
            porCodigo={porCodigo}
            recorte={recorte}
            onFocar={onFocar}
            onMudou={onMudou}
          />
          <Acrescentar key={foco} recorte={recorte} grafo={grafo} foco={foco} onMudou={onMudou} />
          <details style={{ marginTop: 12 }}>
            <summary style={{ cursor: 'pointer', minHeight: 44, fontWeight: 600 }}>
              Ir para outra habilidade
            </summary>
            <EscolhaDeHabilidade
              rotulo="Buscar habilidade"
              habilidades={grafo.nos}
              valor={foco}
              onEscolher={onFocar}
            />
          </details>
        </>
      )}
    </Card>
  )
}

function ListaDeVizinhos({ titulo, itens, porCodigo, recorte, onFocar, onMudou }) {
  return (
    <section style={{ marginBottom: 16 }}>
      <h3 style={{ fontSize: 'var(--a2l-text-base)', margin: '0 0 8px' }}>{titulo}</h3>
      {itens.length === 0 ? (
        <p style={{ margin: 0, color: 'var(--a2l-ink-500)', fontSize: 'var(--a2l-text-sm)' }}>
          Nenhuma ligação.
        </p>
      ) : (
        <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 8 }}>
          {itens.map(item => (
            <ItemVizinho
              key={`${item.aresta.de}>${item.aresta.para}`}
              item={item}
              texto={porCodigo[item.codigo]?.texto ?? ''}
              recorte={recorte}
              onFocar={onFocar}
              onMudou={onMudou}
            />
          ))}
        </ul>
      )}
    </section>
  )
}

function ItemVizinho({ item, texto, recorte, onFocar, onMudou }) {
  const modo = useModo()
  const [aberto, setAberto] = useState(false)
  const [acao, setAcao] = useState(null)
  const { aresta, estado, codigo } = item
  return (
    <li
      style={{
        border: '1px solid var(--a2l-line)',
        borderRadius: 'var(--a2l-radius-sm)',
        padding: 10,
        background: 'var(--a2l-surface-2)',
        opacity: arestaAtiva(aresta) ? 1 : 0.85,
      }}
    >
      <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
        <button
          type="button"
          className="a2l-btn a2l-btn--ghost a2l-btn--sm"
          style={{
            minHeight: 44,
            fontWeight: 700,
            textDecoration: arestaAtiva(aresta) ? undefined : 'line-through',
          }}
          onClick={() => onFocar(codigo)}
          aria-label={`Ir para ${codigo}`}
        >
          {codigo}
        </button>
        <SeloDoEstado estado={estado} />
        <span style={{ flex: 1 }} />
        {acoesDaAresta(aresta, modo.camada).map(a => (
          <Button
            key={a}
            variant={a === 'remover' ? 'danger' : 'secondary'}
            size="sm"
            style={{ minHeight: 44 }}
            onClick={() => setAcao(a)}
            aria-label={`${ROTULO_DA_ACAO[a]}: ${aresta.de} → ${aresta.para}`}
          >
            {ROTULO_DA_ACAO[a]}
          </Button>
        ))}
      </div>
      <button
        type="button"
        aria-expanded={aberto}
        onClick={() => setAberto(v => !v)}
        style={{
          display: 'block',
          width: '100%',
          textAlign: 'left',
          border: 0,
          background: 'transparent',
          padding: '6px 0 0',
          color: 'var(--a2l-ink-700)',
          fontSize: 'var(--a2l-text-sm)',
          cursor: 'pointer',
          minHeight: 44,
        }}
      >
        {/* O corte fica no texto, não no botão: com padding no botão, a 3ª linha vaza. */}
        <span
          style={
            aberto
              ? undefined
              : {
                  display: '-webkit-box',
                  WebkitLineClamp: 2,
                  WebkitBoxOrient: 'vertical',
                  overflow: 'hidden',
                }
          }
        >
          {texto}
        </span>
      </button>
      {aresta.motivo && (
        <p
          style={{ margin: '4px 0 0', fontSize: 'var(--a2l-text-xs)', color: 'var(--a2l-ink-500)' }}
        >
          {modo.rotuloDoMotivo}: {aresta.motivo}
        </p>
      )}
      {aresta.pela_plataforma && (
        <p
          style={{ margin: '4px 0 0', fontSize: 'var(--a2l-text-xs)', color: 'var(--a2l-ink-500)' }}
        >
          {aresta.pela_plataforma === 'desligada'
            ? 'A plataforma desligou esta ligação para todas as escolas'
            : 'A plataforma acrescentou esta ligação para todas as escolas'}
          {aresta.motivo_da_plataforma ? `: ${aresta.motivo_da_plataforma}` : '.'}
        </p>
      )}
      {estado === 'conflito' && (
        <p
          style={{ margin: '4px 0 0', fontSize: 'var(--a2l-text-xs)', color: 'var(--a2l-danger)' }}
        >
          Esta ligação da escola fecharia um ciclo com uma correção da plataforma e não vale
          enquanto estiver assim. Remova-a ou peça à plataforma para rever a correção.
        </p>
      )}
      {acao && (
        <FormularioDeMotivo
          titulo={`${ROTULO_DA_ACAO[acao]} ${aresta.de} → ${aresta.para}`}
          rotuloDoBotao={ROTULO_DA_ACAO[acao]}
          perigo={acao === 'remover' || acao === 'desligar'}
          onCancelar={() => setAcao(null)}
          onEnviar={async motivo => {
            await modo.ajustar(recorte, { acao, de: aresta.de, para: aresta.para, motivo })
            setAcao(null)
            onMudou(`Mudança gravada: ${ROTULO_DA_ACAO[acao]} ${aresta.de} → ${aresta.para}.`)
          }}
        />
      )}
    </li>
  )
}

/** Motivo obrigatório antes de qualquer mudança; o erro da API aparece aqui. */
function FormularioDeMotivo({ titulo, rotuloDoBotao, perigo, onCancelar, onEnviar, extra }) {
  const modo = useModo()
  const [motivo, setMotivo] = useState('')
  const [erro, setErro] = useState('')
  const [enviando, setEnviando] = useState(false)
  async function enviar() {
    const m = motivoValido(motivo)
    if (!m) {
      setErro('Diga o motivo da mudança. Ele vai para a trilha.')
      return
    }
    setEnviando(true)
    setErro('')
    try {
      await onEnviar(m)
    } catch (e) {
      setErro(mensagemDoErroDoAjuste(e))
    } finally {
      setEnviando(false)
    }
  }
  return (
    <div style={{ marginTop: 10 }}>
      <p style={{ margin: '0 0 6px', fontWeight: 600 }}>{titulo}</p>
      {extra}
      <Field label="Motivo" required hint={modo.dicaDoMotivo}>
        <textarea
          rows={2}
          maxLength={MOTIVO_MAX}
          value={motivo}
          onChange={e => setMotivo(e.target.value)}
        />
      </Field>
      {erro && (
        <Alert tone="error" style={{ marginTop: 8 }}>
          {erro}
        </Alert>
      )}
      <div style={{ display: 'flex', gap: 8, marginTop: 8, flexWrap: 'wrap' }}>
        <Button variant={perigo ? 'danger' : 'primary'} loading={enviando} onClick={enviar}>
          {rotuloDoBotao}
        </Button>
        <Button variant="ghost" onClick={onCancelar} disabled={enviando}>
          Cancelar
        </Button>
      </div>
    </div>
  )
}

function Acrescentar({ recorte, grafo, foco, onMudou }) {
  const modo = useModo()
  const [aberto, setAberto] = useState(false)
  const [de, setDe] = useState(foco)
  const [para, setPara] = useState('')
  const validacao =
    de && para ? validarAcrescimo({ de, para }, grafo.nos, grafo.arestas, modo.camada) : null
  return (
    <section style={{ marginTop: 4 }}>
      {!aberto ? (
        <Button variant="secondary" icon={<LuPlus size={16} />} onClick={() => setAberto(true)}>
          Acrescentar ligação
        </Button>
      ) : (
        <>
          <h3 style={{ fontSize: 'var(--a2l-text-base)', margin: '0 0 8px' }}>
            Acrescentar ligação
          </h3>
          <div
            style={{
              display: 'grid',
              gap: 12,
              gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
            }}
          >
            <EscolhaDeHabilidade
              rotulo="Vem antes"
              habilidades={grafo.nos}
              valor={de}
              onEscolher={setDe}
            />
            <EscolhaDeHabilidade
              rotulo="Depende dela"
              habilidades={grafo.nos}
              valor={para}
              onEscolher={setPara}
            />
          </div>
          {validacao && !validacao.ok && (
            <Alert tone="error" style={{ marginTop: 8 }}>
              {validacao.erro}
            </Alert>
          )}
          {validacao?.ok ? (
            <FormularioDeMotivo
              titulo={`Acrescentar ${de} → ${para}`}
              rotuloDoBotao={ROTULO_DA_ACAO.acrescentar}
              onCancelar={() => setAberto(false)}
              onEnviar={async motivo => {
                await modo.ajustar(recorte, { acao: 'acrescentar', de, para, motivo })
                setAberto(false)
                onMudou(`Ligação acrescentada: ${de} → ${para}.`)
              }}
            />
          ) : (
            <Button variant="ghost" style={{ marginTop: 8 }} onClick={() => setAberto(false)}>
              Cancelar
            </Button>
          )}
        </>
      )}
    </section>
  )
}

function Trilha({ recorte, grafo, mudancas, podeVoltarVersao, onMudou }) {
  const modo = useModo()
  const anos = useMemo(
    () => [...new Set(grafo.nos.map(n => Number(n.ano)))].sort((a, b) => a - b),
    [grafo.nos]
  )
  const [abrirVoltar, setAbrirVoltar] = useState(false)
  const [ano, setAno] = useState('')
  const [versao, setVersao] = useState('')
  const [motivo, setMotivo] = useState('')
  const [confirmando, setConfirmando] = useState(false)
  const [enviando, setEnviando] = useState(false)
  const [erro, setErro] = useState('')
  const opcoes = ano ? versoesAnteriores(grafo.ementa_versao, ano) : []
  const desfeitas = ano && versao !== '' ? mudancasDesfeitas(mudancas, ano, versao) : []

  function pedirConfirmacao() {
    if (!ano || versao === '') {
      setErro('Escolha o ano e a versão.')
      return
    }
    if (!motivoValido(motivo)) {
      setErro('Diga o motivo da mudança. Ele vai para a trilha.')
      return
    }
    setErro('')
    setConfirmando(true)
  }

  async function voltar() {
    setEnviando(true)
    try {
      await modo.voltarVersao(recorte, {
        ano: Number(ano),
        versao: Number(versao),
        motivo: motivoValido(motivo),
      })
      setConfirmando(false)
      setAbrirVoltar(false)
      setAno('')
      setVersao('')
      setMotivo('')
      onMudou(`O ${anoDe(ano)} voltou à versão ${versao}.`)
    } catch (e) {
      setConfirmando(false)
      setErro(mensagemDoErroDoAjuste(e))
    } finally {
      setEnviando(false)
    }
  }

  return (
    <Card>
      <h2 style={{ fontSize: 'var(--a2l-text-lg)', margin: '0 0 8px' }}>Trilha</h2>
      {mudancas.length === 0 ? (
        <p style={{ margin: 0, color: 'var(--a2l-ink-500)' }}>{modo.trilhaVazia}</p>
      ) : (
        <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 8 }}>
          {mudancas.map(m => (
            <li
              key={`${m.ano}-${m.versao}`}
              style={{ borderTop: '1px solid var(--a2l-line)', paddingTop: 8 }}
            >
              <div style={{ fontSize: 'var(--a2l-text-sm)' }}>
                <strong>{textoDaMudanca(m)}</strong>
                {m.alterado_em ? `, ${dataCurta(m.alterado_em)}` : ''}{' '}
                <span style={{ color: 'var(--a2l-ink-500)' }}>
                  ({m.ano ? `${anoDe(m.ano)}, ` : ''}versão {m.versao})
                </span>
              </div>
              {m.motivo && (
                <div style={{ fontSize: 'var(--a2l-text-sm)', color: 'var(--a2l-ink-600)' }}>
                  Motivo: {m.motivo}
                </div>
              )}
            </li>
          ))}
        </ul>
      )}

      {podeVoltarVersao && (
        <div style={{ marginTop: 12 }}>
          {!abrirVoltar ? (
            <Button variant="secondary" onClick={() => setAbrirVoltar(true)}>
              Voltar a uma versão anterior
            </Button>
          ) : (
            <div style={{ display: 'grid', gap: 10 }}>
              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                <Field label="Ano" style={{ minWidth: 140 }}>
                  <select
                    value={ano}
                    onChange={e => {
                      setAno(e.target.value)
                      setVersao('')
                    }}
                  >
                    <option value="">Escolha</option>
                    {anos.map(a => (
                      <option key={a} value={a}>
                        {anoDe(a)} (versão {grafo.ementa_versao?.[a] ?? 0})
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Voltar para" style={{ minWidth: 180 }}>
                  <select
                    value={versao}
                    onChange={e => setVersao(e.target.value)}
                    disabled={!opcoes.length}
                  >
                    <option value="">{opcoes.length ? 'Escolha' : 'Sem versão anterior'}</option>
                    {opcoes.map(v => (
                      <option key={v} value={v}>
                        {v === 0 ? 'Versão 0 (sem mudanças da escola)' : `Versão ${v}`}
                      </option>
                    ))}
                  </select>
                </Field>
              </div>
              {desfeitas.length > 0 && (
                <div>
                  <p style={{ margin: '0 0 4px', fontWeight: 600 }}>O que volta atrás:</p>
                  <ul style={{ margin: 0, paddingLeft: 18, fontSize: 'var(--a2l-text-sm)' }}>
                    {desfeitas.map(m => (
                      <li key={`${m.ano}-${m.versao}`}>{textoDaMudanca(m)}</li>
                    ))}
                  </ul>
                </div>
              )}
              <Field label="Motivo" required>
                <input
                  type="text"
                  maxLength={MOTIVO_MAX}
                  value={motivo}
                  onChange={e => setMotivo(e.target.value)}
                />
              </Field>
              {erro && <Alert tone="error">{erro}</Alert>}
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <Button onClick={pedirConfirmacao}>Voltar a esta versão</Button>
                <Button variant="ghost" onClick={() => setAbrirVoltar(false)}>
                  Cancelar
                </Button>
              </div>
            </div>
          )}
        </div>
      )}
      <ConfirmDialog
        open={confirmando}
        title={`Voltar o ${ano ? anoDe(ano) : 'ano'} à versão ${versao}?`}
        message={
          desfeitas.length
            ? `Voltam atrás ${desfeitas.length === 1 ? '1 mudança' : `${desfeitas.length} mudanças`}: ${desfeitas.map(textoDaMudanca).join('; ')}. A volta também entra na trilha.`
            : 'A volta entra na trilha.'
        }
        confirmLabel="Voltar a esta versão"
        busy={enviando}
        onConfirm={voltar}
        onCancel={() => setConfirmando(false)}
      />
    </Card>
  )
}

/** As correções em vigor da plataforma, cada uma com "já no grafo" quando a pesquisa já a levou. */
function Correcoes({ correcoes }) {
  return (
    <Card>
      <h2 style={{ fontSize: 'var(--a2l-text-lg)', margin: '0 0 8px' }}>Correções em vigor</h2>
      {correcoes.length === 0 ? (
        <p style={{ margin: 0, color: 'var(--a2l-ink-500)' }}>
          Nenhuma correção: vale o grafo como foi gerado.
        </p>
      ) : (
        <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 8 }}>
          {correcoes.map(c => (
            <li
              key={`${c.acao}-${c.de}-${c.para}`}
              style={{ borderTop: '1px solid var(--a2l-line)', paddingTop: 8 }}
            >
              <div
                style={{
                  display: 'flex',
                  gap: 8,
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  fontSize: 'var(--a2l-text-sm)',
                }}
              >
                <strong>
                  {c.acao === 'acrescentar' ? 'Acrescentada' : 'Desligada'}: {c.de} → {c.para}
                </strong>
                {c.ja_no_base && <Badge tone="neutral">já no grafo</Badge>}
              </div>
              {c.motivo && (
                <div style={{ fontSize: 'var(--a2l-text-sm)', color: 'var(--a2l-ink-600)' }}>
                  Motivo: {c.motivo}
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}
