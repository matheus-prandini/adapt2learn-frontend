import React, { useEffect, useRef, useState } from 'react'
import { LuSchool } from 'react-icons/lu'
import {
  catalogoDaEscola,
  gravarOferta,
  lerOfertaConfigurada,
} from '../../api/ofertaDaCoordenacaoApi'
import {
  FRASE_DO_ESTUDO,
  alternarItem,
  escolherTodos,
  estaMarcado,
  fraseDoEfeito,
  mensagemDaOferta,
  modoDaSecao,
  mudouAOferta,
  opcoesDaSecao,
  problemasDaOferta,
} from '../../utils/ofertaDaCoordenacao'
import { Alert, Button, CardHeader, ConfirmDialog, Loader } from '../../components/ui'

const TITULOS = {
  jogos: { titulo: 'Jogos', todos: 'Todos os jogos', vazio: 'Nenhum jogo no catálogo.' },
  disciplinas: {
    titulo: 'Disciplinas',
    todos: 'Todas as disciplinas',
    vazio: 'Nenhuma disciplina ainda: elas vêm dos documentos e do banco de palavras.',
  },
  subareas: {
    titulo: 'Subáreas',
    todos: 'Todas as subáreas',
    vazio: 'Nenhuma subárea ainda: elas vêm dos documentos e do banco de palavras.',
  },
}

/**
 * "O que os alunos veem" (front #145, parte A; adapt2learn#363): a
 * coordenação escolhe jogos, disciplinas e subáreas da própria escola. Escola
 * com estudo abre só para leitura. As regras estão em utils/ofertaDaCoordenacao.js.
 */
