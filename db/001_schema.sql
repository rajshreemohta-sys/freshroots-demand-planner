create table if not exists skus (sku_id text, name text, category text, perishability text, std_qty double precision, uom text, distributor_id text);
create table if not exists distributors (distributor_id text, name text, region text, status text);
create table if not exists weekly_sales (sku_id text, week text, units double precision);
create table if not exists inventory (sku_id text, location text, units double precision, as_of text);
create table if not exists calendar (year double precision, month double precision, year_month text, is_festival boolean);
create table if not exists rules (key text primary key, label text not null, value double precision not null, note text not null default '');
insert into rules (key, label, value, note) values
 ('high_demand_ratio', 'R1 high demand: avg4 > avg12 ×', 1.2, 'Recent 4-week average vs 12-week average'),
 ('high_demand_mult', 'R1 reorder multiplier', 1.5, 'Applied to standard reorder qty (never for perishables)'),
 ('stockout_weeks', 'R2 stockout: weeks cover <', 6, 'Reorder standard qty now'),
 ('overstock_weeks', 'R3 overstock: weeks cover >', 14, 'Pause next order'),
 ('perish_min_weeks', 'Perishable min weeks cover', 3, 'Replaces R2 threshold for High perishability'),
 ('perish_max_weeks', 'Perishable max weeks cover', 4, 'Replaces R3 threshold; also the target cover for qty'),
 ('festival_uplift', 'Festival demand uplift ×', 1.25, 'Applied when current or next month is a festival month'),
 ('min_history_weeks', 'Minimum weeks of history', 12, 'Fewer weeks = exception'),
 ('deviation_pct', 'Latest-week deviation from avg4 (exception)', 0.5, 'Fraction; 0.5 = 50%')
on conflict (key) do nothing;
create table if not exists runs (id serial primary key, started_at timestamptz not null default now(), finished_at timestamptz, trigger text not null, status text not null default 'running', error text, festival_active boolean not null default false, summary jsonb);
create table if not exists recommendations (id serial primary key, run_id integer not null references runs(id) on delete cascade, sku_id text not null, sku_name text, latest_week text, history_weeks integer, on_hand double precision, in_transit double precision, avg4 double precision, avg12 double precision, demand double precision, weeks_cover double precision, flags text[] not null default '{}', action text not null, qty integer not null default 0, kind text not null, exception_reasons text[] not null default '{}', reason text, status text not null default 'pending', final_qty integer, zoho_po_id text);
create table if not exists decisions (id serial primary key, rec_id integer not null references recommendations(id) on delete cascade, sku_id text not null, decision text not null, qty_before integer, qty_after integer, reason text, role text not null, created_at timestamptz not null default now());
create table if not exists custom_rules (id serial primary key, title text not null, logic text not null, evidence text, status text not null default 'suggested', created_at timestamptz not null default now());
create table if not exists zoho_map (kind text not null, key text not null, zoho_id text not null, primary key (kind, key));
