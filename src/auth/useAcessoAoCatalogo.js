import { useEffect, useState } from 'react'
import { sondarMarcaDePlataforma } from '../api/papeis'
import { useProfile } from './ProfileContext'
import { acessoAoCatalogo, marcaPelaSonda, marcaPeloPerfil } from '../utils/catalogoDeJogos'

/**
 * Se esta conta altera o catálogo de jogos. Ver utils/catalogoDeJogos.js.
 * A marca vem do `/me`; só quando ele não a traz (backend anterior à
 * adapt2learn#233) a tela usa a sonda.
 * @returns {{ podeAlterar: boolean, carregando: boolean, aviso: string | null }}
 */
export function useAcessoAoCatalogo() {
  const { profile } = useProfile()
  const doPerfil = marcaPeloPerfil(profile)
  const precisaSondar = !!profile && doPerfil === null
  const [daSonda, setDaSonda] = useState(
    /** @type {import('../utils/catalogoDeJogos').Marca} */ (null)
  )

  useEffect(() => {
    if (!precisaSondar) return undefined
    let cancelado = false
    sondarMarcaDePlataforma().then(r => {
      if (!cancelado) setDaSonda(marcaPelaSonda(r))
    })
    return () => {
      cancelado = true
    }
  }, [precisaSondar])

  return acessoAoCatalogo(doPerfil ?? daSonda)
}
