import { IconPencil, IconX } from '@tabler/icons-react'
import type { Category } from '@/lib/database.types'

/**
 * One filter axis (Type or Dish).
 *
 * Selection styling follows the mockup: with no filter set every chip reads at
 * full strength; once one is chosen the others fade back and the active one
 * takes an inset ring.
 *
 * Editing sits behind an explicit manage toggle. The mockup only offered it on
 * user-added chips via a permanent "x", but here every chip is a real row and
 * a row of delete buttons next to a row of filters is easy to hit by mistake.
 */
export function ChipRow({
  label,
  items,
  activeId,
  onSelect,
  onAdd,
  managing,
  onToggleManage,
  onEdit,
  colored,
}: {
  label: string
  items: Category[]
  activeId: string
  onSelect: (id: string) => void
  onAdd: () => void
  managing: boolean
  onToggleManage: () => void
  onEdit: (category: Category) => void
  colored: boolean
}) {
  const noneSelected = activeId === 'all'

  return (
    <>
      <p className="label-caps">{label}</p>
      <div className="chiprow" role="group" aria-label={`Filter by ${label.toLowerCase()}`}>
        <button
          type="button"
          className={`chip chip--all${noneSelected ? ' chip--on' : ''}`}
          onClick={() => onSelect('all')}
          aria-pressed={noneSelected}
        >
          All
        </button>

        {items.map((item) => {
          const selected = activeId === item.id
          const dimmed = !noneSelected && !selected
          const style = colored
            ? { background: item.bg_color, color: item.fg_color, borderColor: 'transparent' }
            : undefined

          return (
            <button
              key={item.id}
              type="button"
              className={`chip${dimmed ? ' chip--dim' : ''}${selected ? ' chip--selected' : ''}`}
              style={style}
              onClick={() => (managing ? onEdit(item) : onSelect(selected ? 'all' : item.id))}
              aria-pressed={selected}
            >
              {item.name}
              {managing && (
                <span className="chip__x" aria-hidden="true">
                  <IconX size={11} stroke={2.5} />
                </span>
              )}
            </button>
          )
        })}

        <button type="button" className="chip chip--add" onClick={onAdd}>
          + Add
        </button>
        <button
          type="button"
          className={`chip${managing ? ' chip--selected' : ''}`}
          onClick={onToggleManage}
          aria-pressed={managing}
          aria-label={managing ? `Done editing ${label}` : `Edit ${label} categories`}
        >
          {managing ? 'Done' : <IconPencil size={13} stroke={2} />}
        </button>
      </div>
    </>
  )
}
