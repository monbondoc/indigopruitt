import { useState } from 'react'
import { IconLoader2, IconPlus } from '@tabler/icons-react'
import { ConfirmSheet, PromptSheet, Sheet } from '@/components/Sheet'
import {
  useAddPantryItem, useDeletePantryItem, usePantry, useRenamePantryItem,
  useTogglePantryLow,
} from '@/data/usePantry'
import type { PantryItem } from '@/lib/database.types'

export function PantryScreen() {
  const pantryQuery = usePantry()
  const toggleLow = useTogglePantryLow()
  const addItem = useAddPantryItem()
  const renameItem = useRenamePantryItem()
  const deleteItem = useDeletePantryItem()

  const [newItem, setNewItem] = useState('')
  const [addError, setAddError] = useState<string | null>(null)
  const [editing, setEditing] = useState<PantryItem | null>(null)
  const [renaming, setRenaming] = useState<PantryItem | null>(null)
  const [deleting, setDeleting] = useState<PantryItem | null>(null)
  const [renameError, setRenameError] = useState<string | null>(null)

  const items = pantryQuery.data ?? []
  const lowCount = items.filter((item) => item.is_low).length

  return (
    <div className="fadein">
      <div className="screen-head">
        <p className="screen-title serif">Pantry</p>
        <p className="screen-sub">
          Running low? It joins the grocery list.
          {lowCount > 0 && ` · ${lowCount} low`}
        </p>
      </div>

      {pantryQuery.isLoading ? (
        <p className="center-fill">
          <IconLoader2 size={16} className="spin" /> Loading pantry…
        </p>
      ) : (
        <div className="list-box">
          {items.length === 0 && (
            <p className="empty">
              Nothing here yet. Add the staples you keep on hand — flour, butter, soy sauce.
            </p>
          )}

          {items.map((item) => (
            <div className="pantry-row" key={item.id}>
              <button
                type="button"
                className="pantry-row__name row-tap"
                onClick={() => setEditing(item)}
              >
                {item.name}
              </button>
              <button
                type="button"
                className={`pantry-status${item.is_low ? ' pantry-status--low' : ''}`}
                aria-pressed={item.is_low}
                aria-label={`${item.name} is ${item.is_low ? 'running low' : 'stocked'}. Tap to change.`}
                onClick={() => toggleLow.mutate({ id: item.id, isLow: !item.is_low })}
              >
                {item.is_low ? 'Running low' : 'Stocked'}
              </button>
            </div>
          ))}
        </div>
      )}

      <div style={{ margin: '0 1.15em 1.4em' }}>
        <form
          className="groc-add"
          onSubmit={(event) => {
            event.preventDefault()
            if (!newItem.trim()) return
            setAddError(null)
            addItem.mutate(
              { name: newItem.trim() },
              {
                onSuccess: () => setNewItem(''),
                onError: (caught) => setAddError(caught.message),
              },
            )
          }}
        >
          <input
            className="field"
            value={newItem}
            placeholder="Add a staple"
            aria-label="Add a pantry item"
            onChange={(event) => setNewItem(event.target.value)}
          />
          <button
            type="submit"
            className="btn btn--primary btn--small"
            disabled={addItem.isPending || !newItem.trim()}
            aria-label="Add pantry item"
          >
            <IconPlus size={15} stroke={2.4} />
          </button>
        </form>
        {addError && <p className="error-note">{addError}</p>}
      </div>

      <Sheet
        open={editing !== null}
        onClose={() => setEditing(null)}
        title={editing?.name ?? ''}
        subtitle="Rename it, or take it out of the pantry."
      >
        <div className="sheet__actions">
          <button
            type="button"
            className="btn btn--ghost"
            onClick={() => { setRenaming(editing); setEditing(null); setRenameError(null) }}
          >
            Rename
          </button>
          <button
            type="button"
            className="btn btn--danger"
            onClick={() => { setDeleting(editing); setEditing(null) }}
          >
            Remove
          </button>
        </div>
      </Sheet>

      <PromptSheet
        open={renaming !== null}
        onClose={() => { setRenaming(null); setRenameError(null) }}
        title="Rename pantry item"
        initialValue={renaming?.name ?? ''}
        error={renameError}
        busy={renameItem.isPending}
        onSubmit={(name) => {
          setRenameError(null)
          renameItem.mutate(
            { id: renaming!.id, name },
            {
              onSuccess: () => setRenaming(null),
              onError: (caught) => setRenameError(caught.message),
            },
          )
        }}
      />

      <ConfirmSheet
        open={deleting !== null}
        onClose={() => setDeleting(null)}
        title={`Remove "${deleting?.name}"?`}
        subtitle="It stops tracking here and stops appearing on the grocery list when low."
        confirmLabel="Remove"
        busy={deleteItem.isPending}
        onConfirm={() => deleteItem.mutate(deleting!.id, { onSuccess: () => setDeleting(null) })}
      />
    </div>
  )
}
