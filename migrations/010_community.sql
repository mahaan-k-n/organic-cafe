-- TOCB community board: what's on at the café (live music, workshops, kitchen takeovers, talks, markets),
-- guests saying "I'm in", and people asking to host something in the space.
create table event (
  id bigint generated always as identity primary key,
  kind text not null check (kind in ('music', 'workshop', 'takeover', 'talk', 'market', 'other')),
  title text not null check (length(title) between 3 and 80),
  host text not null default '' check (length(host) <= 60),
  blurb text not null default '' check (length(blurb) <= 300),
  where_note text not null default '' check (length(where_note) <= 40),   -- "First floor", "Courtyard"
  starts_at timestamptz not null,
  ends_at timestamptz check (ends_at is null or ends_at > starts_at),
  capacity integer check (capacity is null or capacity between 1 and 500),
  fee_paise integer not null default 0 check (fee_paise >= 0),           -- shown only; paid at the event, not through this system
  active boolean not null default true,
  created_by uuid references staff_user (id),
  created_at timestamptz not null default now()
);
create index event_upcoming_idx on event (starts_at) where active;

create table event_rsvp (
  event_id bigint not null references event (id) on delete cascade,
  device text not null check (length(device) between 16 and 64),          -- a random id kept on the guest's phone
  name text not null default '' check (length(name) <= 40),
  seats integer not null check (seats between 1 and 6),
  created_at timestamptz not null default now(),
  primary key (event_id, device)
);

create table venue_request (
  id bigint generated always as identity primary key,
  name text not null check (length(name) between 2 and 60),
  contact text not null check (length(contact) between 5 and 80),         -- phone, email or Instagram handle
  kind text not null check (kind in ('workshop', 'takeover', 'event')),
  wanted_on date,
  people integer check (people is null or people between 1 and 200),
  message text not null default '' check (length(message) <= 500),
  status text not null default 'new' check (status in ('new', 'accepted', 'declined')),
  from_place text references place (id),
  created_at timestamptz not null default now()
);
