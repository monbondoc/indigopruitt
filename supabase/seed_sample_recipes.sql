-- Marie's Kitchen — optional sample data.
--
-- Loads the six recipes, five pantry staples and the week plan from the design
-- mockup, so a fresh account has something to look at. Entirely optional.
--
-- HOW TO RUN
--   1. Sign up in the app first — this attaches to an existing account.
--   2. Change target_email below to the address you signed up with.
--   3. Paste the whole file into the Supabase SQL editor and run it.
--
-- Safe to re-run: recipes are matched by name and skipped if already present.

do $$
declare
  target_email text := 'marie@example.com';  -- <<< CHANGE ME

  uid       uuid;
  week_mon  date := (date_trunc('week', current_date))::date;  -- Postgres weeks start Monday
  rec       jsonb;
  ing       jsonb;
  stp       text;
  rid       uuid;
  position_counter integer;
  make_counter integer;

  recipes jsonb := $json$[
    {
      "name": "Spicy Honey Butter Air Fryer Salmon",
      "type": "Dinner", "dish": "Seafood", "time": 20, "serves": 4,
      "est": true, "made": 5, "plan_offset": 4,
      "src": "Saved from @creatorhandle",
      "cover": "linear-gradient(135deg, #E8A87C, #C05B2E)", "icon": "fish",
      "ing": [
        {"raw": "4 salmon fillets",        "qty": 4, "unit": null,   "item": "salmon fillets",    "est": false},
        {"raw": "3 tbsp butter, melted",   "qty": 3, "unit": "tbsp", "item": "butter",            "est": false},
        {"raw": "2 tbsp honey (est.)",     "qty": 2, "unit": "tbsp", "item": "honey",             "est": true},
        {"raw": "1 tsp red pepper flakes", "qty": 1, "unit": "tsp",  "item": "red pepper flakes", "est": false}
      ],
      "steps": [
        "Pat salmon dry and season all over",
        "Whisk butter, honey, and pepper flakes",
        "Air fry at 400F for 8 to 10 minutes"
      ]
    },
    {
      "name": "Lemon Chicken Orzo",
      "type": "Dinner", "dish": "Chicken", "time": 35, "serves": 4,
      "est": false, "made": 3, "plan_offset": 0,
      "src": "Saved from @creatorhandle",
      "cover": "linear-gradient(135deg, #F2D57E, #D9A03F)", "icon": "lemon",
      "ing": [
        {"raw": "1 lb chicken breast",  "qty": 1, "unit": "lb",  "item": "chicken breast", "est": false},
        {"raw": "1 cup orzo",           "qty": 1, "unit": "cup", "item": "orzo",           "est": false},
        {"raw": "2 lemons",             "qty": 2, "unit": null,  "item": "lemons",         "est": false},
        {"raw": "4 cups chicken broth", "qty": 4, "unit": "cup", "item": "chicken broth",  "est": false}
      ],
      "steps": [
        "Sear seasoned chicken, set aside",
        "Toast orzo, add broth and lemon",
        "Simmer, return chicken to finish"
      ]
    },
    {
      "name": "Mongolian Ground Beef Noodles",
      "type": "Dinner", "dish": "Beef", "time": 25, "serves": 4,
      "est": false, "made": 0, "plan_offset": 1,
      "src": "Saved from @creatorhandle",
      "cover": "linear-gradient(135deg, #B7A5DC, #7A63B8)", "icon": "bowl-chopsticks",
      "ing": [
        {"raw": "1 lb ground beef",         "qty": 1,    "unit": "lb",  "item": "ground beef",  "est": false},
        {"raw": "8 oz noodles",             "qty": 8,    "unit": "oz",  "item": "noodles",      "est": false},
        {"raw": "Half cup soy sauce",       "qty": 0.5,  "unit": "cup", "item": "soy sauce",    "est": false},
        {"raw": "Quarter cup brown sugar",  "qty": 0.25, "unit": "cup", "item": "brown sugar",  "est": false}
      ],
      "steps": [
        "Brown the beef and drain",
        "Stir in sauce ingredients",
        "Toss with cooked noodles"
      ]
    },
    {
      "name": "Broccoli Cheddar Chicken Bake",
      "type": "Dinner", "dish": "Chicken", "time": 50, "serves": 6,
      "est": false, "made": 1, "plan_offset": 3,
      "src": "Saved from @creatorhandle",
      "cover": "linear-gradient(135deg, #A9D3B2, #5E9A6E)", "icon": "flame",
      "ing": [
        {"raw": "2 lb chicken breast",  "qty": 2, "unit": "lb",   "item": "chicken breast", "est": false},
        {"raw": "2 heads broccoli",     "qty": 2, "unit": "head", "item": "broccoli",       "est": false},
        {"raw": "8 oz sharp cheddar",   "qty": 8, "unit": "oz",   "item": "sharp cheddar",  "est": false},
        {"raw": "1 cup rice",           "qty": 1, "unit": "cup",  "item": "rice",           "est": false}
      ],
      "steps": [
        "Layer rice, chicken, broccoli",
        "Top with cheese sauce",
        "Bake at 375F for 40 minutes"
      ]
    },
    {
      "name": "Homemade Ginger Ale",
      "type": "Small Bites", "dish": "Drinks", "time": 15, "serves": 6,
      "est": false, "made": 2, "plan_offset": null,
      "src": "Family recipe",
      "cover": "linear-gradient(135deg, #F5E1A4, #D8B155)", "icon": "glass-cocktail",
      "ing": [
        {"raw": "Fresh ginger, 1 cup sliced", "qty": 1,    "unit": "cup", "item": "Fresh ginger",    "est": false},
        {"raw": "1 cup sugar",                "qty": 1,    "unit": "cup", "item": "sugar",           "est": false},
        {"raw": "Sparkling water",            "qty": null, "unit": null,  "item": "Sparkling water", "est": false},
        {"raw": "Lime",                       "qty": null, "unit": null,  "item": "Lime",            "est": false}
      ],
      "steps": [
        "Simmer ginger and sugar into syrup",
        "Strain and chill",
        "Mix with sparkling water and lime"
      ]
    },
    {
      "name": "Crockpot Broccoli Cheddar Chicken and Rice",
      "type": "Slow Cooker", "dish": "Chicken", "time": 240, "serves": 6,
      "est": true, "made": 0, "plan_offset": 6,
      "src": "Saved from @creatorhandle",
      "cover": "linear-gradient(135deg, #D9C6EE, #9C7FC9)", "icon": "cooker",
      "ing": [
        {"raw": "2 lb chicken thighs",  "qty": 2, "unit": "lb",   "item": "chicken thighs", "est": false},
        {"raw": "2 heads broccoli",     "qty": 2, "unit": "head", "item": "broccoli",       "est": false},
        {"raw": "8 oz cheddar (est.)",  "qty": 8, "unit": "oz",   "item": "cheddar",        "est": true},
        {"raw": "1 cup rice",           "qty": 1, "unit": "cup",  "item": "rice",           "est": false}
      ],
      "steps": [
        "Load crockpot with chicken and rice",
        "Cook on low 4 hours",
        "Stir in broccoli and cheese at the end"
      ]
    }
  ]$json$::jsonb;

