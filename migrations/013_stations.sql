-- Kitchen sections: each order line is stamped with the section that makes it (chai, pizzeria, paratha...), and the
-- section marks its own lines done. When every cooked line is done the order is ready.
alter table order_item add column if not exists station text;
alter table order_item add column if not exists done_at timestamptz;
