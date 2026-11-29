-- TOCB menu card marks: dietary tags (vegan, seasonal, vegan-option), calories and protein per dish,
-- and lunch dishes that can only be ordered from the lunch hour (setting lunchFrom, default 12).
alter table menu_item
  add column tags text[] not null default '{}',
  add column kcal integer check (kcal is null or kcal between 0 and 5000),
  add column protein_g integer check (protein_g is null or protein_g between 0 and 500),
  add column lunch boolean not null default false;