begin
  select id into uid from auth.users where lower(email) = lower(btrim(target_email));
  if uid is null then
    raise exception 'No account found for %. Sign up in the app first, then edit target_email at the top of this file.', target_email;
  end if;

  -- Harmless if signup already created them.
  perform public.seed_default_categories(uid);

  for rec in select * from jsonb_array_elements(recipes) loop
    -- Skip anything already seeded so the script can be re-run safely.
    if exists (
      select 1 from public.recipes
      where user_id = uid and lower(name) = lower(rec ->> 'name')
    ) then
      continue;
    end if;

    insert into public.recipes (
      user_id, name, type_id, dish_id, time_minutes, serves,
      has_estimates, source, cover_gradient, icon
    )
    values (
      uid,
      rec ->> 'name',
      (select id from public.categories
        where user_id = uid and kind = 'type' and lower(name) = lower(rec ->> 'type')),
      (select id from public.categories
        where user_id = uid and kind = 'dish' and lower(name) = lower(rec ->> 'dish')),
      (rec ->> 'time')::integer,
      (rec ->> 'serves')::integer,
      coalesce((rec ->> 'est')::boolean, false),
      rec ->> 'src',
      rec ->> 'cover',
      rec ->> 'icon'
    )
    returning id into rid;

    position_counter := 0;
    for ing in select * from jsonb_array_elements(rec -> 'ing') loop
      insert into public.recipe_ingredients (
        recipe_id, user_id, position, raw_text, quantity, unit, item, is_estimate
      )
      values (
        rid, uid, position_counter,
        ing ->> 'raw',
        (ing ->> 'qty')::numeric,
        ing ->> 'unit',
        ing ->> 'item',
        coalesce((ing ->> 'est')::boolean, false)
      );
      position_counter := position_counter + 1;
    end loop;

    position_counter := 0;
    for stp in select * from jsonb_array_elements_text(rec -> 'steps') loop
      insert into public.recipe_steps (recipe_id, user_id, position, body)
      values (rid, uid, position_counter, stp);
      position_counter := position_counter + 1;
    end loop;

    -- "Made 5x" becomes five rows in the log.
    make_counter := coalesce((rec ->> 'made')::integer, 0);
    while make_counter > 0 loop
      insert into public.recipe_makes (recipe_id, user_id, made_on)
      values (rid, uid, current_date - (make_counter * 9));
      make_counter := make_counter - 1;
    end loop;

    -- Put it on this week where the mockup had it.
    if rec ->> 'plan_offset' is not null then
      insert into public.plan_entries (user_id, plan_date, recipe_id)
      values (uid, week_mon + (rec ->> 'plan_offset')::integer, rid)
      on conflict do nothing;
    end if;
  end loop;

  -- Pantry staples, two of them running low.
  insert into public.pantry_items (user_id, name, is_low) values
    (uid, 'Butter',    true),
    (uid, 'Olive oil', false),
    (uid, 'Rice',      false),
    (uid, 'Soy sauce', true),
    (uid, 'Garlic',    false)
  on conflict do nothing;

  raise notice 'Sample data loaded for %.', target_email;
end $$;
