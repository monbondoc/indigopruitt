-- Marie's Kitchen — write RPCs.
--
-- A recipe is a row plus two ordered child lists. Doing that over three REST
-- calls means a dropped connection can leave a recipe with new ingredients and
-- old steps. These run server-side in one transaction instead.
--
-- All of them are SECURITY INVOKER: row level security still applies, so the
-- functions cannot reach another user's rows even though they take ids.

create or replace function public.save_recipe(payload jsonb)
returns uuid
language plpgsql
security invoker
set search_path = public
as $$
declare
  uid uuid := (select auth.uid());
  rid uuid := nullif(payload ->> 'id', '')::uuid;
begin
  if uid is null then
    raise exception 'not authenticated' using errcode = '28000';
  end if;

  if rid is null then
    insert into public.recipes (
      user_id, name, type_id, dish_id, time_minutes, serves,
      has_estimates, source, source_url, cover_gradient, icon, notes
    )
    values (
      uid,
      btrim(payload ->> 'name'),
      nullif(payload ->> 'type_id', '')::uuid,
      nullif(payload ->> 'dish_id', '')::uuid,
      nullif(payload ->> 'time_minutes', '')::integer,
      nullif(payload ->> 'serves', '')::integer,
      coalesce((payload ->> 'has_estimates')::boolean, false),
      nullif(btrim(payload ->> 'source'), ''),
      nullif(btrim(payload ->> 'source_url'), ''),
      coalesce(nullif(payload ->> 'cover_gradient', ''),
               'linear-gradient(135deg, #E8A87C, #C05B2E)'),
      coalesce(nullif(payload ->> 'icon', ''), 'chef-hat'),
      nullif(btrim(payload ->> 'notes'), '')
    )
    returning id into rid;
  else
    update public.recipes set
      name           = btrim(payload ->> 'name'),
      type_id        = nullif(payload ->> 'type_id', '')::uuid,
      dish_id        = nullif(payload ->> 'dish_id', '')::uuid,
      time_minutes   = nullif(payload ->> 'time_minutes', '')::integer,
      serves         = nullif(payload ->> 'serves', '')::integer,
      has_estimates  = coalesce((payload ->> 'has_estimates')::boolean, false),
      source         = nullif(btrim(payload ->> 'source'), ''),
      source_url     = nullif(btrim(payload ->> 'source_url'), ''),
      cover_gradient = coalesce(nullif(payload ->> 'cover_gradient', ''), cover_gradient),
      icon           = coalesce(nullif(payload ->> 'icon', ''), icon),
      notes          = nullif(btrim(payload ->> 'notes'), '')
    where id = rid;

    if not found then
      raise exception 'recipe % not found', rid using errcode = 'P0002';
    end if;
  end if;

  -- Replace both child lists wholesale. Simpler and less error-prone than
  -- diffing, and the lists are short enough that it costs nothing.
  delete from public.recipe_ingredients where recipe_id = rid;
  insert into public.recipe_ingredients (
    recipe_id, user_id, position, raw_text, quantity, unit, item, is_estimate, aisle
  )
  select
    rid,
    uid,
    (ord - 1)::integer,
    btrim(entry ->> 'raw_text'),
    nullif(entry ->> 'quantity', '')::numeric,
    nullif(btrim(entry ->> 'unit'), ''),
    btrim(entry ->> 'item'),
    coalesce((entry ->> 'is_estimate')::boolean, false),
    nullif(btrim(entry ->> 'aisle'), '')
  from jsonb_array_elements(coalesce(payload -> 'ingredients', '[]'::jsonb))
       with ordinality as t(entry, ord)
  where length(btrim(coalesce(entry ->> 'raw_text', ''))) > 0;

  delete from public.recipe_steps where recipe_id = rid;
  insert into public.recipe_steps (recipe_id, user_id, position, body)
  select rid, uid, (ord - 1)::integer, btrim(entry ->> 'body')
  from jsonb_array_elements(coalesce(payload -> 'steps', '[]'::jsonb))
       with ordinality as t(entry, ord)
  where length(btrim(coalesce(entry ->> 'body', ''))) > 0;

  return rid;
end;
$$;

-- ---------------------------------------------------------------------------
-- The week grid holds one meal per day. Swapping a day's recipe is a delete
-- plus an insert; doing it in one call means a day is never briefly empty.
-- Passing a null recipe clears the day.
-- ---------------------------------------------------------------------------
create or replace function public.set_plan_day(target_date date, target_recipe uuid)
returns void
language plpgsql
security invoker
set search_path = public
as $$
declare
  uid uuid := (select auth.uid());
begin
  if uid is null then
    raise exception 'not authenticated' using errcode = '28000';
  end if;

  delete from public.plan_entries
  where user_id = uid and plan_date = target_date;

  if target_recipe is not null then
    insert into public.plan_entries (user_id, plan_date, recipe_id, position)
    values (uid, target_date, target_recipe, 0);
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- How many recipes still carry a chip. Drives the warning before deleting a
-- category, which the mockup called out as missing.
-- ---------------------------------------------------------------------------
create or replace function public.category_usage(target_category uuid)
returns integer
language sql
stable
security invoker
set search_path = public
as $$
  select count(*)::integer
  from public.recipes
  where type_id = target_category or dish_id = target_category;
$$;

-- ---------------------------------------------------------------------------
-- Re-file an ingredient into another aisle.
--
-- This cannot be a PostgREST upsert: aisle_rules is uniquely indexed on
-- (user_id, lower(btrim(term))) WHERE user_id IS NOT NULL, and ON CONFLICT
-- can only infer an index whose expressions and predicate it is given —
-- which the REST layer has no way to express. So the upsert lives here.
-- ---------------------------------------------------------------------------
create or replace function public.set_aisle_rule(rule_term text, rule_aisle text)
returns void
language plpgsql
security invoker
set search_path = public
as $$
declare
  uid uuid := (select auth.uid());
  normalised text := lower(btrim(rule_term));
begin
  if uid is null then
    raise exception 'not authenticated' using errcode = '28000';
  end if;
  if normalised = '' then
    raise exception 'term must not be empty' using errcode = '22023';
  end if;

  update public.aisle_rules
     set aisle = rule_aisle
   where user_id = uid and lower(btrim(term)) = normalised;

  if not found then
    insert into public.aisle_rules (user_id, term, aisle)
    values (uid, normalised, rule_aisle);
  end if;
end;
$$;

grant execute on function public.save_recipe(jsonb) to authenticated;
grant execute on function public.set_plan_day(date, uuid) to authenticated;
grant execute on function public.category_usage(uuid) to authenticated;
grant execute on function public.set_aisle_rule(text, text) to authenticated;
