import { useHref, useNavigate } from 'react-router'
import { deveNavegarNaSpa } from '../utils/linkInterno'

/**
 * Link para outra rota da SPA, no lugar do <Link> do react-router nas telas
 * do aluno (front #118). O <Link> do react-router 7 traz o pré-carregamento do
 * modo framework (8 kB na carga inicial do aluno) que este app não usa. Aqui
 * é um <a> com href de verdade (abre em aba nova, leitor de tela anuncia como
 * link) que navega pela SPA no clique simples.
 *
 * @param {{ to: string, children: import('react').ReactNode, target?: string,
 *   onClick?: (e: import('react').MouseEvent<HTMLAnchorElement>) => void }
 *   & import('react').AnchorHTMLAttributes<HTMLAnchorElement>} props
 */
export default function LinkInterno({ to, children, onClick, target, ...resto }) {
  const href = useHref(to)
  const navigate = useNavigate()
  return (
    <a
      {...resto}
      href={href}
      target={target}
      onClick={evento => {
        onClick?.(evento)
        if (!deveNavegarNaSpa(evento, target)) return
        evento.preventDefault()
        navigate(to)
      }}
    >
      {children}
    </a>
  )
}
