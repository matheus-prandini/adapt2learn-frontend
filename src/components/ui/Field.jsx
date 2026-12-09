import React, { useId } from 'react'

export function Label({ children, required, optional, htmlFor }) {
  return (
    <label className="a2l-label" htmlFor={htmlFor}>
      {children}
      {required && (
        <span className="a2l-label__req" aria-hidden="true">
          *
        </span>
      )}
      {optional && <span className="a2l-label__opt">(opcional)</span>}
    </label>
  )
}

/**
 * Campo com rótulo, controle e mensagem de apoio/erro. A mensagem fica ligada
 * ao controle (`aria-describedby`), e o erro marca `aria-invalid`. Com
 * `anunciarErro`, o erro é anunciado pelo leitor de tela quando aparece (#140):
 * use só onde o erro nasce de uma ação, nunca na abertura da tela.
 */
export default function Field({
  label,
  hint,
  error,
  required,
  optional,
  anunciarErro = false,
  children,
  className = '',
  style,
}) {
  const id = useId()
  const apoioId = `${id}-apoio`
  const temApoio = Boolean(error || hint)
  const control = React.isValidElement(children)
    ? React.cloneElement(children, {
        id: children.props.id || id,
        'aria-invalid': error ? true : children.props['aria-invalid'],
        'aria-describedby':
          [children.props['aria-describedby'], temApoio && apoioId].filter(Boolean).join(' ') ||
          undefined,
        className: ['a2l-input', error ? 'a2l-input--invalid' : '', children.props.className || '']
          .filter(Boolean)
          .join(' '),
      })
    : children

  return (
    <div className={`a2l-field ${className}`} style={style}>
      {label && (
        <Label htmlFor={id} required={required} optional={optional}>
          {label}
        </Label>
      )}
      {control}
      {error ? (
        <span
          id={apoioId}
          className="a2l-hint a2l-hint--error"
          role={anunciarErro ? 'alert' : undefined}
        >
          {error}
        </span>
      ) : hint ? (
        <span id={apoioId} className="a2l-hint">
          {hint}
        </span>
      ) : null}
    </div>
  )
}
