-- Forensica schema. Every row belongs to one team, so one database can serve many schools.
-- Foreign keys include team_id, which makes it impossible for a row to point at another team's data.

create table public.teams (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(name) between 1 and 200),
  school text not null check (length(school) <= 200),
  city text not null default '' check (length(city) <= 100),
  state text not null default 'TN' check (length(state) = 2),
  slug text not null unique check (slug ~ '^[a-z0-9-]{2,60}$'),
  season text not null check (length(season) <= 20),
  default_dues numeric(8,2) not null default 40 check (default_dues >= 0),
  default_entry_fee numeric(8,2) not null default 15 check (default_entry_fee >= 0),
  default_seats int not null default 7 check (default_seats >= 0),
  attendance_goal numeric(3,2) not null default 0.8 check (attendance_goal between 0 and 1),
  school_approval_on date
);

create table public.members (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams on delete cascade,
  user_id uuid references auth.users on delete set null,
  name text not null check (length(name) between 1 and 200),
  grad_year int check (grad_year between 2000 and 2100),
  role text not null default 'member' check (role in ('advisor','president','vice_president','secretary','treasurer','tournament_coordinator','fundraising_officer','communications_officer','member')),
  status text not null default 'active' check (status in ('active','occasional','inactive','alumni')),
  experience text not null default 'new' check (experience in ('new','novice','varsity')),
  event_ids uuid[] not null default '{}',
  joined_on date not null default current_date,
  unique (team_id, id), unique (team_id, user_id)
);
create index members_user on public.members (user_id);

create table public.events (
  id uuid primary key default gen_random_uuid(), team_id uuid not null references public.teams on delete cascade,
  name text not null check (length(name) between 1 and 100), abbr text not null check (length(abbr) between 1 and 8),
  category text not null check (category in ('debate','platform','limited','interp','other')),
  entry_size int not null default 1 check (entry_size in (1, 2)), segments jsonb not null default '[]' check (jsonb_typeof(segments) = 'array'),
  prep_seconds int not null default 0 check (prep_seconds >= 0), grace_seconds int not null default 0 check (grace_seconds >= 0),
  description text not null default '' check (length(description) <= 2000), active boolean not null default true, sort int not null default 0,
  unique (team_id, id), unique (team_id, name)
);

create table public.goals (
  id uuid primary key default gen_random_uuid(), team_id uuid not null, member_id uuid not null,
  title text not null check (length(title) between 1 and 200), status text not null default 'active' check (status in ('active','met','dropped')),
  progress int not null default 0 check (progress between 0 and 100), due_on date,
  foreign key (team_id, member_id) references public.members (team_id, id) on delete cascade
);
create table public.skill_ratings (
  id uuid primary key default gen_random_uuid(), team_id uuid not null, member_id uuid not null,
  skill text not null check (length(skill) between 1 and 60), rating int not null check (rating between 1 and 5), rated_on date not null default current_date,
  foreign key (team_id, member_id) references public.members (team_id, id) on delete cascade
);

