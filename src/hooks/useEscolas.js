import { useEffect, useState } from 'react'
import { escolasDoCadastro } from '../api/schoolsApi'

/**
 * As escolas do cadastro, vindas da API (#33). `erro` é a mensagem para mostrar
 * quando a lista não veio: não há lista fixa de reserva.
 * @returns {{ escolas: { id: string, nome: string }[], carregando: boolean, erro: string }}
 */
export function useEscolas() {
  const [estado, setEstado] = useState({ escolas: [], carregando: true, erro: '' })
  useEffect(() => {
    let vivo = true
    escolasDoCadastro()
      .then(escolas => {
        if (vivo) setEstado({ escolas, carregando: false, erro: '' })
      })
      .catch(err => {
        if (vivo) setEstado({ escolas: [], carregando: false, erro: err.message })
      })
    return () => {
      vivo = false
    }
  }, [])
  return estado
}
