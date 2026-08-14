-- Marie's Kitchen — new-user bootstrap and the shared aisle dictionary.

-- ---------------------------------------------------------------------------
-- Global aisle rules. Longest matching term wins at lookup time, so
-- "chicken broth" (Pantry) beats "chicken" (Meat) for the same string.
-- ---------------------------------------------------------------------------
insert into public.aisle_rules (user_id, term, aisle) values
  (null, 'broccoli',        'Produce'),
  (null, 'lemon',           'Produce'),
  (null, 'lime',            'Produce'),
  (null, 'ginger',          'Produce'),
  (null, 'garlic',          'Produce'),
  (null, 'onion',           'Produce'),
  (null, 'potato',          'Produce'),
  (null, 'carrot',          'Produce'),
  (null, 'celery',          'Produce'),
  (null, 'spinach',         'Produce'),
  (null, 'tomato',          'Produce'),
  (null, 'pepper flakes',   'Pantry + other'),
  (null, 'bell pepper',     'Produce'),
  (null, 'mushroom',        'Produce'),
  (null, 'cilantro',        'Produce'),
  (null, 'parsley',         'Produce'),
  (null, 'basil',           'Produce'),
  (null, 'scallion',        'Produce'),
  (null, 'green onion',     'Produce'),
  (null, 'avocado',         'Produce'),
  (null, 'apple',           'Produce'),
  (null, 'banana',          'Produce'),
  (null, 'chicken',         'Meat + seafood'),
  (null, 'beef',            'Meat + seafood'),
  (null, 'turkey',          'Meat + seafood'),
  (null, 'pork',            'Meat + seafood'),
  (null, 'bacon',           'Meat + seafood'),
  (null, 'sausage',         'Meat + seafood'),
  (null, 'salmon',          'Meat + seafood'),
  (null, 'shrimp',          'Meat + seafood'),
  (null, 'tilapia',         'Meat + seafood'),
  (null, 'cod',             'Meat + seafood'),
  (null, 'tuna',            'Meat + seafood'),
  (null, 'chicken broth',   'Pantry + other'),
  (null, 'beef broth',      'Pantry + other'),
  (null, 'butter',          'Dairy'),
  (null, 'cheddar',         'Dairy'),
  (null, 'cheese',          'Dairy'),
  (null, 'parmesan',        'Dairy'),
  (null, 'mozzarella',      'Dairy'),
  (null, 'milk',            'Dairy'),
  (null, 'cream',           'Dairy'),
  (null, 'sour cream',      'Dairy'),
  (null, 'yogurt',          'Dairy'),
  (null, 'egg',             'Dairy'),
  (null, 'cream cheese',    'Dairy'),
  (null, 'heavy cream',     'Dairy'),
  (null, 'bread',           'Bakery'),
  (null, 'tortilla',        'Bakery'),
  (null, 'bun',             'Bakery'),
  (null, 'rice',            'Pantry + other'),
  (null, 'orzo',            'Pantry + other'),
  (null, 'pasta',           'Pantry + other'),
  (null, 'noodle',          'Pantry + other'),
  (null, 'flour',           'Pantry + other'),
  (null, 'sugar',           'Pantry + other'),
  (null, 'brown sugar',     'Pantry + other'),
  (null, 'honey',           'Pantry + other'),
  (null, 'soy sauce',       'Pantry + other'),
  (null, 'olive oil',       'Pantry + other'),
  (null, 'vegetable oil',   'Pantry + other'),
  (null, 'vinegar',         'Pantry + other'),
  (null, 'salt',            'Pantry + other'),
  (null, 'black pepper',    'Pantry + other'),
  (null, 'sparkling water', 'Pantry + other'),
  (null, 'frozen',          'Frozen'),
  (null, 'ice cream',       'Frozen')
on conflict do nothing;

-- ---------------------------------------------------------------------------
-- Seed a brand-new account with the default Type and Dish chips.
-- Colours match the mockup exactly.
-- ---------------------------------------------------------------------------
create or replace function public.seed_default_categories(target_user uuid)
returns void
language sql
security definer
set search_path = public
as $$
  insert into public.categories (user_id, kind, name, bg_color, fg_color, sort_order)
  values
    (target_user, 'type', 'Breakfast',   '#EFEAE3', '#5A5049', 10),
    (target_user, 'type', 'Lunch',       '#EFEAE3', '#5A5049', 20),
    (target_user, 'type', 'Dinner',      '#EFEAE3', '#5A5049', 30),
    (target_user, 'type', 'Small Bites', '#EFEAE3', '#5A5049', 40),
    (target_user, 'type', 'Slow Cooker', '#EFEAE3', '#5A5049', 50),
    (target_user, 'dish', 'Chicken',     '#FBF0DB', '#8A5A12', 10),
    (target_user, 'dish', 'Beef',        '#F7E8DF', '#8F3F1D', 20),
    (target_user, 'dish', 'Turkey',      '#F1E8DB', '#6E5426', 30),
    (target_user, 'dish', 'Seafood',     '#E4EEF6', '#2E567C', 40),
    (target_user, 'dish', 'Sides',       '#E7F1E9', '#2C5A39', 50),
    (target_user, 'dish', 'Drinks',      '#ECEAF8', '#4A4390', 60),
    (target_user, 'dish', 'Sweets',      '#FBEAF0', '#8A3352', 70)
  on conflict do nothing;
$$;

-- ---------------------------------------------------------------------------
-- On signup: create the profile row and the starter chips.
-- ---------------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, display_name)
  values (
    new.id,
    coalesce(nullif(btrim(new.raw_user_meta_data ->> 'display_name'), ''), 'Marie')
  )
  on conflict (id) do nothing;

  perform public.seed_default_categories(new.id);
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- Mark as made / undo. Undo removes only the most recent make, matching the
-- single-level Undo affordance on the detail screen.
-- ---------------------------------------------------------------------------
create or replace function public.undo_last_make(target_recipe uuid)
returns void
language sql
security invoker
set search_path = public
as $$
  delete from public.recipe_makes
  where id = (
    select id from public.recipe_makes
    where recipe_id = target_recipe and user_id = (select auth.uid())
    order by created_at desc, id desc
    limit 1
  );
$$;

grant execute on function public.seed_default_categories(uuid) to authenticated;
grant execute on function public.undo_last_make(uuid) to authenticated;