create table public.tournaments (
  id uuid primary key default gen_random_uuid(), team_id uuid not null references public.teams on delete cascade,
  name text not null check (length(name) between 1 and 200), location text not null default '' check (length(location) <= 200),
  start_date date not null, end_date date not null, registration_deadline date not null,
  fee numeric(8,2) not null default 15 check (fee >= 0), max_entries int not null default 12 check (max_entries >= 1), max_events int not null default 2 check (max_events >= 1),
  seats int not null default 7 check (seats >= 0), entries_per_judge int not null default 5 check (entries_per_judge >= 0),
  status text not null default 'planning' check (status in ('planning','open','closed','completed')), approved boolean not null default false,
  permission_required boolean not null default true, confirmation text not null default '' check (length(confirmation) <= 200), notes text not null default '' check (length(notes) <= 20000),
  check (end_date >= start_date and registration_deadline <= start_date), unique (team_id, id)
);
create table public.tournament_events (
  id uuid primary key default gen_random_uuid(), team_id uuid not null, tournament_id uuid not null, event_id uuid not null,
  pattern text not null default '' check (pattern in ('','A','B','C','D')), unique (tournament_id, event_id),
  foreign key (team_id, tournament_id) references public.tournaments (team_id, id) on delete cascade,
  foreign key (team_id, event_id) references public.events (team_id, id) on delete cascade
);
create table public.entries (
  id uuid primary key default gen_random_uuid(), team_id uuid not null, tournament_id uuid not null, event_id uuid not null, member_id uuid not null, partner_id uuid,
  status text not null default 'requested' check (status in ('requested','confirmed','waitlisted','dropped')), created_at timestamptz not null default now(),
  check (partner_id is distinct from member_id), unique (tournament_id, event_id, member_id),
  foreign key (team_id, tournament_id) references public.tournaments (team_id, id) on delete cascade,
  foreign key (team_id, event_id) references public.events (team_id, id) on delete cascade,
  foreign key (team_id, member_id) references public.members (team_id, id) on delete cascade,
  foreign key (team_id, partner_id) references public.members (team_id, id) on delete set null (partner_id)
);
create table public.participants (
  id uuid primary key default gen_random_uuid(), team_id uuid not null, tournament_id uuid not null, member_id uuid not null,
  permission text not null default 'needed' check (permission in ('needed','sent','signed')), transport text not null default 'undecided' check (transport in ('team','own','undecided')), attended boolean,
  unique (tournament_id, member_id),
  foreign key (team_id, tournament_id) references public.tournaments (team_id, id) on delete cascade,
  foreign key (team_id, member_id) references public.members (team_id, id) on delete cascade
);
create table public.judges (
  id uuid primary key default gen_random_uuid(), team_id uuid not null, tournament_id uuid not null, name text not null check (length(name) between 1 and 200),
  kind text not null check (kind in ('parent','alumni','teacher','hired')), confirmed boolean not null default false,
  foreign key (team_id, tournament_id) references public.tournaments (team_id, id) on delete cascade
);
create table public.results (
  id uuid primary key default gen_random_uuid(), team_id uuid not null, tournament_id uuid not null, event_id uuid not null, member_id uuid not null, partner_id uuid,
  place int check (place >= 1), field_size int check (field_size >= 1), prelim_wins int check (prelim_wins >= 0), prelim_losses int check (prelim_losses >= 0), prelim_rank_avg numeric(4,2) check (prelim_rank_avg >= 1),
  elim_round text not null default 'none' check (elim_round in ('none','octafinals','quarterfinals','semifinals','finals')), award text not null default '' check (length(award) <= 200), qualified_for text not null default '' check (length(qualified_for) <= 200),
  check (place <= field_size), unique (tournament_id, event_id, member_id),
  foreign key (team_id, tournament_id) references public.tournaments (team_id, id) on delete cascade,
  foreign key (team_id, event_id) references public.events (team_id, id) on delete cascade,
  foreign key (team_id, member_id) references public.members (team_id, id) on delete cascade,
  foreign key (team_id, partner_id) references public.members (team_id, id) on delete set null (partner_id)
);

create table public.meetings (
  id uuid primary key default gen_random_uuid(), team_id uuid not null references public.teams on delete cascade,
  title text not null check (length(title) between 1 and 200), kind text not null check (kind in ('meeting','practice','fundraiser','officer','other')), audience text not null default 'team' check (audience in ('team','officers')),
  starts_at timestamptz not null, ends_at timestamptz not null, location text not null default '' check (length(location) <= 200),
  agenda text not null default '' check (length(agenda) <= 20000), minutes text not null default '' check (length(minutes) <= 20000), minutes_approved boolean not null default false,
  check (ends_at > starts_at), unique (team_id, id)
);
create table public.checkin_codes (
  id uuid primary key default gen_random_uuid(), team_id uuid not null, meeting_id uuid not null unique, code text not null unique check (code ~ '^[A-Z0-9]{6}$'), expires_at timestamptz not null,
  foreign key (team_id, meeting_id) references public.meetings (team_id, id) on delete cascade
);
create table public.attendance (
  id uuid primary key default gen_random_uuid(), team_id uuid not null, meeting_id uuid not null, member_id uuid not null,
  status text not null check (status in ('present','late','excused','absent','excuse_requested')), unique (meeting_id, member_id),
  foreign key (team_id, meeting_id) references public.meetings (team_id, id) on delete cascade,
  foreign key (team_id, member_id) references public.members (team_id, id) on delete cascade
);

