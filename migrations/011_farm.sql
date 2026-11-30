-- TOCB farm to fork: the farms and makers the café buys from, which dishes use them, and when a bake came out of the oven.
create table farm (
  id serial primary key,
  name text not null check (length(name) between 1 and 60),
  place text check (place is null or length(place) <= 60),
  grows text check (grows is null or length(grows) <= 120),
  note text check (note is null or length(note) <= 300),
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create table item_source (
  item_id text not null references menu_item (id) on delete cascade,
  farm_id int not null references farm (id) on delete cascade,
  what text not null check (length(what) between 1 and 40),   -- "eggs", "millets", "cacao"
  primary key (item_id, farm_id)
);
create index item_source_farm on item_source (farm_id);
alter table pack_stock add column if not exists baked_at timestamptz;
