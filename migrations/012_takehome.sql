-- TOCB take it home: shop goods sold from the menu (ghee, millet mix, cacao nibs...) and "Leaving Mysore?"
-- pre-orders that guests collect and pay for at the counter on the day they pick.
-- the 'shop' menu category is created when the owner adds the first shop product

create table preorder (
  id serial primary key,
  device text not null check (length(device) between 16 and 64),
  place_id text not null references place (id),               -- the table it was asked from
  name text not null check (length(name) between 1 and 60),
  contact text not null check (length(contact) between 3 and 80),
  pickup_on date not null,
  slot text not null check (slot in ('morning', 'afternoon', 'evening')),
  note text check (note is null or length(note) <= 300),
  status text not null default 'new' check (status in ('new', 'ready', 'collected', 'cancelled')),
  order_id uuid references orders (id),                      -- the counter sale that billed it
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((status = 'collected') = (order_id is not null))
);
create index preorder_open on preorder (pickup_on) where status in ('new', 'ready');
create index preorder_device on preorder (device);

create table preorder_line (
  preorder_id int not null references preorder (id) on delete cascade,
  item_id text not null references menu_item (id),
  qty smallint not null check (qty between 1 and 20),
  price_paise integer not null check (price_paise >= 0),      -- the price when asked; the bill uses the price at pickup
  primary key (preorder_id, item_id)
);