create table public.prep_items (
  id uuid primary key default gen_random_uuid(), team_id uuid not null references public.teams on delete cascade, title text not null check (length(title) between 1 and 200), detail text not null default '' check (length(detail) <= 5000),
  event_id uuid, tournament_id uuid, due_on date not null, unique (team_id, id),
  foreign key (team_id, event_id) references public.events (team_id, id) on delete set null (event_id),
  foreign key (team_id, tournament_id) references public.tournaments (team_id, id) on delete set null (tournament_id)
);
create table public.prep_done (
  id uuid primary key default gen_random_uuid(), team_id uuid not null, prep_item_id uuid not null, member_id uuid not null, unique (prep_item_id, member_id),
  foreign key (team_id, prep_item_id) references public.prep_items (team_id, id) on delete cascade,
  foreign key (team_id, member_id) references public.members (team_id, id) on delete cascade
);
create table public.practice_pairs (
  id uuid primary key default gen_random_uuid(), team_id uuid not null, member_id uuid not null, partner_id uuid not null, event_id uuid not null, focus text not null default '' check (length(focus) <= 500), practice_on date not null,
  foreign key (team_id, member_id) references public.members (team_id, id) on delete cascade,
  foreign key (team_id, partner_id) references public.members (team_id, id) on delete cascade,
  foreign key (team_id, event_id) references public.events (team_id, id) on delete cascade
);
create table public.feedback (
  id uuid primary key default gen_random_uuid(), team_id uuid not null, member_id uuid not null, event_id uuid not null, source text not null check (length(source) between 1 and 200), given_on date not null,
  score int not null check (score between 1 and 5), strengths text not null default '' check (length(strengths) <= 5000), improve text not null default '' check (length(improve) <= 5000),
  foreign key (team_id, member_id) references public.members (team_id, id) on delete cascade,
  foreign key (team_id, event_id) references public.events (team_id, id) on delete cascade
);
create table public.mocks (
  id uuid primary key default gen_random_uuid(), team_id uuid not null, name text not null check (length(name) between 1 and 200), event_id uuid not null, held_on date not null,
  status text not null default 'planning' check (status in ('planning','running','done')), entrant_ids uuid[] not null default '{}', unique (team_id, id),
  foreign key (team_id, event_id) references public.events (team_id, id) on delete cascade
);
create table public.mock_rounds (
  id uuid primary key default gen_random_uuid(), team_id uuid not null, mock_id uuid not null, round int not null check (round >= 1), a_id uuid not null, b_id uuid, judge text not null default '' check (length(judge) <= 200), winner_id uuid,
  check (winner_id is null or winner_id = a_id or winner_id = b_id),
  foreign key (team_id, mock_id) references public.mocks (team_id, id) on delete cascade,
  foreign key (team_id, a_id) references public.members (team_id, id) on delete cascade,
  foreign key (team_id, b_id) references public.members (team_id, id) on delete cascade
);
create table public.resources (
  id uuid primary key default gen_random_uuid(), team_id uuid not null references public.teams on delete cascade, title text not null check (length(title) between 1 and 200), kind text not null check (kind in ('guide','template','video','link','sample')),
  event_id uuid, url text not null default '' check (url = '' or url ~ '^https://'), body text not null default '' check (length(body) <= 20000),
  foreign key (team_id, event_id) references public.events (team_id, id) on delete set null (event_id)
);

create table public.fundraisers (
  id uuid primary key default gen_random_uuid(), team_id uuid not null references public.teams on delete cascade, name text not null check (length(name) between 1 and 200), goal numeric(10,2) not null check (goal > 0), raised numeric(10,2) not null default 0,
  starts_on date not null, status text not null default 'idea' check (status in ('idea','active','done')), approved boolean not null default false, notes text not null default '' check (length(notes) <= 20000), unique (team_id, id)
);
create table public.dues (
  id uuid primary key default gen_random_uuid(), team_id uuid not null, member_id uuid not null, season text not null check (length(season) <= 20), amount numeric(8,2) not null check (amount >= 0), paid numeric(8,2) not null default 0 check (paid >= 0),
  status text not null default 'unpaid' check (status in ('unpaid','partial','paid','waived')), paid_on date, unique (member_id, season),
  foreign key (team_id, member_id) references public.members (team_id, id) on delete cascade
);
create table public.transactions (
  id uuid primary key default gen_random_uuid(), team_id uuid not null references public.teams on delete cascade, occurred_on date not null, kind text not null check (kind in ('income','expense')), category text not null check (length(category) between 1 and 60),
  amount numeric(10,2) not null check (amount > 0), description text not null check (length(description) between 1 and 500), tournament_id uuid, fundraiser_id uuid,
  foreign key (team_id, tournament_id) references public.tournaments (team_id, id) on delete set null (tournament_id),
  foreign key (team_id, fundraiser_id) references public.fundraisers (team_id, id) on delete set null (fundraiser_id)
);
create table public.budget_lines (
  id uuid primary key default gen_random_uuid(), team_id uuid not null, tournament_id uuid not null, category text not null check (length(category) between 1 and 60), planned numeric(10,2) not null check (planned >= 0), unique (tournament_id, category),
  foreign key (team_id, tournament_id) references public.tournaments (team_id, id) on delete cascade
);
create table public.reimbursements (
  id uuid primary key default gen_random_uuid(), team_id uuid not null, member_id uuid not null, amount numeric(8,2) not null check (amount > 0), description text not null check (length(description) between 1 and 500), requested_on date not null default current_date,
  status text not null default 'submitted' check (status in ('submitted','approved','denied','paid')), tournament_id uuid,
  foreign key (team_id, member_id) references public.members (team_id, id) on delete cascade,
  foreign key (team_id, tournament_id) references public.tournaments (team_id, id) on delete set null (tournament_id)
);

