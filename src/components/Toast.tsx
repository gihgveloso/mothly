export interface Notice {
  text: string
  undo?(): void
}

/** What just happened, with a way back. */
export function Toast({ problem, notice, onDismiss }: { problem: string; notice: Notice | null; onDismiss(): void }) {
  return (
    <div className="toast-area">
      {problem && <p role="alert" className="toast">{problem}</p>}
      <div role="status">
        {notice && (
          <div className="toast">
            <span>{notice.text}</span>
            {notice.undo && (
              <button type="button" className="quiet" onClick={() => {
                onDismiss()
                notice.undo?.()
              }}>
                Undo
              </button>
            )}
            <button type="button" className="quiet" aria-label="Dismiss" onClick={onDismiss}>×</button>
          </div>
        )}
      </div>
    </div>
  )
}
