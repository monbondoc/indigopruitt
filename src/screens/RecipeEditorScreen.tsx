import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import {
  IconCheck, IconChevronLeft, IconLoader2, IconPlus, IconTrash,
} from '@tabler/icons-react'
import { ConfirmSheet } from '@/components/Sheet'
import { splitCategories, useCategories } from '@/data/useCategories'
import {
  useDeleteRecipe, useRecipeCards, useRecipeDetail, useSaveRecipe,
} from '@/data/useRecipes'
import { COVER_GRADIENTS, coverForName, ICON_SLUGS, recipeIcon } from '@/lib/theme'

interface FormState {
  name: string
  typeId: string
  dishId: string
  time: string
  serves: string
  source: string
  sourceUrl: string
  cover: string
  icon: string
  notes: string
  hasEstimates: boolean
  ingredients: string[]
  steps: string[]
}

const BLANK: FormState = {
  name: '',
  typeId: '',
  dishId: '',
  time: '',
  serves: '',
  source: '',
  sourceUrl: '',
  cover: COVER_GRADIENTS[0],
  icon: 'chef-hat',
  notes: '',
  hasEstimates: false,
  ingredients: [''],
  steps: [''],
}

export function RecipeEditorScreen() {
  const { id } = useParams<{ id: string }>()
  const isEdit = Boolean(id)
  const navigate = useNavigate()

  const categoriesQuery = useCategories()
  const recipesQuery = useRecipeCards()
  const detailQuery = useRecipeDetail(id)
  const saveRecipe = useSaveRecipe()
  const deleteRecipe = useDeleteRecipe()

  const { types, dishes } = splitCategories(categoriesQuery.data)
  const existing = useMemo(
    () => (recipesQuery.data ?? []).find((r) => r.id === id),
    [recipesQuery.data, id],
  )

  const [form, setForm] = useState<FormState>(BLANK)
  const [hydrated, setHydrated] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [confirmDelete, setConfirmDelete] = useState(false)

  // Fill the form once both halves of the recipe have arrived. Guarded by
  // `hydrated` so a background refetch never overwrites in-progress edits.
  useEffect(() => {
    if (!isEdit || hydrated || !existing || !detailQuery.data) return
    setForm({
      name: existing.name,
      typeId: existing.type_id ?? '',
      dishId: existing.dish_id ?? '',
      time: existing.time_minutes?.toString() ?? '',
      serves: existing.serves?.toString() ?? '',
      source: existing.source ?? '',
      sourceUrl: existing.source_url ?? '',
      cover: existing.cover_gradient,
      icon: existing.icon,
      notes: existing.notes ?? '',
      hasEstimates: existing.has_estimates,
      ingredients: detailQuery.data.ingredients.map((i) => i.raw_text).concat(''),
      steps: detailQuery.data.steps.map((s) => s.body).concat(''),
    })
    setHydrated(true)
  }, [isEdit, hydrated, existing, detailQuery.data])

  function update<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((current) => ({ ...current, [key]: value }))
  }

  function updateLine(key: 'ingredients' | 'steps', index: number, value: string) {
    setForm((current) => {
      const lines = [...current[key]]
      lines[index] = value
      // Keep exactly one trailing blank so there's always somewhere to type.
      if (index === lines.length - 1 && value.trim()) lines.push('')
      return { ...current, [key]: lines }
    })
  }

  function removeLine(key: 'ingredients' | 'steps', index: number) {
    setForm((current) => {
      const lines = current[key].filter((_, i) => i !== index)
      return { ...current, [key]: lines.length > 0 ? lines : [''] }
    })
  }

  function handleSave() {
    if (!form.name.trim()) {
      setError('Give it a name first.')
      return
    }
    setError(null)

    saveRecipe.mutate(
      {
        id: id ?? null,
        name: form.name.trim(),
        type_id: form.typeId || null,
        dish_id: form.dishId || null,
        time_minutes: form.time.trim() ? Number(form.time) : null,
        serves: form.serves.trim() ? Number(form.serves) : null,
        has_estimates: form.hasEstimates,
        source: form.source.trim() || null,
        source_url: form.sourceUrl.trim() || null,
        // A new recipe gets a cover derived from its name unless one was picked.
        cover_gradient: form.cover || coverForName(form.name),
        icon: form.icon,
        notes: form.notes.trim() || null,
        ingredientLines: form.ingredients,
        stepLines: form.steps,
      },
      {
        onSuccess: (recipeId) => navigate(`/recipes/${recipeId}`, { replace: true }),
        onError: (caught) => setError(caught.message),
      },
    )
  }

  if (isEdit && (recipesQuery.isLoading || detailQuery.isLoading)) {
    return (
      <div className="center-fill">
        <IconLoader2 size={18} className="spin" /> Loading…
      </div>
    )
  }

  const PreviewIcon = recipeIcon(form.icon)

  return (
    <div className="fadein">
      <div className="editor__head">
        <button type="button" className="iconbtn" aria-label="Back" onClick={() => navigate(-1)}>
          <IconChevronLeft size={18} stroke={2} />
        </button>
        <p className="editor__title serif">{isEdit ? 'Edit recipe' : 'New recipe'}</p>
        <button
          type="button"
          className="btn btn--small btn--primary"
          style={{ width: 'auto' }}
          onClick={handleSave}
          disabled={saveRecipe.isPending}
        >
          {saveRecipe.isPending ? <IconLoader2 size={14} className="spin" /> : <IconCheck size={14} stroke={2.5} />}
          Save
        </button>
      </div>

      <div className="editor">
        <label className="editor__label" htmlFor="name">Name</label>
        <input
          id="name"
          className="field"
          value={form.name}
          placeholder="Spicy Honey Butter Air Fryer Salmon"
          onChange={(event) => update('name', event.target.value)}
        />

        <label className="editor__label">Categories</label>
        <div className="editor__row">
          <select
            className="field"
            value={form.typeId}
            aria-label="Type"
            onChange={(event) => update('typeId', event.target.value)}
          >
            <option value="">Type…</option>
            {types.map((type) => (
              <option key={type.id} value={type.id}>{type.name}</option>
            ))}
          </select>
          <select
            className="field"
            value={form.dishId}
            aria-label="Dish"
            onChange={(event) => update('dishId', event.target.value)}
          >
            <option value="">Dish…</option>
            {dishes.map((dish) => (
              <option key={dish.id} value={dish.id}>{dish.name}</option>
            ))}
          </select>
        </div>

        <label className="editor__label">Time and servings</label>
        <div className="editor__row">
          <input
            className="field"
            type="number"
            min={0}
            inputMode="numeric"
            value={form.time}
            placeholder="Minutes"
            aria-label="Time in minutes"
            onChange={(event) => update('time', event.target.value)}
          />
          <input
            className="field"
            type="number"
            min={1}
            inputMode="numeric"
            value={form.serves}
            placeholder="Serves"
            aria-label="Serves"
            onChange={(event) => update('serves', event.target.value)}
          />
        </div>

        <label className="editor__label" htmlFor="ingredients">Ingredients</label>
        <div className="linelist" id="ingredients">
          {form.ingredients.map((line, index) => (
            <div className="linerow" key={index}>
              <input
                className="field"
                value={line}
                placeholder={index === 0 ? '2 tbsp honey (est.)' : 'Another ingredient'}
                aria-label={`Ingredient ${index + 1}`}
                onChange={(event) => updateLine('ingredients', index, event.target.value)}
              />
              {form.ingredients.length > 1 && (
                <button
                  type="button"
                  className="linerow__del"
                  aria-label={`Remove ingredient ${index + 1}`}
                  onClick={() => removeLine('ingredients', index)}
                >
                  <IconTrash size={15} stroke={1.9} />
                </button>
              )}
            </div>
          ))}
        </div>
        <p className="editor__hint">
          Write them however you like — &ldquo;Half cup soy sauce&rdquo; is fine. Add
          &ldquo;(est.)&rdquo; to any amount you&rsquo;re guessing at.
        </p>

        <label className="editor__label" htmlFor="steps">Steps</label>
        <div className="linelist" id="steps">
          {form.steps.map((line, index) => (
            <div className="linerow" key={index}>
              <span className="linerow__num">{index + 1}</span>
              <input
                className="field"
                value={line}
                placeholder={index === 0 ? 'Pat salmon dry and season all over' : 'Next step'}
                aria-label={`Step ${index + 1}`}
                onChange={(event) => updateLine('steps', index, event.target.value)}
              />
              {form.steps.length > 1 && (
                <button
                  type="button"
                  className="linerow__del"
                  aria-label={`Remove step ${index + 1}`}
                  onClick={() => removeLine('steps', index)}
                >
                  <IconTrash size={15} stroke={1.9} />
                </button>
              )}
            </div>
          ))}
        </div>

        <label className="editor__label">Cover</label>
        <div className="swatches">
          {COVER_GRADIENTS.map((gradient) => (
            <button
              type="button"
              key={gradient}
              className={`swatch${form.cover === gradient ? ' swatch--on' : ''}`}
              style={{ background: gradient }}
              aria-label="Cover colour"
              aria-pressed={form.cover === gradient}
              onClick={() => update('cover', gradient)}
            />
          ))}
        </div>

        <label className="editor__label">
          Icon <PreviewIcon size={13} stroke={2} style={{ verticalAlign: '-2px' }} />
        </label>
        <div className="icon-grid">
          {ICON_SLUGS.map((slug) => {
            const Option = recipeIcon(slug)
            return (
              <button
                type="button"
                key={slug}
                className={`icon-pick${form.icon === slug ? ' icon-pick--on' : ''}`}
                aria-label={slug}
                aria-pressed={form.icon === slug}
                onClick={() => update('icon', slug)}
              >
                <Option size={17} stroke={1.7} />
              </button>
            )
          })}
        </div>

        <label className="editor__label">Where it came from</label>
        <input
          className="field"
          value={form.source}
          placeholder="Saved from @creatorhandle"
          aria-label="Source"
          onChange={(event) => update('source', event.target.value)}
        />
        <input
          className="field"
          style={{ marginTop: '0.4em' }}
          type="url"
          value={form.sourceUrl}
          placeholder="https://… (optional)"
          aria-label="Source link"
          onChange={(event) => update('sourceUrl', event.target.value)}
        />

        <label className="editor__label" htmlFor="notes">Notes</label>
        <textarea
          id="notes"
          className="field"
          value={form.notes}
          placeholder="What you'd tell someone making this for the first time."
          onChange={(event) => update('notes', event.target.value)}
        />

        <label className="editor__label">Amounts</label>
        <button
          type="button"
          className="toggle-row"
          onClick={() => update('hasEstimates', !form.hasEstimates)}
          aria-pressed={form.hasEstimates}
        >
          <span
            className={`ing-row__icon${form.hasEstimates ? ' ing-row__icon--on' : ''}`}
            aria-hidden="true"
          >
            {form.hasEstimates ? <IconCheck size={17} stroke={2.4} /> : <IconPlus size={17} stroke={2} />}
          </span>
          <p>
            Show the estimates banner
            <small>&ldquo;Some amounts are estimates. Trust your taste.&rdquo;</small>
          </p>
        </button>
        <p className="editor__hint">
          Turns on by itself if any ingredient is marked &ldquo;(est.)&rdquo;.
        </p>

        {error && <p className="error-note">{error}</p>}

        <div style={{ marginTop: '1.2em', display: 'flex', flexDirection: 'column', gap: '0.5em' }}>
          <button
            type="button"
            className="btn btn--primary"
            onClick={handleSave}
            disabled={saveRecipe.isPending}
          >
            {saveRecipe.isPending && <IconLoader2 size={15} className="spin" />}
            {isEdit ? 'Save changes' : 'Add recipe'}
          </button>

          {isEdit && (
            <button type="button" className="btn btn--danger" onClick={() => setConfirmDelete(true)}>
              <IconTrash size={15} stroke={1.9} /> Delete recipe
            </button>
          )}
        </div>
      </div>

      <ConfirmSheet
        open={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        title={`Delete "${form.name}"?`}
        subtitle="The recipe, its ingredients, its steps and its cooked-it history all go. It also comes off any day it was planned for. This can't be undone."
        confirmLabel="Delete"
        busy={deleteRecipe.isPending}
        onConfirm={() =>
          deleteRecipe.mutate(id!, { onSuccess: () => navigate('/', { replace: true }) })
        }
      />
    </div>
  )
}
