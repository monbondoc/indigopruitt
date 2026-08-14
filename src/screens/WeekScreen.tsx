import { useMemo, useState } from 'react'
import {
  IconChevronLeft, IconChevronRight, IconLoader2, IconPlus, IconSearch, IconX,
} from '@tabler/icons-react'
import { Sheet } from '@/components/Sheet'
import { useWeek } from '@/data/WeekContext'
import { usePlan, useSetPlanDay } from '@/data/usePlan'
import { useRecipeCards } from '@/data/useRecipes'
import {
  formatCookTime, isSameDay, shortDayName, today, toIsoDate, weekDays, weekHeading,
  weekRangeLabel, type IsoDate,
} from '@/lib/dates'
import { recipeIcon } from '@/lib/theme'
import type { RecipeCard } from '@/lib/database.types'

export function WeekScreen() {
  const { weekStart, weekStartDate, shiftWeek, isCurrentWeek, goToCurrentWeek } = useWeek()
  const planQuery = usePlan(weekStart)
  const recipesQuery = useRecipeCards()
  const setPlanDay = useSetPlanDay(weekStart)

  const [picking, setPicking] = useState<IsoDate | null>(null)

  const days = useMemo(() => weekDays(weekStartDate), [weekStartDate])
  const recipeById = useMemo(
    () => new Map((recipesQuery.data ?? []).map((r) => [r.id, r])),
    [recipesQuery.data],
  )
  const planByDate = useMemo(() => {
    const map = new Map<string, string>()
    for (const entry of planQuery.data ?? []) map.set(entry.plan_date, entry.recipe_id)
    return map
  }, [planQuery.data])

  return (
    <div className="fadein">
      <div className="screen-head">
        <p className="screen-title serif">{weekHeading(weekStartDate)}</p>

        <div className="week-nav">
          <button type="button" aria-label="Previous week" onClick={() => shiftWeek(-1)}>
            <IconChevronLeft size={16} stroke={2} />
          </button>
          <p className="screen-sub" style={{ margin: 0, textAlign: 'center', flex: 1 }}>
            {weekRangeLabel(weekStartDate)} · Tap a day to plan it
          </p>
          <button type="button" aria-label="Next week" onClick={() => shiftWeek(1)}>
            <IconChevronRight size={16} stroke={2} />
          </button>
        </div>

        {!isCurrentWeek && (
          <button
            type="button"
            className="btn btn--ghost btn--small"
            style={{ marginBottom: '0.7em' }}
            onClick={goToCurrentWeek}
          >
            Back to this week
          </button>
        )}
      </div>

      <div className="list-box">
        {days.map((day) => {
          const iso = toIsoDate(day)
          const recipeId = planByDate.get(iso)
          const recipe = recipeId ? recipeById.get(recipeId) : undefined
          const isToday = isSameDay(day, today())
          const Icon = recipe ? recipeIcon(recipe.icon) : null

          return (
            <div className="week-row" key={iso}>
              <div className={`day-badge${isToday ? ' day-badge--today' : ''}`}>
                <p>{shortDayName(day)}</p>
                <p>{day.getDate()}</p>
              </div>

              {recipe && Icon ? (
                <>
                  <div className="week-thumb" style={{ background: recipe.cover_gradient }}>
                    <Icon size={15} stroke={1.7} />
                  </div>
                  <button
                    type="button"
                    className="week-meal row-tap"
                    onClick={() => setPicking(iso)}
                  >
                    <p className="week-meal__name">{recipe.name}</p>
                    <p className="week-meal__meta">
                      {formatCookTime(recipe.time_minutes)}
                      {recipe.dish_name ? ` · ${recipe.dish_name}` : ''}
                    </p>
                  </button>
                  <button
                    type="button"
                    className="week-clear row-tap"
                    aria-label={`Clear ${shortDayName(day)}`}
                    onClick={() => setPlanDay.mutate({ date: iso, recipeId: null })}
                  >
                    <IconX size={15} stroke={2} />
                  </button>
                </>
              ) : recipeId && recipesQuery.isLoading ? (
                <div className="skeleton" style={{ flex: 1, height: '2em' }} />
              ) : (
                <button
                  type="button"
                  className="week-empty row-tap"
                  onClick={() => setPicking(iso)}
                >
                  <IconPlus size={14} stroke={2.2} />
                  <span>Plan this day</span>
                </button>
              )}
            </div>
          )
        })}
      </div>

      {planQuery.error && (
        <p className="empty">Couldn&rsquo;t load the plan. Check your connection.</p>
      )}

      <RecipePickerSheet
        open={picking !== null}
        date={picking}
        recipes={recipesQuery.data ?? []}
        loading={recipesQuery.isLoading}
        currentRecipeId={picking ? planByDate.get(picking) ?? null : null}
        onClose={() => setPicking(null)}
        onPick={(recipeId) => {
          setPlanDay.mutate({ date: picking!, recipeId })
          setPicking(null)
        }}
      />
    </div>
  )
}

/** Replaces the mockup's random pick with an actual chooser. */
function RecipePickerSheet({
  open,
  date,
  recipes,
  loading,
  currentRecipeId,
  onClose,
  onPick,
}: {
  open: boolean
  date: IsoDate | null
  recipes: RecipeCard[]
  loading: boolean
  currentRecipeId: string | null
  onClose: () => void
  onPick: (recipeId: string | null) => void
}) {
  const [query, setQuery] = useState('')

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase()
    if (!needle) return recipes
    return recipes.filter((r) => r.name.toLowerCase().includes(needle))
  }, [recipes, query])

  const label = date
    ? new Date(`${date}T00:00:00`).toLocaleDateString(undefined, {
        weekday: 'long',
        month: 'short',
        day: 'numeric',
      })
    : ''

  return (
    <Sheet open={open} onClose={onClose} title={`Plan ${label}`} subtitle="Pick what you're cooking.">
      <div className="search" style={{ marginBottom: '0.7em' }}>
        <IconSearch size={15} stroke={2} color="var(--ink-3)" />
        <input
          type="search"
          value={query}
          placeholder="Search recipes"
          aria-label="Search recipes"
          onChange={(event) => setQuery(event.target.value)}
        />
      </div>

      <div className="sheet__list">
        {loading && (
          <p className="center-fill">
            <IconLoader2 size={16} className="spin" /> Loading…
          </p>
        )}

        {!loading && filtered.length === 0 && (
          <p className="empty">
            {recipes.length === 0 ? 'No recipes yet — add one first.' : 'Nothing matches that.'}
          </p>
        )}

        {filtered.map((recipe) => {
          const Icon = recipeIcon(recipe.icon)
          const selected = recipe.id === currentRecipeId
          return (
            <button
              type="button"
              key={recipe.id}
              className={`pick-row${selected ? ' pick-row--on' : ''}`}
              onClick={() => onPick(recipe.id)}
            >
              <div className="pick-row__thumb" style={{ background: recipe.cover_gradient }}>
                <Icon size={14} stroke={1.7} />
              </div>
              <div style={{ minWidth: 0, flex: 1 }}>
                <p className="pick-row__name">{recipe.name}</p>
                <p className="pick-row__meta">
                  {formatCookTime(recipe.time_minutes)}
                  {recipe.dish_name ? ` · ${recipe.dish_name}` : ''}
                </p>
              </div>
            </button>
          )
        })}
      </div>

      {currentRecipeId && (
        <button
          type="button"
          className="btn btn--ghost"
          style={{ marginTop: '0.8em' }}
          onClick={() => onPick(null)}
        >
          Clear this day
        </button>
      )}
    </Sheet>
  )
}
