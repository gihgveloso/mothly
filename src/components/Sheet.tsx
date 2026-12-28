import { useEffect, useRef, type ReactNode } from 'react'
import { Icon } from './Icon'

export function Sheet({ title, onClose, children }: { title: string; onClose(): void; children: ReactNode }) {
  const box = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = box.current
    if (dialog && !dialog.open) dialog.showModal()
  }, [])
  return (
    <dialog ref={box} className="sheet" aria-label={title} onClose={onClose}>
      {/* Only what is below scrolls: the way out is always in sight. */}
      <header className="row between">
        <h2>{title}</h2>
        <button type="button" className="round tiny" aria-label="Close" onClick={onClose}>
          <Icon name="Close" />
        </button>
      </header>
      <div className="stack sheet-body">{children}</div>
    </dialog>
  )
}
