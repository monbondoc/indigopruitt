import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import {
  IconCheck, IconChevronLeft, IconCircle, IconCircleCheckFilled,
  IconLoader2, IconMinus, IconPencil, IconPlus, IconScale,
} from '@tabler/icons-react'
import { Sheet } from '@/components/Sheet'
import {
  useMarkMade, useRecipeCards, useRecipeDetail, useUndoMake,
} from '@/data/useRecipes'
import { formatCookTime, relativeDay } from '@/lib/dates'
import { recipeIcon, TYPE_CHIP } from '@/lib/theme'

export function RecipeDetailScreen() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()

  const recipesQuery = useRecipeCards()
  const detailQuery = useRecipeDetail(id)
  const markMade = useMarkMade()
  const undoMake = useUndoMake()

  const recipe = useMemo(
    () => (recipesQuery.data ?? []).find((r) => r.id === id),
    [recipesQuery.data, id],
  )

  /** Which ingredients are ticked off while cooking. Deliberately not stored —
   *  it's scratch state for one session at the stove, not a shopping list. */
  const [ticked, setTicked] = useState<Set<string>>(new Set())
  const [showUndo, setShowUndo] = useState(false)
  const [madeSheet, setMadeSheet] = useState(false)

  // Reset per-recipe state when navigating between recipes.
  useEffect(() => {
    setTicked(new Set())
    setShowUndo(false)
  }, [id])

  if (recipesQuery.isLoading || detailQuery.isLoading) {
    return (
      <div className="center-fill">
        <IconLoader2 size={18} className="spin" /> Loading recipe…
      </div>
    )
  }

  if (!recipe) {
    return (
      <div className="fadein" style={{ padding: '1.2em 1.15em' }}>
        <button type="button" className="iconbtn" onClick={() => navigate('/')}>
          <IconChevronLeft size={18} stroke={2} />
        </button>
        <p className="empty">That recipe isn&rsquo;t here any more.</p>
      </div>
    )
  }

  const Icon = recipeIcon(recipe.icon)
  const ingredients = detailQuery.data?.ingredients ?? []
  const steps = detailQuery.data?.steps ?? []
  const lastMade = relativeDay(recipe.last_made_at)

  function toggleIngredient(ingredientId: string) {
    setTicked((current) => {
      const next = new Set(current)
      if (next.has(ingredientId)) next.delete(ingredientId)
      else next.add(ingredientId)
      return next
    })
  }

  return (
    <div className="fadein">
      <div className="detail__cover" style={{ background: recipe.cover_gradient }}>
        <button type="button" className="iconbtn" aria-label="Back" onClick={() => navigate(-1)}>
          <IconChevronLeft size={18} stroke={2} />
        </button>
        <button
          type="button"
          className="iconbtn"
          aria-label="Edit recipe"
          onClick={() => navigate(`/recipes/${recipe.id}/edit`)}
        >
          <IconPencil size={15} stroke={2} />
        </button>
        <div className="detail__coverIcon">
          <Icon size={44} stroke={1.4} />
        </div>
      </div>

      <div className="detail__sheet">
        <div className="detail__tags">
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

        <p className="detail__name serif">{recipe.name}</p>
        {recipe.source && (
          <p className="detail__src">
            {recipe.source_url ? (
              <a href={recipe.source_url} target="_blank" rel="noreferrer noopener">
                {recipe.source}
              </a>
            ) : (
              recipe.source
            )}
          </p>
        )}

        <div className="stats">
          <div className="stat">
            <p className="stat__label">Time</p>
            <p className="stat__value">{formatCookTime(recipe.time_minutes)}</p>
          </div>
          <div className="stat">
            <p className="stat__label">Serves</p>
            <p className="stat__value">{recipe.serves ?? '—'}</p>
          </div>
          <button
            type="button"
            className="stat row-tap"
            onClick={() => setMadeSheet(true)}
            aria-label="Adjust how many times this has been made"
          >
            <p className="stat__label">Made</p>
            <p className="stat__value">
              {recipe.made_count > 0 ? `${recipe.made_count}x` : 'Not yet'}
            </p>
            <p className="stat__hint">{lastMade ?? 'tap to adjust'}</p>
          </button>
        </div>

        {recipe.has_estimates && (
          <div className="estimate-note">
            <IconScale size={15} stroke={2} style={{ flexShrink: 0 }} />
            <p>Some amounts are estimates. Trust your taste.</p>
          </div>
        )}

        <button
          type="button"
          className="btn btn--primary"
          disabled={markMade.isPending}
          onClick={() => {
            markMade.mutate(recipe.id)
            setShowUndo(true)
          }}
        >
          <IconCheck size={15} stroke={2.5} />
          {recipe.made_count > 0 ? `Made ${recipe.made_count}x · add another` : 'Mark as made'}
        </button>

        {showUndo && (
          <p className="undoline">
            <button
              type="button"
              onClick={() => {
                undoMake.mutate(recipe.id)
                setShowUndo(false)
              }}
            >
              Undo
            </button>
            <span> · marked just now</span>
          </p>
        )}

        <div style={{ height: '1.15em' }} />

        <p className="section-title serif">Ingredients</p>
        {ingredients.length === 0 ? (
          <p className="empty">No ingredients yet.</p>
        ) : (
          <div className="ing-box">
            {ingredients.map((ingredient) => {
              const done = ticked.has(ingredient.id)
              return (
                <button
                  type="button"
                  key={ingredient.id}
                  className={`ing-row row-tap${done ? ' ing-row--done' : ''}`}
                  onClick={() => toggleIngredient(ingredient.id)}
                  aria-pressed={done}
                >
                  <span className={`ing-row__icon${done ? ' ing-row__icon--on' : ''}`}>
                    {done ? (
                      <IconCircleCheckFilled size={18} />
                    ) : (
                      <IconCircle size={18} stroke={1.8} />
                    )}
                  </span>
                  <span>
                    {/* raw_text is exactly what was typed — never the parse. */}
                    {ingredient.raw_text.replace(/\(\s*est\.?\s*\)/i, '').trim()}
                    {ingredient.is_estimate && (
                      <>
                        {' '}
                        <span className="pill pill--tiny pill--est">est.</span>
                      </>
                    )}
                  </span>
                </button>
              )
            })}
          </div>
        )}

        <p className="section-title serif">Steps</p>
        {steps.length === 0 ? (
          <p className="empty">No steps yet.</p>
        ) : (
          steps.map((step, index) => (
            <div className="step-row" key={step.id}>
              <span className="step-num">{index + 1}</span>
              <p className="step-body">{step.body}</p>
            </div>
          ))
        )}

        {recipe.notes && (
          <>
            <p className="section-title serif" style={{ marginTop: '1.1em' }}>
              Notes
            </p>
            <p className="detail__notes">{recipe.notes}</p>
          </>
        )}
      </div>

      {/* The mockup used a confirm() here and admitted it wanted a stepper. */}
      <Sheet
        open={madeSheet}
        onClose={() => setMadeSheet(false)}
        title="Times made"
        subtitle={
          lastMade
            ? `Last made ${lastMade}. Adjust if the count drifted.`
            : 'Adjust if the count drifted.'
        }
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '1.4em',
            padding: '0.6em 0 0.2em',
          }}
        >
          <button
            type="button"
            className="iconbtn"
            aria-label="One fewer"
            disabled={recipe.made_count === 0 || undoMake.isPending}
            style={{ opacity: recipe.made_count === 0 ? 0.4 : 1 }}
            onClick={() => undoMake.mutate(recipe.id)}
          >
            <IconMinus size={17} stroke={2.2} />
          </button>
          <p className="serif" style={{ fontSize: '1.8em', fontWeight: 600, margin: 0 }}>
            {recipe.made_count}
          </p>
          <button
            type="button"
            className="iconbtn"
            aria-label="One more"
            disabled={markMade.isPending}
            onClick={() => markMade.mutate(recipe.id)}
          >
            <IconPlus size={17} stroke={2.2} />
          </button>
        </div>
        <button
          type="button"
          className="btn btn--ghost"
          style={{ marginTop: '1em' }}
          onClick={() => setMadeSheet(false)}
        >
          Done
        </button>
      </Sheet>
    </div>
  )
}
