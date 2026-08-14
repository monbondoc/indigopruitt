import { useState } from 'react'
import {
  IconCircle, IconCircleCheckFilled, IconDots, IconLoader2, IconPlus,
} from '@tabler/icons-react'
import { Sheet } from '@/components/Sheet'
import { useWeek } from '@/data/WeekContext'
import {
  useAddGroceryExtra, useClearGroceryChecks, useGroceryList, useRemoveGroceryExtra,
  useSetAisleRule, useToggleGroceryCheck,
} from '@/data/useGroceries'
import { weekHeading, weekRangeLabel } from '@/lib/dates'
import { AISLE_ORDER, type Aisle } from '@/lib/database.types'
import type { GroceryLine } from '@/lib/groceries'

export function GroceriesScreen() {
  const { weekStart, weekStartDate, isCurrentWeek } = useWeek()
  const { list, plannedCount, isLoading, error } = useGroceryList(weekStart)

  const toggleCheck = useToggleGroceryCheck(weekStart)
  const clearChecks = useClearGroceryChecks(weekStart)
  const addExtra = useAddGroceryExtra(weekStart)
  const removeExtra = useRemoveGroceryExtra(weekStart)
  const setAisleRule = useSetAisleRule()

  const [newItem, setNewItem] = useState('')
  const [addError, setAddError] = useState<string | null>(null)
  const [menuLine, setMenuLine] = useState<GroceryLine | null>(null)

  return (
    <div className="fadein">
      <div className="screen-head">
        <p className="screen-title serif">Groceries</p>
        <p className="screen-sub">
          {isCurrentWeek ? "From this week's plan" : `From ${weekRangeLabel(weekStartDate)}`}
          {plannedCount > 0 && ` · ${plannedCount} recipe${plannedCount === 1 ? '' : 's'}`}
          {!isCurrentWeek && ` · ${weekHeading(weekStartDate)}`}
        </p>

        <div className="groc-progress">
          <div className="groc-progress__head">
            <p>Shopping progress</p>
            <p className="groc-progress__pct">{list.percent}%</p>
          </div>
          <div
            className="groc-bar"
            role="progressbar"
            aria-valuenow={list.percent}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label="Shopping progress"
          >
            <div className="groc-bar__fill" style={{ width: `${list.percent}%` }} />
          </div>
          {list.done > 0 && (
            <button
              type="button"
              className="btn btn--small"
              style={{ padding: '0.4em 0', color: 'var(--ink-3)' }}
              onClick={() => clearChecks.mutate()}
            >
              Clear {list.done} tick{list.done === 1 ? '' : 's'}
            </button>
          )}
        </div>
      </div>

      <div className="groc-list">
        {isLoading && (
          <p className="center-fill">
            <IconLoader2 size={16} className="spin" /> Building your list…
          </p>
        )}

        {!isLoading && error != null && (
          <p className="empty">Couldn&rsquo;t build the list. Check your connection.</p>
        )}

        {!isLoading && !error && list.total === 0 && (
          <p className="empty">
            Plan some meals and the list builds itself. Anything low in the pantry lands here too.
          </p>
        )}

        {list.sections.map((section) => (
          <div key={section.aisle}>
            <p className="groc-section-title">{section.aisle}</p>
            <div className="groc-box">
              {section.lines.map((line) => (
                <div className={`groc-row${line.checked ? ' groc-row--done' : ''}`} key={line.key}>
                  <button
                    type="button"
                    className="groc-row__check row-tap"
                    aria-pressed={line.checked}
                    onClick={() =>
                      toggleCheck.mutate({ itemKey: line.key, checked: !line.checked })
                    }
                  >
                    <span className={`groc-row__icon${line.checked ? ' groc-row__icon--on' : ''}`}>
                      {line.checked ? (
                        <IconCircleCheckFilled size={19} />
                      ) : (
                        <IconCircle size={19} stroke={1.8} />
                      )}
                    </span>
                    <span className="groc-text">
                      {line.amountLabel && <span className="groc-amount">{line.amountLabel} </span>}
                      {line.label}
                      {line.hasEstimate && (
                        <>
                          {' '}
                          <span className="pill pill--tiny pill--est">est.</span>
                        </>
                      )}
                      {line.recipeNames.length > 1 && (
                        <>
                          {' '}
                          <span className="pill pill--tiny pill--count">
                            {line.recipeNames.length} recipes
                          </span>
                        </>
                      )}
                      {line.fromPantry && (
                        <>
                          {' '}
                          <span className="pill pill--tiny pill--est">pantry low</span>
                        </>
                      )}
                      {line.recipeNames.length > 0 && (
                        <span className="groc-sub">{line.recipeNames.join(' · ')}</span>
                      )}
                    </span>
                  </button>

                  <button
                    type="button"
                    className="groc-row__more"
                    aria-label={`Options for ${line.label}`}
                    onClick={() => setMenuLine(line)}
                  >
                    <IconDots size={16} stroke={2} />
                  </button>
                </div>
              ))}
            </div>
          </div>
        ))}

        <form
          className="groc-add"
          onSubmit={(event) => {
            event.preventDefault()
            if (!newItem.trim()) return
            setAddError(null)
            addExtra.mutate(
              { name: newItem.trim(), aisle: 'Pantry + other' },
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
            placeholder="Add something else"
            aria-label="Add an item to the list"
            onChange={(event) => setNewItem(event.target.value)}
          />
          <button
            type="submit"
            className="btn btn--primary btn--small"
            disabled={addExtra.isPending || !newItem.trim()}
            aria-label="Add item"
          >
            <IconPlus size={15} stroke={2.4} />
          </button>
        </form>
        {addError && <p className="error-note">{addError}</p>}
      </div>

      {/* Re-filing writes a personal aisle rule, so the fix sticks for every
          future week rather than just this one line. */}
      <Sheet
        open={menuLine !== null}
        onClose={() => setMenuLine(null)}
        title={menuLine?.label ?? ''}
        subtitle={
          menuLine?.recipeNames.length
            ? `For ${menuLine.recipeNames.join(', ')}. Move it and it stays moved next time.`
            : 'Move it and it stays moved next time.'
        }
      >
        <div className="sheet__list">
          {AISLE_ORDER.map((aisle) => (
            <button
              type="button"
              key={aisle}
              className={`pick-row${menuLine?.aisle === aisle ? ' pick-row--on' : ''}`}
              onClick={() => {
                if (!menuLine) return
                setAisleRule.mutate({ term: menuLine.key, aisle: aisle as Aisle })
                setMenuLine(null)
              }}
            >
              <p className="pick-row__name">{aisle}</p>
            </button>
          ))}
        </div>

        {menuLine?.extraId && (
          <button
            type="button"
            className="btn btn--danger"
            style={{ marginTop: '0.8em' }}
            onClick={() => {
              removeExtra.mutate(menuLine.extraId!)
              setMenuLine(null)
            }}
          >
            Remove from list
          </button>
        )}
      </Sheet>
    </div>
  )
}
