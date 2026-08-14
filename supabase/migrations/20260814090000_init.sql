-- Marie's Kitchen — core schema
-- Single-user product, but every row carries user_id so RLS is airtight
-- and turning this into a household/multi-tenant app later is additive.

create extension if not exists pgcrypto;
create extension if not exists pg_trgm;

-- ---------------------------------------------------------------------------
-- profiles
-- ---------------------------------------------------------------------------
create table public.profiles (
  id            uuid primary key references auth.users (id) on delete cascade,
  display_name  text        not null default 'Marie',
  -- 0 = Sunday .. 6 = Saturday. The mockup's week runs Mon–Sun.
  week_starts_on smallint   not null default 1 check (week_starts_on between 0 and 6),
  created_at    timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- categories — the two filter axes on the Recipes screen.
-- 'type' = Breakfast / Lunch / Dinner / ...   (neutral chips)
-- 'dish' = Chicken / Beef / Seafood / ...     (coloured chips)
-- Both are user-extendable, renameable and deletable, so they are rows.
-- ---------------------------------------------------------------------------
create type public.category_kind as enum ('type', 'dish');

create table public.categories (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid        not null references auth.users (id) on delete cascade,
  kind       public.category_kind not null,
  name       text        not null check (length(btrim(name)) between 1 and 40),
  bg_color   text        not null default '#EFEAE3',
  fg_color   text        not null default '#5A5049',
  sort_order integer     not null default 0,
  created_at timestamptz not null default now()
);

-- Case-insensitive uniqueness: "Chicken" and "chicken" are the same tag.
create unique index categories_user_kind_name_key
  on public.categories (user_id, kind, lower(btrim(name)));
create index categories_user_kind_idx
  on public.categories (user_id, kind, sort_order, name);

-- ---------------------------------------------------------------------------
-- recipes
-- ---------------------------------------------------------------------------
create table public.recipes (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid        not null references auth.users (id) on delete cascade,
  name           text        not null check (length(btrim(name)) between 1 and 200),
  type_id        uuid        references public.categories (id) on delete set null,
  dish_id        uuid        references public.categories (id) on delete set null,
  time_minutes   integer     check (time_minutes >= 0 and time_minutes <= 10080),
  serves         integer     check (serves > 0 and serves <= 100),
  -- Drives the "Some amounts are estimates. Trust your taste." banner.
  has_estimates  boolean     not null default false,
  source         text,
  source_url     text,
  cover_gradient text        not null default 'linear-gradient(135deg, #E8A87C, #C05B2E)',
  icon           text        not null default 'chef-hat',
  notes          text,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

create index recipes_user_created_idx on public.recipes (user_id, created_at desc);
create index recipes_user_type_idx    on public.recipes (user_id, type_id);
create index recipes_user_dish_idx    on public.recipes (user_id, dish_id);
-- Powers the search box without a full table scan once the box gets big.
create index recipes_name_trgm_idx    on public.recipes using gin (name gin_trgm_ops);

-- ---------------------------------------------------------------------------
-- recipe_ingredients
-- raw_text is what the user typed and what we always show on the recipe.
-- quantity/unit/item are the parsed form, used only to merge the grocery list.
-- Keeping both means a bad parse never corrupts the recipe itself.
-- ---------------------------------------------------------------------------
create table public.recipe_ingredients (
  id          uuid primary key default gen_random_uuid(),
  recipe_id   uuid    not null references public.recipes (id) on delete cascade,
  user_id     uuid    not null references auth.users (id) on delete cascade,
  position    integer not null,
  raw_text    text    not null check (length(btrim(raw_text)) between 1 and 300),
  quantity    numeric(10, 3) check (quantity is null or quantity > 0),
  unit        text,
  item        text    not null,
  is_estimate boolean not null default false,
  -- Overrides the aisle_rules lookup when the user re-files an item by hand.
  aisle       text,
  constraint recipe_ingredients_position_key
    unique (recipe_id, position) deferrable initially deferred
);

create index recipe_ingredients_recipe_idx on public.recipe_ingredients (recipe_id, position);
create index recipe_ingredients_user_idx   on public.recipe_ingredients (user_id);

-- ---------------------------------------------------------------------------
-- recipe_steps
-- ---------------------------------------------------------------------------
create table public.recipe_steps (
  id        uuid primary key default gen_random_uuid(),
  recipe_id uuid    not null references public.recipes (id) on delete cascade,
  user_id   uuid    not null references auth.users (id) on delete cascade,
  position  integer not null,
  body      text    not null check (length(btrim(body)) between 1 and 2000),
  constraint recipe_steps_position_key
    unique (recipe_id, position) deferrable initially deferred
);

create index recipe_steps_recipe_idx on public.recipe_steps (recipe_id, position);
create index recipe_steps_user_idx   on public.recipe_steps (user_id);

-- ---------------------------------------------------------------------------
-- recipe_makes — one row per time the dish was cooked.
-- A log rather than a counter column: "Made 5x" is a count(*), Undo is a
-- delete of the newest row, and "what did we eat in July" becomes answerable.
-- ---------------------------------------------------------------------------
create table public.recipe_makes (
  id         uuid primary key default gen_random_uuid(),
  recipe_id  uuid        not null references public.recipes (id) on delete cascade,
  user_id    uuid        not null references auth.users (id) on delete cascade,
  made_on    date        not null default current_date,
  created_at timestamptz not null default now()
);

create index recipe_makes_recipe_idx on public.recipe_makes (recipe_id, created_at desc);
create index recipe_makes_user_idx   on public.recipe_makes (user_id, made_on desc);

-- ---------------------------------------------------------------------------
-- plan_entries — "This week". The mockup allows one recipe per day; the
-- unique key is (user, date, recipe) with a position, so adding a second
-- meal to a day later needs no migration.
-- ---------------------------------------------------------------------------
create table public.plan_entries (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid        not null references auth.users (id) on delete cascade,
  plan_date  date        not null,
  recipe_id  uuid        not null references public.recipes (id) on delete cascade,
  position   integer     not null default 0,
  created_at timestamptz not null default now(),
  unique (user_id, plan_date, recipe_id)
);

create index plan_entries_user_date_idx on public.plan_entries (user_id, plan_date, position);

-- ---------------------------------------------------------------------------
-- pantry_items
-- ---------------------------------------------------------------------------
create table public.pantry_items (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid        not null references auth.users (id) on delete cascade,
  name       text        not null check (length(btrim(name)) between 1 and 80),
  is_low     boolean     not null default false,
  aisle      text,
  updated_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create unique index pantry_items_user_name_key
  on public.pantry_items (user_id, lower(btrim(name)));

-- ---------------------------------------------------------------------------
-- Grocery list.
--
-- The list itself is DERIVED from the week's plan + low pantry items, exactly
-- as in the mockup — it must rebuild itself when the plan changes, so it is
-- not a stored table. What IS stored is the state the user adds on top:
--   grocery_checks — which items are ticked off, scoped to a week
--   grocery_extras — items hand-added to a week's list
-- ---------------------------------------------------------------------------
create table public.grocery_checks (
  user_id    uuid        not null references auth.users (id) on delete cascade,
  week_start date        not null,
  -- Normalised item key (lowercased, trimmed) so it survives a recipe edit.
  item_key   text        not null,
  checked_at timestamptz not null default now(),
  primary key (user_id, week_start, item_key)
);

create table public.grocery_extras (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid        not null references auth.users (id) on delete cascade,
  week_start date        not null,
  name       text        not null check (length(btrim(name)) between 1 and 120),
  aisle      text        not null default 'Pantry + other',
  created_at timestamptz not null default now()
);

create unique index grocery_extras_user_week_name_key
  on public.grocery_extras (user_id, week_start, lower(btrim(name)));

-- ---------------------------------------------------------------------------
-- aisle_rules — replaces the mockup's hardcoded regex with a lookup table.
-- Rows with user_id IS NULL are the shared defaults everyone reads;
-- a user correcting an item's aisle writes their own row, which wins.
-- ---------------------------------------------------------------------------
create table public.aisle_rules (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid        references auth.users (id) on delete cascade,
  term       text        not null check (length(btrim(term)) between 1 and 60),
  aisle      text        not null,
  created_at timestamptz not null default now()
);

-- Two partial unique indexes rather than one over COALESCE, so the global
-- defaults and each user's overrides are independently unique.
create unique index aisle_rules_global_term_key
  on public.aisle_rules (lower(btrim(term))) where user_id is null;
create unique index aisle_rules_user_term_key
  on public.aisle_rules (user_id, lower(btrim(term))) where user_id is not null;

-- ---------------------------------------------------------------------------
-- updated_at maintenance
-- ---------------------------------------------------------------------------
create or replace function public.touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger recipes_touch_updated_at
  before update on public.recipes
  for each row execute function public.touch_updated_at();

create trigger pantry_items_touch_updated_at
  before update on public.pantry_items
  for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------------------
-- recipe_cards — one read for the Recipes grid: recipe + both chips + made count.
-- security_invoker keeps RLS on the base tables in force for the caller.
-- ---------------------------------------------------------------------------
create view public.recipe_cards with (security_invoker = on) as
select
  r.id,
  r.user_id,
  r.name,
  r.type_id,
  r.dish_id,
  r.time_minutes,
  r.serves,
  r.has_estimates,
  r.source,
  r.source_url,
  r.cover_gradient,
  r.icon,
  r.notes,
  r.created_at,
  r.updated_at,
  t.name     as type_name,
  d.name     as dish_name,
  d.bg_color as dish_bg_color,
  d.fg_color as dish_fg_color,
  coalesce(m.made_count, 0) as made_count,
  m.last_made_at
from public.recipes r
left join public.categories t on t.id = r.type_id
left join public.categories d on d.id = r.dish_id
left join lateral (
  select count(*)::integer as made_count, max(created_at) as last_made_at
  from public.recipe_makes rm
  where rm.recipe_id = r.id
) m on true;
