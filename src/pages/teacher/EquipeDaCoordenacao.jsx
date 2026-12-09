import React, { useCallback, useEffect, useRef, useState } from 'react'
import { LuInbox, LuLock } from 'react-icons/lu'
import { listarMinhaEquipe } from '../../api/equipeApi'
import { estadoDeAcesso } from '../../utils/acessoRestrito'
import {
  ordemAlfabetica,
  quantosPendentes,
  rotuloDoEstado,
  rotuloDoPapel,
} from '../../utils/equipeDaEscola'
import { Alert, Badge, Button, Card, EmptyState, Loader } from '../../components/ui'
import SectionTitle from '../admin/SectionTitle'

const TOM_DO_PAPEL = {
  school_admin: 'brand',
  admin: 'brand',
  teacher: 'success',
  teacher_pending: 'neutral',
}

/**
 * Equipe da própria escola, para a coordenação (front #111, adapt2learn#319):
 * nome, papel e estado, sem e-mail e sem ação. Os pendentes se aprovam na
 * lista de professores pendentes, na mesma tela (`irParaPendentes`).
 */
export default function EquipeDaCoordenacao({ irParaPendentes }) {
  const [colegas, setColegas] = useState(null)
  const [acesso, setAcesso] = useState({ tipo: 'ok' })
  const vivo = useRef(true)

  const carregar = useCallback(() => {
    setColegas(null)
    setAcesso({ tipo: 'ok' })
    listarMinhaEquipe()
      .then(lista => vivo.current && setColegas(lista))
      .catch(erro => {
        if (!vivo.current) return
        setAcesso(estadoDeAcesso({ erro }, 'Não foi possível carregar a equipe da escola.'))
        setColegas([])
      })
  }, [])

  useEffect(() => {
    vivo.current = true
    carregar()
    return () => {
      vivo.current = false
    }
  }, [carregar])

  const pendentes = quantosPendentes(colegas)

  let corpo
  if (acesso.tipo === 'sem-permissao') {
    corpo = (
      <Card quiet>
        <EmptyState icon={<LuLock size={22} />} title="Só a coordenação da escola vê a equipe" />
      </Card>
    )
  } else if (acesso.tipo === 'erro') {
    corpo = (
      <Alert tone="error">
        {acesso.mensagem}{' '}
        <Button variant="ghost" size="sm" onClick={carregar}>
          Tentar de novo
        </Button>
      </Alert>
    )
  } else if (colegas === null) {
    corpo = <Loader label="Carregando a equipe…" />
  } else if (colegas.length === 0) {
    corpo = (
      <Card quiet>
        <EmptyState icon={<LuInbox size={22} />} title="Ninguém na equipe ainda" />
      </Card>
    )
  } else {
    corpo = (
      <>
        {pendentes > 0 && (
          <Alert tone="info" style={{ marginBottom: 14 }}>
            {pendentes === 1
              ? '1 professor espera aprovação.'
              : `${pendentes} professores esperam aprovação.`}{' '}
            <Button variant="ghost" size="sm" onClick={irParaPendentes}>
              Ver pendentes
            </Button>
          </Alert>
        )}
        <div className="a2l-table-wrap">
          <table className="a2l-table">
            <thead>
              <tr>
                <th>Nome</th>
                <th>Papel</th>
                <th>Situação</th>
              </tr>
            </thead>
            <tbody>
              {ordemAlfabetica(colegas).map((c, i) => (
                <tr key={`${c.nome || ''}-${i}`}>
                  <td>{c.nome || '—'}</td>
                  <td>
                    <Badge tone={TOM_DO_PAPEL[c.papel] || 'neutral'}>
                      {rotuloDoPapel(c.papel)}
                    </Badge>
                  </td>
                  <td>{rotuloDoEstado(c.estado)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </>
    )
  }

  return (
    <>
      <SectionTitle>Equipe da escola</SectionTitle>
      {corpo}
    </>
  )
}
