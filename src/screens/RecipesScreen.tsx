import { useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { IconCheck, IconClock, IconLoader2, IconSearch } from '@tabler/icons-react'
import { AccountButton } from '@/components/AccountButton'
import { ChipRow } from '@/components/ChipRow'
import { ConfirmSheet, PromptSheet, Sheet } from '@/components/Sheet'
import {
  splitCategories, useCategories, useCategoryUsage, useCreateCategory,
  useDeleteCategory, useRenameCategory,
} from '@/data/useCategories'
import { useRecipeCards } from '@/data/useRecipes'
import { formatCookTime, longDateLabel, today } from '@/lib/dates'
import { recipeIcon, TYPE_CHIP } from '@/lib/theme'
import type { Category, CategoryKind, RecipeCard } from '@/lib/database.types'

export function RecipesScreen() {
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()

  // Filters live in the URL so stepping into a recipe and back keeps them,
  // and so a filtered view is a real, linkable place.
  const search = params.get('q') ?? ''
  const typeFilter = params.get('type') ?? 'all'
  const dishFilter = params.get('dish') ?? 'all'

  function setParam(key: string, value: string) {
    const next = new URLSearchParams(params)
    if (!value || value === 'all') next.delete(key)
    else next.set(key, value)
    setParams(next, { replace: true })
  }

  const categoriesQuery = useCategories()
  const recipesQuery = useRecipeCards()
  const { types, dishes } = splitCategories(categoriesQuery.data)

  const [managing, setManaging] = useState<CategoryKind | null>(null)
  const [adding, setAdding] = useState<CategoryKind | null>(null)
  const [editing, setEditing] = useState<Category | null>(null)
  const [renaming, setRenaming] = useState<Category | null>(null)
  const [deleting, setDeleting] = useState<{ category: Category; usage: number } | null>(null)
  const [formError, setFormError] = useState<string | null>(null)

  const createCategory = useCreateCategory()
  const renameCategory = useRenameCategory()
  const deleteCategory = useDeleteCategory()
  const categoryUsage = useCategoryUsage()

  const visible = useMemo(() => {
    const needle = search.trim().toLowerCase()
    return (recipesQuery.data ?? []).filter((recipe) => {
      if (needle && !recipe.name.toLowerCase().includes(needle)) return false
      if (typeFilter !== 'all' && recipe.type_id !== typeFilter) return false
      if (dishFilter !== 'all' && recipe.dish_id !== dishFilter) return false
      return true
    })
  }, [recipesQuery.data, search, typeFilter, dishFilter])

  const comboLabel = useMemo(() => {
    const parts: string[] = []
    const type = types.find((c) => c.id === typeFilter)
    const dish = dishes.find((c) => c.id === dishFilter)
    if (type) parts.push(type.name)
    if (dish) parts.push(dish.name)
    return parts.length > 0 ? parts.join(' + ') : null
  }, [types, dishes, typeFilter, dishFilter])

  async function openDelete(category: Category) {
    setEditing(null)
    const usage = await categoryUsage.mutateAsync(category.id).catch(() => 0)
    setDeleting({ category, usage })
  }

  return (
    <div className="fadein">
      <div className="rec-head">
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.6em' }}>
          <p className="rec-date">{longDateLabel(today())}</p>
          <AccountButton />
        </div>
        <p className="rec-title serif">
          What are we
          <br />
          cooking, Marie?
        </p>

        <div className="search">
          <IconSearch size={16} stroke={2} color="var(--ink-3)" />
          <input
            type="search"
            value={search}
            placeholder="Search recipes"
            aria-label="Search recipes"
            onChange={(event) => setParam('q', event.target.value)}
          />
        </div>

        <ChipRow
          label="Type"
          items={types}
          activeId={typeFilter}
          colored={false}
          onSelect={(id) => setParam('type', id)}
          onAdd={() => { setFormError(null); setAdding('type') }}
          managing={managing === 'type'}
          onToggleManage={() => setManaging((m) => (m === 'type' ? null : 'type'))}
          onEdit={setEditing}
        />

        <ChipRow
          label="Dish"
          items={dishes}
          activeId={dishFilter}
          colored
          onSelect={(id) => setParam('dish', id)}
          onAdd={() => { setFormError(null); setAdding('dish') }}
          managing={managing === 'dish'}
          onToggleManage={() => setManaging((m) => (m === 'dish' ? null : 'dish'))}
          onEdit={setEditing}
        />
      </div>

      <div className="countline">
        <p>
          {recipesQuery.isLoading
            ? 'Loading…'
            : `${visible.length} recipe${visible.length === 1 ? '' : 's'}`}
          {comboLabel ? ` · ${comboLabel}` : ''}
        </p>
        <button type="button" onClick={() => navigate('/recipes/new')}>
          + Add recipe
        </button>
      </div>

      <div className="cardgrid">
        {recipesQuery.isLoading &&
          [0, 1, 2, 3].map((n) => <div key={n} className="skeleton" style={{ height: '10.5em' }} />)}

        {!recipesQuery.isLoading &&
          visible.map((recipe) => (
            <RecipeGridCard
              key={recipe.id}
              recipe={recipe}
              onOpen={() => navigate(`/recipes/${recipe.id}`)}
            />
          ))}
      </div>

      {recipesQuery.error && (
        <p className="empty">Couldn&rsquo;t load your recipes. Check your connection and pull again.</p>
      )}

      {!recipesQuery.isLoading && !recipesQuery.error && visible.length === 0 && (
        <p className="empty">
          {(recipesQuery.data ?? []).length === 0
            ? 'No recipes yet. Add the first one and the week plan and grocery list follow from it.'
            : `Nothing in ${comboLabel ?? 'this search'} yet. Clear a filter or two.`}
        </p>
      )}

      {/* --- category sheets ------------------------------------------------ */}

      <PromptSheet
        open={adding !== null}
        onClose={() => { setAdding(null); setFormError(null) }}
        title={adding === 'dish' ? 'New Dish category' : 'New Type category'}
        subtitle={
          adding === 'dish'
            ? 'Dish chips get their own colour, picked for you.'
            : 'Types are the coarse buckets — breakfast, dinner, slow cooker.'
        }
        placeholder={adding === 'dish' ? 'Pork' : 'Meal prep'}
        submitLabel="Add"
        error={formError}
        busy={createCategory.isPending}
        onSubmit={(name) => {
          setFormError(null)
          createCategory.mutate(
            { kind: adding!, name },
            {
              onSuccess: () => setAdding(null),
              onError: (error) => setFormError(error.message),
            },
          )
        }}
      />

      <Sheet
        open={editing !== null}
        onClose={() => setEditing(null)}
        title={editing?.name ?? ''}
        subtitle="Rename it, or remove it from the filter row."
      >
        <div className="sheet__actions">
          <button
            type="button"
            className="btn btn--ghost"
            onClick={() => { setRenaming(editing); setEditing(null); setFormError(null) }}
          >
            Rename
          </button>
          <button
            type="button"
            className="btn btn--danger"
            onClick={() => editing && openDelete(editing)}
            disabled={categoryUsage.isPending}
          >
            {categoryUsage.isPending ? <IconLoader2 size={15} className="spin" /> : 'Delete'}
          </button>
        </div>
      </Sheet>

      <PromptSheet
        open={renaming !== null}
        onClose={() => { setRenaming(null); setFormError(null) }}
        title="Rename category"
        initialValue={renaming?.name ?? ''}
        error={formError}
        busy={renameCategory.isPending}
        onSubmit={(name) => {
          setFormError(null)
          renameCategory.mutate(
            { id: renaming!.id, name },
            {
              onSuccess: () => setRenaming(null),
              onError: (error) => setFormError(error.message),
            },
          )
        }}
      />

      <ConfirmSheet
        open={deleting !== null}
        onClose={() => setDeleting(null)}
        title={`Delete "${deleting?.category.name}"?`}
        subtitle={
          deleting && deleting.usage > 0
            ? `${deleting.usage} recipe${deleting.usage === 1 ? '' : 's'} still ${
                deleting.usage === 1 ? 'uses' : 'use'
              } this tag. ${
                deleting.usage === 1 ? 'It' : 'They'
              } will keep everything else — just this chip comes off.`
            : 'Nothing is using it, so this is a clean removal.'
        }
        confirmLabel="Delete"
        busy={deleteCategory.isPending}
        onConfirm={() =>
          deleteCategory.mutate(deleting!.category.id, { onSuccess: () => setDeleting(null) })
        }
      />
    </div>
  )
}

function RecipeGridCard({ recipe, onOpen }: { recipe: RecipeCard; onOpen: () => void }) {
  const Icon = recipeIcon(recipe.icon)

  return (
    <button type="button" className="rcard card" onClick={onOpen}>
      <div className="rcard__cover" style={{ background: recipe.cover_gradient }}>
        <Icon size={26} stroke={1.6} />
        {recipe.made_count > 0 && (
          <span className="rcard__badge">
            <IconCheck size={9} stroke={3} />
            {recipe.made_count}x
          </span>
        )}
      </div>

      <div className="rcard__body">
        <p className="rcard__name">{recipe.name}</p>
        <div className="rcard__tags">
          {recipe.type_name && (
            <span className="pill" style={{ background: TYPE_CHIP.bg, color: TYPE_CHIP.fg }}>
              {recipe.type_name}
            </span>
          )}
          {recipe.dish_name && (
            <span
              className="pill"
              style={{
                background: recipe.dish_bg_color ?? '#EFEAE3',
                color: recipe.dish_fg_color ?? '#6E635B',
              }}
            >
              {recipe.dish_name}
            </span>
          )}
        </div>
        <p className="rcard__meta">
          <IconClock size={11} stroke={2} />
          {formatCookTime(recipe.time_minutes)}
          {recipe.serves ? ` · Serves ${recipe.serves}` : ''}
        </p>
      </div>
    </button>
  )
}
