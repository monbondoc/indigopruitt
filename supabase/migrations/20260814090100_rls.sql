-- Marie's Kitchen — row level security.
-- Every table is owner-scoped on user_id. Nothing is readable without a session.

alter table public.profiles           enable row level security;
alter table public.categories         enable row level security;
alter table public.recipes            enable row level security;
alter table public.recipe_ingredients enable row level security;
alter table public.recipe_steps       enable row level security;
alter table public.recipe_makes       enable row level security;
alter table public.plan_entries       enable row level security;
alter table public.pantry_items       enable row level security;
alter table public.grocery_checks     enable row level security;
alter table public.grocery_extras     enable row level security;
alter table public.aisle_rules        enable row level security;

-- ---------------------------------------------------------------------------
-- profiles — keyed on id, not user_id
-- ---------------------------------------------------------------------------
create policy profiles_select_own on public.profiles
  for select to authenticated using (id = (select auth.uid()));
create policy profiles_insert_own on public.profiles
  for insert to authenticated with check (id = (select auth.uid()));
create policy profiles_update_own on public.profiles
  for update to authenticated using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- Owner-scoped tables.
-- (select auth.uid()) rather than a bare auth.uid() so Postgres evaluates it
-- once as an InitPlan instead of per row.
-- ---------------------------------------------------------------------------
create policy categories_select_own on public.categories
  for select to authenticated using (user_id = (select auth.uid()));
create policy categories_insert_own on public.categories
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy categories_update_own on public.categories
  for update to authenticated using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
create policy categories_delete_own on public.categories
  for delete to authenticated using (user_id = (select auth.uid()));

create policy recipes_select_own on public.recipes
  for select to authenticated using (user_id = (select auth.uid()));
create policy recipes_insert_own on public.recipes
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy recipes_update_own on public.recipes
  for update to authenticated using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
create policy recipes_delete_own on public.recipes
  for delete to authenticated using (user_id = (select auth.uid()));

create policy recipe_ingredients_select_own on public.recipe_ingredients
  for select to authenticated using (user_id = (select auth.uid()));
create policy recipe_ingredients_insert_own on public.recipe_ingredients
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy recipe_ingredients_update_own on public.recipe_ingredients
  for update to authenticated using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
create policy recipe_ingredients_delete_own on public.recipe_ingredients
  for delete to authenticated using (user_id = (select auth.uid()));

create policy recipe_steps_select_own on public.recipe_steps
  for select to authenticated using (user_id = (select auth.uid()));
create policy recipe_steps_insert_own on public.recipe_steps
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy recipe_steps_update_own on public.recipe_steps
  for update to authenticated using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
create policy recipe_steps_delete_own on public.recipe_steps
  for delete to authenticated using (user_id = (select auth.uid()));

create policy recipe_makes_select_own on public.recipe_makes
  for select to authenticated using (user_id = (select auth.uid()));
create policy recipe_makes_insert_own on public.recipe_makes
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy recipe_makes_delete_own on public.recipe_makes
  for delete to authenticated using (user_id = (select auth.uid()));

create policy plan_entries_select_own on public.plan_entries
  for select to authenticated using (user_id = (select auth.uid()));
create policy plan_entries_insert_own on public.plan_entries
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy plan_entries_update_own on public.plan_entries
  for update to authenticated using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
create policy plan_entries_delete_own on public.plan_entries
  for delete to authenticated using (user_id = (select auth.uid()));

create policy pantry_items_select_own on public.pantry_items
  for select to authenticated using (user_id = (select auth.uid()));
create policy pantry_items_insert_own on public.pantry_items
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy pantry_items_update_own on public.pantry_items
  for update to authenticated using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
create policy pantry_items_delete_own on public.pantry_items
  for delete to authenticated using (user_id = (select auth.uid()));

create policy grocery_checks_select_own on public.grocery_checks
  for select to authenticated using (user_id = (select auth.uid()));
create policy grocery_checks_insert_own on public.grocery_checks
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy grocery_checks_delete_own on public.grocery_checks
  for delete to authenticated using (user_id = (select auth.uid()));

create policy grocery_extras_select_own on public.grocery_extras
  for select to authenticated using (user_id = (select auth.uid()));
create policy grocery_extras_insert_own on public.grocery_extras
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy grocery_extras_update_own on public.grocery_extras
  for update to authenticated using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
create policy grocery_extras_delete_own on public.grocery_extras
  for delete to authenticated using (user_id = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- aisle_rules — global defaults (user_id IS NULL) are readable by everyone
-- but writable by no one through the API; users only ever touch their own rows.
-- ---------------------------------------------------------------------------
create policy aisle_rules_select_visible on public.aisle_rules
  for select to authenticated
  using (user_id is null or user_id = (select auth.uid()));
create policy aisle_rules_insert_own on public.aisle_rules
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy aisle_rules_update_own on public.aisle_rules
  for update to authenticated using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
create policy aisle_rules_delete_own on public.aisle_rules
  for delete to authenticated using (user_id = (select auth.uid()));