create table public.tasks (
  id uuid primary key default gen_random_uuid(), team_id uuid not null references public.teams on delete cascade, title text not null check (length(title) between 1 and 200), detail text not null default '' check (length(detail) <= 5000), assignee_id uuid, due_on date,
  area text not null default 'Other' check (length(area) <= 60), status text not null default 'todo' check (status in ('todo','doing','done')), priority text not null default 'normal' check (priority in ('normal','high')), created_at timestamptz not null default now(),
  foreign key (team_id, assignee_id) references public.members (team_id, id) on delete set null (assignee_id)
);
create table public.announcements (
  id uuid primary key default gen_random_uuid(), team_id uuid not null references public.teams on delete cascade, title text not null check (length(title) between 1 and 200), body text not null check (length(body) <= 5000), audience text not null default 'team' check (audience in ('team','officers')),
  pinned boolean not null default false, author_id uuid, created_at timestamptz not null default now(),
  foreign key (team_id, author_id) references public.members (team_id, id) on delete set null (author_id)
);
create table public.positions (
  id uuid primary key default gen_random_uuid(), team_id uuid not null references public.teams on delete cascade, title text not null check (length(title) between 1 and 100), holder_id uuid, duties text[] not null default '{}', sort int not null default 0, unique (team_id, id),
  foreign key (team_id, holder_id) references public.members (team_id, id) on delete set null (holder_id)
);
create table public.succession (
  id uuid primary key default gen_random_uuid(), team_id uuid not null, position_id uuid not null unique, candidate_id uuid, stage text not null default 'none' check (stage in ('none','shadowing','ready','handed_off')), notes text not null default '' check (length(notes) <= 5000),
  foreign key (team_id, position_id) references public.positions (team_id, id) on delete cascade,
  foreign key (team_id, candidate_id) references public.members (team_id, id) on delete set null (candidate_id)
);
create table public.documents (
  id uuid primary key default gen_random_uuid(), team_id uuid not null references public.teams on delete cascade, title text not null check (length(title) between 1 and 200), kind text not null check (kind in ('constitution','transition','policy','other')), audience text not null default 'officers' check (audience in ('team','officers')),
  version text not null default '1.0' check (length(version) <= 20), status text not null default 'draft' check (status in ('draft','adopted','archived')), body text not null check (length(body) <= 100000), updated_on date not null default current_date
);

create table public.achievements (
  id uuid primary key default gen_random_uuid(), team_id uuid not null references public.teams on delete cascade, title text not null check (length(title) between 1 and 200), detail text not null default '' check (length(detail) <= 500), achieved_on date not null, approved boolean not null default false
);
create table public.sites (
  id uuid primary key default gen_random_uuid(), team_id uuid not null unique references public.teams on delete cascade, published boolean not null default false, headline text not null check (length(headline) <= 200), about text not null default '' check (length(about) <= 10000),
  recruiting text not null default '' check (length(recruiting) <= 10000), contact text not null default '' check (length(contact) <= 1000), contact_approved boolean not null default false, form_open boolean not null default false, faqs jsonb not null default '[]' check (jsonb_typeof(faqs) = 'array')
);
create table public.interests (
  id uuid primary key default gen_random_uuid(), team_id uuid not null references public.teams on delete cascade, first_name text not null check (length(first_name) between 1 and 40), grade int not null check (grade between 6 and 12),
  interests text[] not null default '{}', created_at timestamptz not null default now(), handled boolean not null default false
);
create table public.audit_log (
  id uuid primary key default gen_random_uuid(), team_id uuid not null references public.teams on delete cascade, at timestamptz not null default now(), actor text not null, action text not null, table_name text not null, summary text not null
);

-- Lookups by member and by team happen on every page load.
do $$ declare t record; begin
  for t in select c.table_name, c.column_name from information_schema.columns c join information_schema.tables x using (table_schema, table_name)
    where c.table_schema = 'public' and x.table_type = 'BASE TABLE' and c.column_name in ('team_id', 'member_id', 'tournament_id', 'meeting_id') and c.table_name <> 'teams'
  loop execute format('create index %I on public.%I (%I)', t.table_name || '_' || t.column_name || '_idx', t.table_name, t.column_name); end loop;
end $$;
