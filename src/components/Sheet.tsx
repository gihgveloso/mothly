import { useEffect, useRef, type ReactNode } from 'react'
import { Icon } from './Icon'

interface Props {
  title: string
  onClose(): void
  /** Says no when closing now would lose something. */
  mayClose?(): boolean
  children: ReactNode
}

export function Sheet({ title, onClose, mayClose = () => true, children }: Props) {
  const box = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = box.current
    if (dialog && !dialog.open) dialog.showModal()
  }, [])
  return (
    <dialog
      ref={box}
      className="sheet"
      aria-label={title}
      onCancel={(e) => e.target === box.current && !mayClose() && e.preventDefault()}
      onClose={(e) => {
        if (e.target !== box.current) return
        // The browser closes it by itself on a second Escape.
        if (mayClose()) onClose()
        else box.current?.showModal()
      }}
    >
      {/* Only what is below scrolls: the way out is always in sight. */}
      <header className="row between">
        <h2>{title}</h2>
        <button type="button" className="round tiny" aria-label="Close" onClick={() => mayClose() && onClose()}>
          <Icon name="Close" />
        </button>
      </header>
      <div className="stack sheet-body">{children}</div>
    </dialog>
  )
}
