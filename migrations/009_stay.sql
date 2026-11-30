-- TOCB stay mode and service from the cushion.
-- New help calls: fan or cooler, cushion, water bowl for a dog, Wi-Fi down, and a private "something's wrong" issue
-- (with a topic, the guest's note and the manager's recorded resolution).
alter table call drop constraint call_kind_check;
alter table call add constraint call_kind_check check (kind in ('waiter', 'water', 'napkins', 'bill', 'fan', 'cushion', 'dogbowl', 'wifi', 'issue'));
alter table call
  add column topic text check (topic in ('food', 'service', 'washroom', 'comfort', 'other')),
  add column note text not null default '' check (length(note) <= 300),
  add column resolution text check (resolution is null or length(resolution) <= 300),
  add constraint call_issue_topic check ((kind = 'issue') = (topic is not null));
-- "Keep my table": the guest stepped out and is coming back by this time.
alter table place_state add column away_until timestamptz;
