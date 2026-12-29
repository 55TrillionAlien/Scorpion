create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;
create table public.scorpion_dps_pilot (
 revision text primary key check(revision ~ '^[a-f0-9]{64}$'),
 generated_at timestamptz not null,
 collected_at timestamptz not null default now(),
 source_ref text not null,
 scores jsonb not null check(jsonb_typeof(scores)='array')
);
alter table public.scorpion_dps_pilot enable row level security;
revoke all on public.scorpion_dps_pilot from public, anon, authenticated,service_role;
grant select,insert on public.scorpion_dps_pilot to service_role;
create table public.scorpion_dps_dispatch (ticket_hash text primary key, expires_at timestamptz not null);
alter table public.scorpion_dps_dispatch enable row level security;
revoke all on public.scorpion_dps_dispatch from public,anon,authenticated,service_role;
grant select,delete on public.scorpion_dps_dispatch to service_role;
create schema scorpion_pilot;
revoke all on schema scorpion_pilot from public,anon,authenticated;
create function scorpion_pilot.run(ref text default 'main') returns bigint language plpgsql security invoker set search_path='' as $$
declare ticket text:=encode(extensions.gen_random_bytes(32),'hex');
begin
 delete from public.scorpion_dps_dispatch where expires_at<now();
 insert into public.scorpion_dps_dispatch values(encode(sha256(convert_to(ticket,'UTF8')),'hex'),now()+interval '2 minutes');
 return net.http_post(url:='https://PROJECT_REF.supabase.co/functions/v1/scorpion-dps-pilot',headers:=jsonb_build_object('Content-Type','application/json','x-ticket',ticket),body:=jsonb_build_object('ref',ref),timeout_milliseconds:=45000);
end $$;
revoke all on function scorpion_pilot.run(text) from public,anon,authenticated;
create view scorpion_pilot.scores with (security_invoker=true) as
select s->>'name' as character_name,s->>'job' as class_name,(s->>'cp')::int as combat_power,(s->>'damage60')::bigint as damage60,round((s->>'damage60')::numeric/60,3) as dps,min(generated_at) as earliest_source_at,max(generated_at) as latest_source_at,min(collected_at) as first_collected_at,count(*) as snapshots,null::timestamptz as measured_at
from public.scorpion_dps_pilot cross join lateral jsonb_array_elements(scores) s group by 1,2,3,4,5;