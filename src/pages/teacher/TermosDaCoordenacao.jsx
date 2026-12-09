import React, { useCallback, useEffect, useRef, useState } from 'react'
import { LuLock } from 'react-icons/lu'
import { lerTermosDaMinhaEscola } from '../../api/termosDaEscolaApi'
import { estadoDeAcesso } from '../../utils/acessoRestrito'
import { dataBr } from '../../utils/termosDaEscola'
import { Alert, Button, Card, EmptyState, Loader } from '../../components/ui'
import SectionTitle from '../admin/SectionTitle'

/**
 * Contrato e aviso aos responsáveis da própria escola, para a coordenação
 * (front #119, adapt2learn#333): só leitura. Quem registra é a equipe da
 * plataforma.
 */
export default function TermosDaCoordenacao() {
  const [termos, setTermos] = useState(null)
  const [acesso, setAcesso] = useState({ tipo: 'ok' })
  const vivo = useRef(true)

  const carregar = useCallback(() => {
    setTermos(null)
    setAcesso({ tipo: 'ok' })
    lerTermosDaMinhaEscola()
      .then(t => vivo.current && setTermos(t))
      .catch(erro => {
        if (!vivo.current) return
        setAcesso(estadoDeAcesso({ erro }, 'Não foi possível carregar o contrato da escola.'))
      })
  }, [])

  useEffect(() => {
    vivo.current = true
    carregar()
    return () => {
      vivo.current = false
    }
  }, [carregar])

  let corpo
  if (acesso.tipo === 'sem-permissao') {
    corpo = (
      <Card quiet>
        <EmptyState icon={<LuLock size={22} />} title="Só a coordenação da escola vê o contrato" />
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
  } else if (termos === null) {
    corpo = <Loader label="Carregando o contrato…" />
  } else if (!termos.registrado) {
    corpo = (
      <Alert tone="info">
        O contrato da escola ainda não foi registrado na plataforma. Fale com a equipe do
        Adapt2Learn.
      </Alert>
    )
  } else {
    corpo = (
      <dl className="a2l-termos" style={{ margin: 0, lineHeight: 1.7 }}>
        <div>
          <dt style={{ display: 'inline', fontWeight: 700 }}>Versão do contrato: </dt>
          <dd style={{ display: 'inline', margin: 0 }}>{termos.versaoContrato}</dd>
        </div>
        <div>
          <dt style={{ display: 'inline', fontWeight: 700 }}>Assinado em: </dt>
          <dd style={{ display: 'inline', margin: 0 }}>{dataBr(termos.assinadoEm)}</dd>
        </div>
        <div>
          <dt style={{ display: 'inline', fontWeight: 700 }}>Aviso aos responsáveis: </dt>
          <dd style={{ display: 'inline', margin: 0 }}>
            {termos.avisoAosResponsaveis ? 'feito' : 'ainda não feito'}
          </dd>
        </div>
      </dl>
    )
  }

  return (
    <>
      <SectionTitle>Contrato da escola</SectionTitle>
      <p className="a2l-hint" style={{ margin: '0 0 12px' }}>
        Registrado pela equipe da plataforma. Aqui é só para consulta.
      </p>
      {corpo}
    </>
  )
}