export default function OfertaDaCoordenacao({ profile }) {
  const escola = profile?.school_id || ''
  const [gravada, setGravada] = useState(null)
  const [selecao, setSelecao] = useState(null)
  const [opcoes, setOpcoes] = useState(null)
  const [comEstudo, setComEstudo] = useState(false)
  const [erroDaLeitura, setErroDaLeitura] = useState('')
  const [problemas, setProblemas] = useState({})
  const [confirmando, setConfirmando] = useState(false)
  const [gravando, setGravando] = useState(false)
  const [erro, setErro] = useState('')
  const [aviso, setAviso] = useState('')
  const vivo = useRef(true)

  useEffect(() => {
    vivo.current = true
    return () => {
      vivo.current = false
    }
  }, [])

  useEffect(() => {
    if (!escola) return
    Promise.all([lerOfertaConfigurada(), catalogoDaEscola(escola)])
      .then(([oferta, base]) => {
        if (!vivo.current) return
        const { comEstudo: estudo, ...sel } = oferta
        setGravada(sel)
        setSelecao(sel)
        setComEstudo(estudo)
        setOpcoes(opcoesDaSecao(base, sel))
      })
      .catch(err => {
        if (vivo.current) setErroDaLeitura(err?.message || 'Não foi possível ler a oferta.')
      })
  }, [escola])

  const modo = modoDaSecao(profile, comEstudo)

  const cabecalho = (
    <CardHeader
      icon={<LuSchool size={18} />}
      title="O que os alunos veem"
      subtitle="Escolha os jogos, as disciplinas e as subáreas que os alunos da escola podem escolher."
    />
  )

  if (!escola) {
    return (
      <>
        {cabecalho}
        <Alert tone="info">Seu perfil não tem escola.</Alert>
      </>
    )
  }
  if (erroDaLeitura) {
    return (
      <>
        {cabecalho}
        <Alert tone="error">{erroDaLeitura}</Alert>
      </>
    )
  }
  if (!selecao || !opcoes) {
    return (
      <>
        {cabecalho}
        <Loader label="Carregando a oferta…" />
      </>
    )
  }

  const leitura = modo !== 'edicao'
  const mudou = mudouAOferta(gravada, selecao)

  const mudar = nova => {
    setSelecao(nova)
    setProblemas({})
    setAviso('')
    setErro('')
  }

  const pedirConfirmacao = () => {
    const p = problemasDaOferta(selecao)
    setProblemas(p)
    if (Object.keys(p).length === 0) setConfirmando(true)
  }

  const gravar = async () => {
    setGravando(true)
    setErro('')
    try {
      const { comEstudo: estudo, ...sel } = await gravarOferta(selecao)
      if (!vivo.current) return
      setGravada(sel)
      setSelecao(sel)
      setComEstudo(estudo)
      setAviso('Pronto. Os alunos já veem a escolha nova na próxima vez que abrirem os jogos.')
    } catch (e) {
      if (!vivo.current) return
      setErro(mensagemDaOferta(e))
      if (mensagemDaOferta(e) === FRASE_DO_ESTUDO) setComEstudo(true)
    } finally {
      if (vivo.current) {
        setGravando(false)
        setConfirmando(false)
      }
    }
  }

  return (
    <>
      {cabecalho}
      {leitura && (
        <Alert tone="info" style={{ marginBottom: 16 }}>
          {FRASE_DO_ESTUDO}
        </Alert>
      )}

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
          gap: 16,
          alignItems: 'start',
        }}
      >
        {['jogos', 'disciplinas', 'subareas'].map(tipo => (
          <ListaDoTipo
            key={tipo}
            tipo={tipo}
            itens={
              tipo === 'jogos'
                ? opcoes.jogos.map(j => ({ valor: j.id, rotulo: j.nome }))
                : opcoes[tipo].map(v => ({ valor: v, rotulo: v }))
            }
            selecao={selecao}
            leitura={leitura || gravando}
            problema={problemas[tipo]}
            aoMudar={mudar}
          />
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

      {!leitura && (
        <div style={{ display: 'flex', gap: 8, marginTop: 16, flexWrap: 'wrap' }}>
          <Button onClick={pedirConfirmacao} disabled={!mudou || gravando}>
            Salvar
          </Button>
          {mudou && (
            <Button variant="ghost" onClick={() => mudar(gravada)} disabled={gravando}>
              Desfazer
            </Button>
          )}
        </div>
      )}

      <ConfirmDialog
        open={confirmando}
        title="Mudar o que os alunos veem?"
        message={fraseDoEfeito(selecao)}
        confirmLabel="Salvar"
        busy={gravando}
        onConfirm={gravar}
        onCancel={() => setConfirmando(false)}
      />
    </>
  )
}

function ListaDoTipo({ tipo, itens, selecao, leitura, problema, aoMudar }) {
  const { titulo, todos, vazio } = TITULOS[tipo]
  const idDoErro = `oferta-${tipo}-erro`
  const tudo = selecao[tipo] === null
  return (
    <fieldset
      aria-invalid={problema ? true : undefined}
      aria-describedby={problema ? idDoErro : undefined}
      style={{ border: '1px solid var(--a2l-line-soft)', borderRadius: 12, padding: 12, margin: 0 }}
    >
      <legend style={{ fontWeight: 700, padding: '0 4px' }}>{titulo}</legend>
      <label style={{ display: 'flex', gap: 8, alignItems: 'center', fontWeight: 600 }}>
        <input
          type="checkbox"
          checked={tudo}
          disabled={leitura}
          onChange={e => aoMudar(escolherTodos(selecao, tipo, e.target.checked))}
        />
        {todos}
      </label>
      {itens.length === 0 ? (
        <p
          style={{ margin: '8px 0 0', color: 'var(--a2l-ink-600)', fontSize: 'var(--a2l-text-sm)' }}
        >
          {vazio}
        </p>
      ) : (
        <ul
          style={{
            listStyle: 'none',
            margin: '8px 0 0',
            padding: 0,
            display: 'grid',
            gap: 6,
            maxHeight: 240,
            overflowY: 'auto',
          }}
        >
          {itens.map(item => (
            <li key={item.valor}>
              <label style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <input
                  type="checkbox"
                  checked={estaMarcado(selecao, tipo, item.valor)}
                  disabled={leitura || tudo}
                  onChange={() => aoMudar(alternarItem(selecao, tipo, item.valor))}
                />
                {item.rotulo}
              </label>
            </li>
          ))}
        </ul>
      )}
      {problema && (
        <p
          id={idDoErro}
          role="alert"
          style={{
            margin: '8px 0 0',
            color: 'var(--a2l-alert-error-fg)',
            fontSize: 'var(--a2l-text-sm)',
          }}
        >
          {problema}
        </p>
      )}
    </fieldset>
  )
}
