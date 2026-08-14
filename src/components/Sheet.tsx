import { useEffect, useId, useRef, useState } from 'react'
import type { ReactNode } from 'react'

/**
 * Bottom sheet, sized to the phone screen rather than the browser window.
 *
 * The mockup used window.prompt / window.confirm as placeholders and said so
 * in the copy ("in the real app this is a proper edit sheet"). This is that.
 */
export function Sheet({
  open,
  onClose,
  title,
  subtitle,
  children,
}: {
  open: boolean
  onClose: () => void
  title: string
  subtitle?: ReactNode
  children: ReactNode
}) {
  const titleId = useId()
  const panelRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.stopPropagation()
        onClose()
      }
    }

    document.addEventListener('keydown', onKeyDown)
    // Move focus into the sheet so keyboard and screen-reader users land here.
    panelRef.current?.focus()
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [open, onClose])

  if (!open) return null

  return (
    <div className="sheet" role="dialog" aria-modal="true" aria-labelledby={titleId}>
      <div className="sheet__backdrop" onClick={onClose} />
      <div className="sheet__panel" ref={panelRef} tabIndex={-1}>
        <div className="sheet__grip" />
        <p className="sheet__title serif" id={titleId}>
          {title}
        </p>
        {subtitle && <p className="sheet__sub">{subtitle}</p>}
        {children}
      </div>
    </div>
  )
}

export function ConfirmSheet({
  open,
  onClose,
  onConfirm,
  title,
  subtitle,
  confirmLabel = 'Delete',
  danger = true,
  busy = false,
}: {
  open: boolean
  onClose: () => void
  onConfirm: () => void
  title: string
  subtitle?: ReactNode
  confirmLabel?: string
  danger?: boolean
  busy?: boolean
}) {
  return (
    <Sheet open={open} onClose={onClose} title={title} subtitle={subtitle}>
      <div className="sheet__actions">
        <button type="button" className="btn btn--ghost" onClick={onClose} disabled={busy}>
          Cancel
        </button>
        <button
          type="button"
          className={danger ? 'btn btn--danger' : 'btn btn--primary'}
          onClick={onConfirm}
          disabled={busy}
        >
          {confirmLabel}
        </button>
      </div>
    </Sheet>
  )
}

/** Single-field sheet — the replacement for window.prompt. */
export function PromptSheet({
  open,
  onClose,
  onSubmit,
  title,
  subtitle,
  initialValue = '',
  placeholder,
  submitLabel = 'Save',
  error,
  busy = false,
}: {
  open: boolean
  onClose: () => void
  onSubmit: (value: string) => void
  title: string
  subtitle?: ReactNode
  initialValue?: string
  placeholder?: string
  submitLabel?: string
  error?: string | null
  busy?: boolean
}) {
  const [value, setValue] = useState(initialValue)
  const inputRef = useRef<HTMLInputElement>(null)

  // Reset to the incoming value each time the sheet opens, so reopening it on
  // a different row doesn't show the previous row's text.
  useEffect(() => {
    if (open) {
      setValue(initialValue)
      const timer = window.setTimeout(() => inputRef.current?.focus(), 60)
      return () => window.clearTimeout(timer)
    }
  }, [open, initialValue])

  return (
    <Sheet open={open} onClose={onClose} title={title} subtitle={subtitle}>
      <form
        onSubmit={(event) => {
          event.preventDefault()
          if (value.trim()) onSubmit(value.trim())
        }}
      >
        <input
          ref={inputRef}
          className="field"
          value={value}
          placeholder={placeholder}
          onChange={(event) => setValue(event.target.value)}
        />
        {error && <p className="error-note">{error}</p>}
        <div className="sheet__actions">
          <button type="button" className="btn btn--ghost" onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button type="submit" className="btn btn--primary" disabled={busy || !value.trim()}>
            {submitLabel}
          </button>
        </div>
      </form>
    </Sheet>
  )
}
