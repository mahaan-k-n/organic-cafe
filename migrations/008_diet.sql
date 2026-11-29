-- Dietary passport: the guest's diet travels with each order so the kitchen sees it on the ticket,
-- and each dish says whether it has onion and garlic ('no'), can be asked without ('ask') or cannot ('yes').
alter table orders add column diet jsonb not null default '{}'::jsonb;
alter table menu_item add column onion_garlic text not null default 'ask' check (onion_garlic in ('no', 'ask', 'yes'));
