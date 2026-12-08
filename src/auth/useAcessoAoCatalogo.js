import { useEffect, useState } from 'react'
import { sondarMarcaDePlataforma } from '../api/papeis'
import { acessoAoCatalogo, marcaPelaSonda } from '../utils/catalogoDeJogos'

/**
 * Se esta conta altera o catálogo de jogos. Ver utils/catalogoDeJogos.js.
 * @returns {{ podeAlterar: boolean, carregando: boolean, aviso: string | null }}
 */
export function useAcessoAoCatalogo() {
  const [marca, setMarca] = useState(/** @type {import('../utils/catalogoDeJogos').Marca} */ (null))

  useEffect(() => {
    let cancelado = false
    sondarMarcaDePlataforma().then(r => {
      if (!cancelado) setMarca(marcaPelaSonda(r))
    })
    return () => {
      cancelado = true
    }
  }, [])

  return acessoAoCatalogo(marca)
}
