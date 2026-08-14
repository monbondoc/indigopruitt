# Marie's Kitchen

A recipe box, a week plan, and a grocery list that builds itself from the two.

React + Vite + TypeScript on the front, Supabase for the database and auth,
deployed on Vercel. Single user: every row is owned by one account and row level
security enforces it.

## Screens

| Screen | What it does |
| --- | --- |
| **Recipes** | Search plus two filter axes (Type, Dish). Both are editable — add, rename, delete, and deleting warns you how many recipes still carry the tag. |
| **Recipe** | Ingredients you can tick off while cooking, numbered steps, and a "made" counter with undo and a stepper. |
| **This week** | Seven days, one meal each. Page back and forward between weeks. |
| **Groceries** | Derived from the week's plan. Amounts are added up across recipes, sorted into aisles, and tickable. Low pantry items join automatically. |
| **Pantry** | Staples toggling between stocked and running low. |

## Setup

### 1. Create the Supabase project

At [supabase.com](https://supabase.com), create a project and note the region.

### 2. Run the migrations

In the Supabase dashboard, open **SQL Editor** and run these in order:

1. `supabase/migrations/20260814090000_init.sql` — tables, indexes, the
   `recipe_cards` view
2. `supabase/migrations/20260814090100_rls.sql` — row level security
3. `supabase/migrations/20260814090200_defaults.sql` — aisle dictionary, new-user
   bootstrap trigger
4. `supabase/migrations/20260814090300_rpc.sql` — the write RPCs

Or, with the Supabase CLI linked:

```bash
npx supabase link --project-ref <your-ref>
npx supabase db push
```

### 3. Point the app at it

```bash
cp .env.example .env.local
```

Fill in `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` from
**Project Settings → API**. Both are safe in a browser bundle — the anon key
only grants what RLS allows, which is "your own rows, when signed in".

If you skip this the app renders a "Not connected yet" screen rather than a
blank page.

### 4. Run it

```bash
npm install
npm run dev
```

Open the app and create an account. A trigger on `auth.users` creates the
profile and seeds the twelve default Type and Dish chips.

> To skip email confirmation while developing, turn off **Confirm email** under
> Authentication → Providers → Email. Otherwise sign-up returns no session until
> the link is clicked.

### 5. Optional sample data

`supabase/seed_sample_recipes.sql` loads the six recipes, the pantry staples and
the week plan from the original design. Edit `target_email` at the top to the
address you signed up with, then run it in the SQL editor. It's safe to re-run.

## Deploying to Vercel

```bash
npx vercel
```

Vercel detects Vite from `vercel.json`. Add the same two environment variables
in **Project Settings → Environment Variables** — they're read at build time, so
a deploy without them ships the "Not connected yet" screen.

Then in Supabase, under **Authentication → URL Configuration**, add your Vercel
domain to **Site URL** and **Redirect URLs**, or magic links will bounce back to
`localhost`.

## Commands

```bash
npm run dev        # dev server on :5173
npm run build      # typecheck + production build to dist/
npm run preview    # serve the built output
npm run typecheck  # types only
npm test           # unit tests
```

## How it fits together

```
src/
  lib/
    ingredients.ts   free-text ingredient -> {quantity, unit, item}
    quantity.ts      unit families, conversion, "1½ cups" formatting
    groceries.ts     plan + pantry + extras -> the sectioned list
    dates.ts         calendar-date helpers (no UTC round-trips)
    theme.ts         icon registry, cover gradients, chip palette
  data/              one hook module per table, TanStack Query
  screens/           one file per screen
  components/        phone frame, bottom sheets, chip row
  auth/              session provider and sign-in
supabase/migrations/ schema, RLS, defaults, RPCs
```

### Decisions worth knowing

**Ingredients are stored twice.** `raw_text` is exactly what you typed and is
what the recipe screen always renders. `quantity` / `unit` / `item` are a parse
of it, used *only* to merge and total the grocery list. A bad parse therefore
degrades to "listed separately" and can never corrupt a recipe.

**The grocery list is derived, never stored.** Change the plan and it rebuilds.
Only the state you add on top persists: which lines are ticked
(`grocery_checks`) and which were hand-added (`grocery_extras`), both keyed on a
normalised item key so they survive an edit to the recipe that produced them.

**Aisles come from a table, not a regex.** The mockup guessed with
`/broccoli|lemon|lime|ginger/`. Here `aisle_rules` holds a shared dictionary
(`user_id IS NULL`) plus your own corrections, which win. Longest matching term
takes precedence, so "chicken broth" files under Pantry while "chicken breast"
files under Meat. Re-filing an item from the grocery list writes a personal rule,
so the fix sticks for every future week.

**"Made 5x" is a log, not a counter.** `recipe_makes` holds one row per cook, so
Undo is a delete of the newest row and the count is a `count(*)`. It also means
"what did we eat last month" is answerable later without a migration.

**Recipes save through an RPC.** A recipe is a row plus two ordered child lists;
over three REST calls a dropped connection can leave new ingredients beside old
steps. `save_recipe(jsonb)` does it in one transaction. Same reasoning for
`set_plan_day`, which would otherwise briefly empty a day mid-swap.

**Amounts only combine within a measurement system.** Ounces add to pounds,
millilitres to litres, but grams never add to ounces. The list answers in the
unit a recipe would use — "2 cups", not "1 pint" — unless you wrote pints
yourself.

**Filters live in the URL.** `/?type=<id>&dish=<id>&q=text`, so stepping into a
recipe and back keeps your filters and a filtered view is linkable.

## Notes

- The bundle is ~554 kB (~160 kB gzipped), mostly React, Supabase and TanStack
  Query. If it matters later, lazy-load the recipe editor route first.
- The phone bezel is a desktop preview affordance. Under 520px wide it drops
  away and the app fills the screen.
- Ingredient tick-offs on the recipe screen are intentionally session-only —
  they're scratch state for one session at the stove, not a shopping list.
