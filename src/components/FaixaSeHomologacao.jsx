import React, { lazy, Suspense } from 'react'
import { mostrarFaixa } from '../utils/ambiente'

// Lazy: a faixa (e o formato de data dela) fica fora do bundle do aluno e só é
// baixada no build da homologação (front #154).
const FaixaDeAmbiente = lazy(() => import('./FaixaDeAmbiente'))

/** A faixa da homologação, ou nada (produção e qualquer outro build). */
export default function FaixaSeHomologacao({ ambiente, versao, buildEm }) {
  if (!mostrarFaixa(ambiente)) return null
  return (
    <Suspense fallback={null}>
      <FaixaDeAmbiente versao={versao} buildEm={buildEm} />
    </Suspense>
  )
}
